// tests/dietas-guardadas-api.test.ts
/**
 * Contrato de `POST /api/formulador/dietas`: guardar la mezcla elegida y activarla como programa de su etapa.
 *
 * Lo que se prueba acá es lo que el productor no puede verificar por su cuenta: que el plato guardado es el que
 * el motor recalcula (no el que el navegador dice que vio), que activar reemplaza el programa anterior de la
 * etapa en vez de sumarse a él, que un segundo guardado degrada al primero sin borrarlo, y —el caso que justifica
 * todo el incremento— que lo que quedó escrito es exactamente lo que el catch-up va a servir al día siguiente.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import crypto from "node:crypto";
import { and, eq } from "drizzle-orm";
import { NextRequest } from "next/server";
import { db, pool } from "@/db";
import { runPendingMigrations } from "@/db/migrate-prod";
import { catalogos, feedDiets, feedDietItems, feedInventory, feedMovements, feedPrograms, farms, hens } from "@/db/schema";
import { runWithFarmContext } from "@/db/tenant-context";
import { getApiPermission, hasApiPermission } from "@/lib/api-rbac";
import { runFeedProgramCatchup } from "@/lib/feeding/runProgram";
import { todayColombiaIso } from "@/lib/date-validation";
import { GET, POST } from "@/app/api/formulador/dietas/route";
import { createTestFarmLocation, purgeTestFarm } from "./helpers";

const mockedSession = vi.hoisted(() => ({
  current: null as null | {
    id: string; username: string; name: string; role: string; farmId: string; homeFarmId: string;
  },
}));

// `withApiHandler` toma la sesión de `getSessionUser` y corre el handler bajo el contexto de granja, así que
// esta es la única forma de probar la ruta: cambiar el rol y la finca simulados.
vi.mock("@/lib/auth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/auth")>();
  return { ...actual, getSessionUser: vi.fn(async () => mockedSession.current) };
});

const GRANJA = crypto.randomUUID();
let etapa = "";
let trigo = "";

/**
 * Postura que cierra: el plato real de una parvada -maíz por energía, concentrado y soya por proteína,
 * carbonato y fosfato por mineral- con saco y precio de bodega en la finca. El fosfato no es relleno: el
 * maestro tiene una sola fila con P disponible alta (IG-117, 13.7 % MS) y sin ella el LP se estrella contra el
 * piso de 0.4 % de fósforo de la postura.
 *
 * `disponibles` NO encierra el pool: obliga a que esas filas entren con un piso de inclusión y el resto del
 * catálogo y de la despensa completa la mezcla al mínimo costo. Por eso el plato sale con seis filas, incluidas
 * las que nadie marcó (el trigo, que acá además es el programa viejo de la etapa).
 */
const MEZCLA = "especie=gallina&etapa=gallina_postura&gramos=118&disponibles=IG-015,IG-001,IG-025,IG-115,IG-117";

/** Quitar todo lo que aporta proteína no deja plato: el motor lo dice fila por fila y ese es el 400. */
const SIN_PROTEINA = "especie=gallina&etapa=gallina_postura&gramos=118"
  + "&excluidos=IG-001,IG-025,IG-026,IG-027,IG-011,IG-012";

function sesion(role: string) {
  mockedSession.current = {
    id: "00000000-0000-0000-0000-000000000099", username: `prueba-${role}`, name: "Usuario de prueba",
    role, farmId: GRANJA, homeFarmId: GRANJA,
  };
}

async function post(body: unknown, role = "propietario") {
  sesion(role);
  const res = await POST(new NextRequest("http://localhost/api/formulador/dietas", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  }));
  return { status: res.status, json: await res.json().catch(() => null) };
}

const plato = (nombre: string, consulta = MEZCLA, extra: Record<string, unknown> = {}) =>
  post({ nombre, consulta, animales: 120, ...extra });

async function get(q = "", role = "propietario") {
  sesion(role);
  const res = await GET(new NextRequest(`http://localhost/api/formulador/dietas${q}`));
  return { status: res.status, json: await res.json().catch(() => null) };
}

beforeAll(async () => {
  await runPendingMigrations(pool);
  await db.insert(farms).values({ id: GRANJA, slug: `dietas-${GRANJA.slice(0, 8)}`, name: "Granja Dietas API" });
  // Todo el sembrado va dentro del contexto: así `farm_id` sale de la misma llave que van a usar la ruta y el
  // catch-up, y el purge de ciclo de vida no encuentra referencias cruzadas.
  await runWithFarmContext(GRANJA, async () => {
    const [e] = await db.insert(catalogos).values({
      category: "etapa_crecimiento", value: "Postura", tipo: "gallina", minWeeks: 20, maxWeeks: null,
    }).returning({ id: catalogos.id });
    etapa = e.id;
    await db.insert(feedInventory).values([
      { name: "Maíz amarillo seco", unit: "kg", standardCatalogId: "IG-015", currentStock: "40", costPerUnit: "2000" },
      { name: "Concentrado de ponedoras", unit: "kg", standardCatalogId: "IG-001", currentStock: "40", costPerUnit: "3200" },
      { name: "Harina de soya solventada", unit: "kg", standardCatalogId: "IG-025", currentStock: "40", costPerUnit: "3800" },
      { name: "Carbonato de calcio", unit: "kg", standardCatalogId: "IG-115", currentStock: "40", costPerUnit: "1500" },
      { name: "Fosfato dicálcico apto para aves", unit: "kg", standardCatalogId: "IG-117", currentStock: "40", costPerUnit: "2600" },
    ]);
    const [forrajero] = await db.insert(feedInventory).values({
      name: "Trigo blando en grano", unit: "kg", standardCatalogId: "IG-019", currentStock: "40", costPerUnit: "2100",
    }).returning({ id: feedInventory.id });
    trigo = forrajero.id;
    // El programa viejo de la etapa: se reemplaza, no se suma.
    await db.insert(feedPrograms).values({ stageCatalogoId: etapa, feedId: trigo, percentage: "100", dailyAmountPerHen: "118" });
    // Una gallina activa en la etapa, para que el catch-up tenga a quién servirle.
    const lugar = await createTestFarmLocation();
    const nacimiento = new Date();
    nacimiento.setMonth(nacimiento.getMonth() - 30);          // ~26 semanas: postura
    await db.insert(hens).values({
      code: `D-${GRANJA.slice(0, 6)}`, breed: "Hy-Line Brown",
      birthDate: nacimiento.toISOString().slice(0, 10), status: "activa", locationId: lugar.id,
    });
  });
}, 240_000);

afterAll(async () => {
  mockedSession.current = null;
  await purgeTestFarm(GRANJA).catch(() => undefined);
});

describe("POST /api/formulador/dietas", () => {
  it("guarda el plato, reemplaza el programa y deja UNA sola activa", async () => {
    const { status, json } = await plato("Postura económica");
    expect(status, JSON.stringify(json)).toBe(201);

    expect(json.dieta.gramosPorAnimal).toBeTruthy();
    expect(json.dieta.costoAnimalDia).not.toBe("0.0000");
    expect(json.descontaraDesde).toMatch(/^\d{4}-\d{2}-\d{2}$/);

    const items = await db.select().from(feedDietItems).where(eq(feedDietItems.dietId, json.dieta.id));
    expect(items.length).toBeGreaterThan(0);
    expect(items.reduce((a, i) => a + Number(i.gramosPorAnimal), 0)).toBeCloseTo(118, 1);   // el plato cierra

    // El programa quedó siendo el plato, no una suma: una fila por saco distincto y el viejo 100 % de trigo fuera.
    const despues = await db.select().from(feedPrograms).where(eq(feedPrograms.stageCatalogoId, etapa));
    expect(despues.map((d) => d.feedId).sort())
      .toEqual([...new Set(items.filter((i) => Number(i.gramosPorAnimal) > 0).map((i) => i.feedInventoryId))].sort());
    expect(despues.some((d) => d.feedId === trigo && d.percentage === "100.00")).toBe(false);
    expect(Math.round(despues.reduce((a, d) => a + Number(d.percentage), 0))).toBe(100);

    const activas = await db.select().from(feedDiets)
      .where(and(eq(feedDiets.farmId, GRANJA), eq(feedDiets.estado, "activa")));
    expect(activas).toHaveLength(1);
  });

  it("el servidor recalcula: las filas que el cliente inventa no se persisten", async () => {
    const { status, json } = await plato("Con filas inventadas", MEZCLA, {
      lineas: [{ ig: "IG-099", nombre: "Harina de solombriz", gramosPorAnimal: 900, participacionTalCualPct: 80 }],
      costoKgTalCual: 0,
    });
    expect(status, JSON.stringify(json)).toBe(201);
    const items = await db.select().from(feedDietItems).where(eq(feedDietItems.dietId, json.dieta.id));
    expect(items.some((i) => i.ig === "IG-099")).toBe(false);
    expect(items.every((i) => i.nombre !== "Harina de solombriz")).toBe(true);

    const [dieta] = await db.select().from(feedDiets).where(eq(feedDiets.id, json.dieta.id));
    expect(Number(dieta.costoKgTalCual)).toBeGreaterThan(0);        // el 0 del cuerpo no llegó a la tabla
  });

  it("un segundo guardado degrada el anterior a reemplazada, no lo borra", async () => {
    const primera = await plato("Primera");
    const segunda = await plato("Segunda");
    expect(segunda.status, JSON.stringify(segunda.json)).toBe(201);
    expect(segunda.json.dieta.revision).toBe(primera.json.dieta.revision + 1);

    const [vieja] = await db.select().from(feedDiets).where(eq(feedDiets.id, primera.json.dieta.id));
    expect(vieja.estado).toBe("reemplazada");
    expect(vieja).toBeTruthy();                                    // sigue ahí: la historia no se borra
  });

  it("etapa no publicada: 409 que nombra las etapas de esa especie y no escribe nada", async () => {
    const antes = await db.select({ id: feedDiets.id }).from(feedDiets);
    const { status, json } = await plato("De otra especie", "especie=cuy&etapa=cuy_cria&gramos=30&precio=3000");
    expect(status).toBe(409);
    expect(json.motivo).toBe("sin_etapa");
    expect(Array.isArray(json.etapas)).toBe(true);
    expect((await db.select({ id: feedDiets.id }).from(feedDiets)).length).toBe(antes.length);
  });

  it("rechaza la consulta ilegible y la mezcla que no cierra, con el motivo del motor", async () => {
    const ilegible = await plato("X", "especie=gallina&etapa=no_existe");
    expect(ilegible.status).toBe(400);
    expect(ilegible.json.error).toContain("no_existe");

    // Sin ninguna fila proteica el LP no cierra, y el 400 no es un genérico: trae el cuello de botella del motor.
    const imposible = await plato("Y", SIN_PROTEINA);
    expect(imposible.status).toBe(400);
    expect(imposible.json.error).toContain("proteína");

    const propias = await plato("Z", "especie=gallina&etapa=gallina_postura&gramos=118&disponibles=FINCA-SUERO");
    expect(propias.status).toBe(400);
    expect(propias.json.error).toMatch(/FINCA-SUERO|suero/i);
  });

  it("quien no gestiona producción no guarda; el operario sí", () => {
    // `normalizeRole` manda lo desconocido a `operario` (falla cerrado hacia abajo, nunca a admin), así que el
    // caso negativo hay que pedirlo con roles reales que no tienen `production:write`.
    for (const rol of ["veterinario", "comercial", "financiero", "directivo"]) {
      expect(hasApiPermission(rol, getApiPermission("/api/formulador/dietas", "POST")), rol).toBe(false);
    }
    expect(hasApiPermission("operario", getApiPermission("/api/formulador/dietas", "POST"))).toBe(true);
    expect(hasApiPermission("admin", getApiPermission("/api/formulador/dietas", "POST"))).toBe(true);
  });

  it("sin sesión la ruta responde 401 y no escribe dieta", async () => {
    mockedSession.current = null;
    const antes = await db.select({ id: feedDiets.id }).from(feedDiets).where(eq(feedDiets.farmId, GRANJA));
    const res = await POST(new NextRequest("http://localhost/api/formulador/dietas", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nombre: "Anónima", consulta: MEZCLA, animales: 100 }),
    }));
    expect(res.status).toBe(401);
    expect((await db.select({ id: feedDiets.id }).from(feedDiets).where(eq(feedDiets.farmId, GRANJA))).length)
      .toBe(antes.length);
  });

  it("lo guardado es lo que el catch-up sirve al día siguiente", async () => {
    const { status, json } = await plato("Al motor");
    expect(status, JSON.stringify(json)).toBe(201);
    const dia = json.descontaraDesde as string;
    expect(dia <= todayColombiaIso()).toBe(true);

    await runWithFarmContext(GRANJA, async () => {
      await runFeedProgramCatchup(dia);
      const items = await db.select().from(feedDietItems).where(eq(feedDietItems.dietId, json.dieta.id));
      const consumos = await db.select().from(feedMovements)
        .where(and(eq(feedMovements.movementType, "consumo_programa"), eq(feedMovements.date, dia)));
      expect(consumos.length, "el catch-up no materializó el programa activado").toBeGreaterThan(0);
      expect(consumos.every((c) => items.some((i) => i.feedInventoryId === c.feedId))).toBe(true);
      expect(consumos.reduce((a, c) => a + Number(c.quantity), 0)).toBeGreaterThan(0);
    });
  });
});
describe("GET /api/formulador/dietas", () => {
  it("lista la etapa con sus renglones y el día desde el que cobra", async () => {
    const { json } = await plato("Listada");
    const r = await get("?etapa=gallina_postura");
    expect(r.status, JSON.stringify(r.json)).toBe(200);
    expect(r.json.descontaraDesde).toMatch(/^\d{4}-\d{2}-\d{2}$/);

    const encontrada = r.json.dietas.find((d: { id: string }) => d.id === json.dieta.id);
    expect(encontrada, "la mezcla guardada no apareció en su etapa").toBeTruthy();
    expect(encontrada.lineas.length).toBeGreaterThan(0);
    expect(encontrada.activatedAt).toBeTruthy();
    expect(encontrada.insumos).toBeUndefined();      // la cadena cruda no viaja para pintar una lista
  });

  it("sin filtro: a lo sumo una activa por etapa y la lista acotada", async () => {
    const r = await get();
    expect(r.status).toBe(200);
    expect(r.json.dietas.length).toBeLessThanOrEqual(20);
    const activasPorEtapa = new Map<string, number>();
    for (const d of r.json.dietas.filter((d: { estado: string }) => d.estado === "activa")) {
      activasPorEtapa.set(d.stageKey, (activasPorEtapa.get(d.stageKey) ?? 0) + 1);
    }
    expect([...activasPorEtapa.values()].every((n) => n <= 1)).toBe(true);
  });

  it("quien no lee finanzas ve el plato sin dinero", async () => {
    const conDinero = await get("?etapa=gallina_postura");
    expect(conDinero.json.dietas[0].costoKgTalCual).toBeTruthy();

    const r = await get("?etapa=gallina_postura", "operario");
    expect(r.status).toBe(200);                      // ver qué se da no es leer finanzas
    for (const d of r.json.dietas) {
      expect(d.costoKgTalCual).toBeUndefined();
      expect(d.costoAnimalDia).toBeUndefined();
      expect(d.lineas.every((l: { precioKgTalCual?: number }) => l.precioKgTalCual === undefined)).toBe(true);
      expect(d.lineas.length).toBeGreaterThan(0);    // redactar no es negar la mezcla
    }
  });

  it("una sola consulta para dietas y renglones, sin importar cuántas haya", async () => {
    await plato("Otra");
    const spy = vi.spyOn(db, "select");
    const una = await get();
    const consultas = spy.mock.calls.length;
    spy.mockRestore();

    await plato("Y otra");
    const spy2 = vi.spyOn(db, "select");
    const dos = await get();
    const consultas2 = spy2.mock.calls.length;
    spy2.mockRestore();

    expect(dos.json.dietas.length).toBeGreaterThan(una.json.dietas.length);
    expect(consultas2, "el listado crece una consulta por dieta: es N+1").toBe(consultas);
  });

  it("`lote` ilegible se rechaza antes de tocar la tabla", async () => {
    const r = await get("?lote=no-es-uuid");
    expect(r.status).toBe(400);
    expect(r.json.error).toContain("lote");
  });
});
