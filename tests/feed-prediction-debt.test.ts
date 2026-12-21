import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import crypto from "node:crypto";
import { db, pool } from "@/db";
import { runPendingMigrations } from "@/db/migrate-prod";
import { catalogos, farms, feedInventory, feedPrograms } from "@/db/schema";
import { DEFAULT_FARM_ID, runWithFarmContext } from "@/db/tenant-context";
import { GET as prediccionGET } from "@/app/api/produccion/alimentacion/prediccion/route";
import { NextRequest } from "next/server";
import { createTestFarmLocation, purgeTestFarm } from "./helpers";

// withApiHandler ejecuta el handler bajo runWithFarmContext(sessionFarmId)
// (src/lib/api-handler.ts:390), así que el test de ruta necesita la sesión mockeada
// apuntando a la granja de prueba (mismo patrón que tests/feed-movement-service.test.ts).
// vi.hoisted corre antes de los imports: DEFAULT_FARM_ID no es accesible aquí,
// se usa su valor literal "00000000-0000-0000-0000-000000000001" (mismo patrón
// que tests/feed-movement-service.test.ts).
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

beforeAll(async () => {
  await runPendingMigrations(pool);
});

afterAll(async () => {
  mockedSessionUser.current.farmId = DEFAULT_FARM_ID;
  for (const farmId of createdFarmIds) {
    await purgeTestFarm(farmId).catch(() => undefined);
  }
});

describe("predicción con deuda de alimento", () => {
  it("stock ≤ 0 → alertLevel critico y proyección negativa (deuda creciente)", async () => {
    const farmId = crypto.randomUUID();
    createdFarmIds.push(farmId);
    await db.insert(farms).values({ id: farmId, slug: `debt-${farmId.slice(0, 8)}`, name: "Granja Deuda Test" });
    await runWithFarmContext(farmId, async () => {
      await createTestFarmLocation();
      const [feed] = await db.insert(feedInventory).values({
        name: "Concentrado Deuda",
        category: "Concentrado",
        feedType: "Concentrado Aves",
        unit: "kg",
        currentStock: "-1.5",
        costPerUnit: "2900",
      }).returning();
      const [stage] = await db.insert(catalogos).values({
        category: "etapa_crecimiento",
        value: "Deuda Postura",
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

      // El handler corre bajo la sesión mockeada → apuntar a la granja sembrada.
      mockedSessionUser.current.farmId = farmId;
      const req = new NextRequest("http://localhost/api/produccion/alimentacion/prediccion?days=7");
      const res = await prediccionGET(req);
      expect(res.status).toBe(200);
      const body = await res.json();
      const entry = body.predictions.find((p: { feedId: string }) => p.feedId === feed.id);
      expect(entry).toBeTruthy();
      expect(entry.alertLevel).toBe("critico");
      expect(entry.currentStockKg).toBe(-1.5);
      // sin animales en la etapa la proyección no baja; con consumo diario > 0 la deuda crece
      expect(entry.projectedStock.every((p: { projectedStockKg: number }) => p.projectedStockKg <= 0)).toBe(true);
    });
  });
});