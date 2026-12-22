import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import crypto from "node:crypto";
import { and, eq } from "drizzle-orm";
import { NextRequest } from "next/server";
import { db, pool } from "@/db";
import { runPendingMigrations } from "@/db/migrate-prod";
import { catalogos, farms, feedInventory, feedMovements, feedPrograms, hens, transactions } from "@/db/schema";
import { DEFAULT_FARM_ID, runWithFarmContext } from "@/db/tenant-context";
import { todayColombiaIso } from "@/lib/date-validation";
import { runFeedProgramCatchup } from "@/lib/feeding/runProgram";
import { registerFeedMovement } from "@/lib/feeding/feed-movement-service";
import { POST as movimientosPOST } from "@/app/api/produccion/alimentacion/movimientos/route";
import { createTestFarmLocation, purgeTestFarm } from "./helpers";

// withApiHandler ejecuta el handler bajo runWithFarmContext(sessionFarmId)
// (src/lib/api-handler.ts:390), así que el test de ruta necesita la sesión mockeada
// apuntando a la granja de prueba (mismo patrón que tests/tenant-starter-feeding.test.ts).
const mockedSessionUser = vi.hoisted(() => ({
  current: {
    id: "00000000-0000-0000-0000-000000000099",
    username: "admin",
    name: "Super Admin",
    role: "admin",
    farmId: "00000000-0000-0000-0000-000000000001",
    homeFarmId: "00000000-0000-0000-0000-000000000001",
  },
}));

vi.mock("@/lib/auth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/auth")>();
  return {
    ...actual,
    getSessionUser: vi.fn(async () => mockedSessionUser.current),
  };
});

const createdFarmIds: string[] = [];

async function seedServiceFarm() {
  const farmId = crypto.randomUUID();
  createdFarmIds.push(farmId);
  await db.insert(farms).values({ id: farmId, slug: `svc-${farmId.slice(0, 8)}`, name: "Granja Servicio Test" });
  return runWithFarmContext(farmId, async () => {
    const location = await createTestFarmLocation();
    const [feed] = await db.insert(feedInventory).values({
      name: "Concentrado Servicio",
      category: "Concentrado",
      feedType: "Concentrado Aves",
      unit: "kg",
      currentStock: "2",
      costPerUnit: "2900",
    }).returning();
    const [stage] = await db.insert(catalogos).values({
      category: "etapa_crecimiento",
      value: "Servicio Postura",
      tipo: "gallina",
      minWeeks: 20,
      maxWeeks: null,
    }).returning();
    await db.insert(feedPrograms).values({
      stageCatalogoId: stage.id,
      feedId: feed.id,
      percentage: "100",
      dailyAmountPerHen: "100",
    });
    const birth = new Date();
    birth.setMonth(birth.getMonth() - 6);
    await db.insert(hens).values({
      code: `G-${farmId.slice(0, 6)}`,
      breed: "Hy-Line Brown",
      birthDate: birth.toISOString().slice(0, 10),
      status: "activa",
      locationId: location.id,
    });
    return { farmId, feed, location };
  });
}

beforeAll(async () => {
  await runPendingMigrations(pool);
});

afterAll(async () => {
  mockedSessionUser.current.farmId = DEFAULT_FARM_ID;
  for (const farmId of createdFarmIds) {
    await purgeTestFarm(farmId).catch(() => undefined);
  }
});

describe("registerFeedMovement con descuento automático siempre activo", () => {
  it("acepta consumo manual de postura aunque el programa ya descontó ese día: warning, sin 409", async () => {
    const asOf = todayColombiaIso();
    const { farmId, feed, location } = await seedServiceFarm();
    await runWithFarmContext(farmId, async () => {
      await runFeedProgramCatchup(asOf); // materializa el auto-consumo de hoy
      const result = await registerFeedMovement({
        feedId: feed.id,
        quantity: "0.05",
        isEntry: false,
        movementType: "consumo_manual",
        locationId: location.id,
        date: asOf,
        productionPurpose: "postura_huevo",
      });
      expect(result.warning).toBeTruthy();
      expect(result.warning).toContain("consumo automático");
    });
  });

  it("acepta una salida mayor al stock con stock negativo: sin 400, stock más negativo y warning de duplicación", async () => {
    const asOf = todayColombiaIso();
    const { farmId, feed, location } = await seedServiceFarm();
    await runWithFarmContext(farmId, async () => {
      await db.update(feedInventory).set({ currentStock: "-0.5" }).where(eq(feedInventory.id, feed.id));
      const result = await registerFeedMovement({
        feedId: feed.id,
        quantity: "0.5",
        isEntry: false,
        locationId: location.id,
        date: asOf,
      });
      expect(result.inserted).toBeTruthy();
      // registerFeedMovement invoca runFeedProgramCatchup internamente (línea 118):
      // auto-consumo de hoy 0.1 kg (1 gallina × 100 g) → stock -0.6; salida manual 0.5 → -1.1.
      // El auto-consumo solapa con la salida manual → warning no bloqueante.
      expect(result.warning).toBeTruthy();
      const [stock] = await db.select().from(feedInventory).where(eq(feedInventory.id, feed.id));
      expect(Number(stock.currentStock)).toBeCloseTo(-1.1, 5);
    });
  });

  it("POST /movimientos devuelve 201 con el campo warning", async () => {
    const asOf = todayColombiaIso();
    const { farmId, feed, location } = await seedServiceFarm();
    mockedSessionUser.current.farmId = farmId;
    await runWithFarmContext(farmId, async () => {
      await runFeedProgramCatchup(asOf);
      const req = new NextRequest("http://localhost/api/produccion/alimentacion/movimientos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: crypto.randomUUID(),
          feedId: feed.id,
          quantity: "0.05",
          isEntry: false,
          movementType: "consumo_manual",
          locationId: location.id,
          date: asOf,
          productionPurpose: "postura_huevo",
        }),
      });
      const res = await movimientosPOST(req);
      expect(res.status).toBe(201);
      const body = await res.json();
      expect(body.warning).toContain("consumo automático");
    });
  });
});

// Fase 3 (Ruling 17e): el módulo de alimentación es solo operación — las compras se
// registran únicamente como egreso central (Path B /api/finanzas con feedId), así que
// una entrada del módulo nunca genera una transacción financiera.
describe("registerFeedMovement — entradas son solo operación (sin egreso automático)", () => {
  it("entrada de un alimento comprado (Concentrado, costo > 0) mueve stock pero no crea transacción", async () => {
    const asOf = todayColombiaIso();
    const { farmId, feed, location } = await seedServiceFarm();
    await runWithFarmContext(farmId, async () => {
      await runFeedProgramCatchup(asOf); // fija el checkpoint para que el stock inicial sea determinista
      const [antes] = await db.select().from(feedInventory).where(eq(feedInventory.id, feed.id));
      const result = await registerFeedMovement({
        feedId: feed.id,
        quantity: "10",
        isEntry: true,
        movementType: "donacion",
        locationId: location.id,
        date: asOf,
      });
      expect(result.inserted).toBeTruthy();
      const [stock] = await db.select().from(feedInventory).where(eq(feedInventory.id, feed.id));
      expect(Number(stock.currentStock)).toBeCloseTo(Number(antes.currentStock) + 10, 5);
      const linked = await db.select().from(transactions)
        .where(and(eq(transactions.sourceType, "alimento"), eq(transactions.sourceId, result.inserted.id)));
      expect(linked.length).toBe(0);
    });
  });

  it("entrada sin movementType explícito queda etiquetada 'otro' (Ruling 27: las compras no se registran en el módulo)", async () => {
    const asOf = todayColombiaIso();
    const { farmId, feed, location } = await seedServiceFarm();
    await runWithFarmContext(farmId, async () => {
      const result = await registerFeedMovement({
        feedId: feed.id,
        quantity: "5",
        isEntry: true,
        locationId: location.id,
        date: asOf,
      });
      expect(result.inserted.movementType).toBe("otro");
    });
  });
});
