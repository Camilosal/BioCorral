/**
 * Propagación del maestro a las bodegas, con doble candado (tarea 7, spec B0 §5).
 *
 * La regla que protege el número que midió el granjero: una celda de bodega se reescribe **solo si** sigue
 * declarada en `nutrition_profile.derivedFromMaster` (candado 1) **y** el valor guardado coincide con el que el
 * maestro tenía antes del cambio (candado 2). Todo lo que no cumpla las dos queda intacto y sin aviso.
 *
 * El archivo siembra su propia bodega y su propia fila del maestro (`IG-952`) en `gallinero_ci`. No lee
 * `feed_inventory` pelado: medido el 2026-12-26, `el_gallinero` tiene 37 bodegas ligadas al maestro y **0** con
 * `derivedFromMaster` poblado, así que un test sin fixture pasaría por vacío, no por correcto. `IG-952` y no
 * `IG-951`: la 951 es la fila centinela de `tests/feed-master-write-route.test.ts` y el paso 7 de esta tarea
 * corre los dos archivos juntos.
 */
import { NextRequest } from "next/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { eq, inArray, sql } from "drizzle-orm";
import { db, pool } from "@/db";
import { controlDb } from "@/db/control";
import { feedInventory, feedMasterEdits, feedMasterNotices, users } from "@/db/schema";
import { DEFAULT_FARM_ID, runWithFarmContext } from "@/db/tenant-context";
import { runPendingMigrations } from "@/db/migrate-prod";
import { getSessionUser } from "@/lib/auth";
import { invalidateFeedMasterCache } from "@/lib/feeding/feed-master-repository";
import { MAESTRO_A_BODEGA } from "@/lib/feeding/feed-master-propagation";
import { COLUMNAS_DERIVABLES_DEL_MAESTRO } from "@/lib/feeding/standard-feed-catalog";
import { PATCH as maestroPatch } from "@/app/api/superadmin/maestro-alimentos/[ig]/route";

const IG = "IG-952";
/** Sesión con id `uuid`: `feed_master_edits.edited_by` es uuid y la sesión global de prueba trae `"test-user"`. */
const USUARIO_CURADOR = "00000000-0000-0000-0000-0000000000f3";
const USUARIO_NOMBRE = "curador_maestro_t7";
const idsBodega: string[] = [];

/** Lo que la ruta devuelve hoy (`ok`, `item`, `cambiadas`, `historial`) más el bloque anidado de esta tarea. */
interface RespuestaPatch {
  ok?: boolean;
  cambiadas?: string[];
  propagacion?: { propagadas: number; avisos: number; fallidas: Array<{ farmId: string; error: string }> };
}

/** Baseline del maestro: MS 88, proteína 20 % MS → 17,60 % tal cual. P disponible y calcio: sin dato. */
const FUENTES_BASE = {
  dry_matter: "fao.org/x: Dry matter | % as fed | 88.0",
  crude_protein: "fao.org/x: Crude protein | % DM | 20.0",
};

async function sembrarBodega(
  profile: Record<string, unknown>,
  dryMatterPct: string | null,
  celdas: Record<string, string | null> = {},
): Promise<string> {
  return runWithFarmContext(DEFAULT_FARM_ID, async () => {
    const [fila] = await db.insert(feedInventory).values({
      name: "Bodega de propagación", category: "Concentrado", feedType: "Otro", unit: "kg",
      standardCatalogId: IG, dryMatterPct, nutritionProfile: profile, ...celdas,
    }).returning({ id: feedInventory.id });
    // Se anota antes de aseverar: un fallo a mitad del caso no puede dejar la fila viva para la suite.
    idsBodega.push(fila.id);
    return fila.id;
  });
}

async function leerBodega(id: string) {
  return runWithFarmContext(DEFAULT_FARM_ID, async () =>
    (await db.select().from(feedInventory).where(eq(feedInventory.id, id)))[0]);
}

async function parchar(body: unknown): Promise<{ status: number; json: RespuestaPatch }> {
  const res = await maestroPatch(
    new NextRequest(`http://localhost:3000/api/superadmin/maestro-alimentos/${IG}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ ig: IG }) },
  );
  return { status: res.status, json: await res.json() as RespuestaPatch };
}

/** El anidado falla ruidoso: sin `propagacion` en la respuesta, el caso se cae acá y no en un `undefined`. */
function propagacionDe(json: RespuestaPatch) {
  expect(json.propagacion, "la respuesta del PATCH no trae `propagacion`").toBeDefined();
  return json.propagacion!;
}

async function contarAvisos(): Promise<number> {
  const res = await controlDb.execute(sql.raw(
    `SELECT count(*)::int AS n FROM feed_master_notices WHERE master_id = '${IG}'`,
  ));
  return Number((res as unknown as { rows: Array<{ n: number }> }).rows[0]?.n ?? 0);
}

/**
 * Avisos de retirada de la fila. Filtrado por `column_name` y no «el primero de la lista»: los cinco casos
 * anteriores del archivo ya dejaron sus avisos nutricionales sobre la misma IG, ordenados antes que este.
 */
async function avisosDeRetirada(): Promise<Array<Record<string, unknown>>> {
  const res = await controlDb.execute(sql.raw(
    `SELECT column_name, value_before, value_after, bodegas_afectadas FROM feed_master_notices
      WHERE master_id = '${IG}' AND column_name = 'status' ORDER BY created_at, id`,
  ));
  return (res as unknown as { rows: Array<Record<string, unknown>> }).rows;
}

beforeAll(async () => {
  await runPendingMigrations(pool);
  await db.insert(users).values({
    id: USUARIO_CURADOR, username: USUARIO_NOMBRE, passwordHash: "hash-not-used",
    name: "Curador de Propagación", role: "admin", farmId: DEFAULT_FARM_ID,
  }).onConflictDoNothing();
  vi.mocked(getSessionUser).mockResolvedValue({
    id: USUARIO_CURADOR, username: USUARIO_NOMBRE, name: "Curador de Propagación",
    role: "admin", farmId: DEFAULT_FARM_ID, homeFarmId: DEFAULT_FARM_ID,
  });
  await limpiar();
  await sembrarMaestro();
}, 120_000);

async function limpiar(): Promise<void> {
  await runWithFarmContext(DEFAULT_FARM_ID, async () =>
    db.delete(feedInventory).where(eq(feedInventory.standardCatalogId, IG)));
  await controlDb.delete(feedMasterNotices).where(eq(feedMasterNotices.masterId, IG));
  await controlDb.delete(feedMasterEdits).where(eq(feedMasterEdits.masterId, IG));
}

async function sembrarMaestro(): Promise<void> {
  await controlDb.execute(sql.raw(
    `INSERT INTO feed_master_items (id, "group", name, status, row_role, sanitary_status, dry_matter_pct,
        crude_protein_dm_pct, source_url, composition_reviewed_at, field_sources)
     VALUES ('${IG}', 'Pruebas', 'Ingrediente de propagación', 'published', 'alimento', 'CONDICIONAL',
        88.00, 20.00, 'https://fao.org/x', '2026-12-01', '${JSON.stringify(FUENTES_BASE)}')
     ON CONFLICT (id) DO UPDATE SET dry_matter_pct = 88.00, crude_protein_dm_pct = 20.00,
        available_phosphorus_dm_pct = NULL, status = 'published', sanitary_status = 'CONDICIONAL',
        source_url = 'https://fao.org/x', composition_reviewed_at = '2026-12-01',
        field_sources = '${JSON.stringify(FUENTES_BASE)}'`,
  ));
  invalidateFeedMasterCache();
}

afterAll(async () => {
  await runWithFarmContext(DEFAULT_FARM_ID, async () => {
    if (idsBodega.length) await db.delete(feedInventory).where(inArray(feedInventory.id, idsBodega));
  });
  await limpiar();
  await controlDb.execute(sql.raw(`DELETE FROM feed_master_items WHERE id = '${IG}'`));
  await controlDb.execute(sql.raw(`DELETE FROM users WHERE id = '${USUARIO_CURADOR}'`));
  invalidateFeedMasterCache();
});

describe("propagación con doble candado", () => {
  it("las ocho columnas derivables de bodega tienen traducción desde el maestro", () => {
    // El tipado ya imposibilita un valor fuera de la lista cerrada; lo que esta ancla evita es el olvido
    // inverso: que alguien agregue una novena columna a `COLUMNAS_DERIVABLES_DEL_MAESTRO` (el alta la rellena,
    // la ficha la atribuye) y la propagación la deje fuera en silencio.
    const traducidas = new Set(Object.values(MAESTRO_A_BODEGA).filter(Boolean) as string[]);
    expect(COLUMNAS_DERIVABLES_DEL_MAESTRO.filter((c) => !traducidas.has(c))).toEqual([]);
  });


  // Cada caso arranca del mismo baseline: los cinco parchan la misma fila del maestro y siembran bodega sobre
  // la misma IG, así que sin esto el orden de declaración decidiría qué encuentra cada candado — y
  // `bodegas_afectadas` contaría las bodegas de los casos anteriores, no la del caso en curso. Los avisos, en
  // cambio, sí se acumulan a propósito: las aserciones trabajan con delta (antes/después), no con tabla vacía.
  beforeEach(async () => {
    await runWithFarmContext(DEFAULT_FARM_ID, async () =>
      db.delete(feedInventory).where(eq(feedInventory.standardCatalogId, IG)));
    await sembrarMaestro();
  });

  it("celda declarada derivada y coincidente: se actualiza, se avisa y ninguna granja falla", async () => {
    const id = await sembrarBodega({ derivedFromMaster: ["dryMatterPct"] }, "88.00");
    const antes = await contarAvisos();
    const res = await parchar({ patch: { dryMatterPct: "90.5" } });
    expect(res.status, JSON.stringify(res.json)).toBe(200);
    expect(propagacionDe(res.json).propagadas).toBe(1);
    expect(propagacionDe(res.json).avisos).toBe(1);
    expect(propagacionDe(res.json).fallidas, JSON.stringify(propagacionDe(res.json).fallidas)).toEqual([]);
    expect(Number((await leerBodega(id)).dryMatterPct)).toBeCloseTo(90.5, 2);
    expect(await contarAvisos()).toBe(antes + 1);
  });

  it("celda declarada pero con número propio del granjero: intacta y sin aviso", async () => {
    const id = await sembrarBodega({ derivedFromMaster: ["dryMatterPct"] }, "85.00"); // 85 ≠ 88: midió
    const antes = await contarAvisos();
    const res = await parchar({ patch: { dryMatterPct: "91.0" } });
    expect(propagacionDe(res.json).propagadas).toBe(0);
    expect(propagacionDe(res.json).avisos).toBe(0);
    expect(Number((await leerBodega(id)).dryMatterPct)).toBeCloseTo(85.0, 2);
    expect(await contarAvisos()).toBe(antes);
  });

  it("bodega sin `derivedFromMaster`: intacta y sin aviso, aunque el número casara", async () => {
    const id = await sembrarBodega({}, "88.00"); // coincidente a propósito: el candado 1 es el que la salva
    const antes = await contarAvisos();
    const res = await parchar({ patch: { dryMatterPct: "92.0" } });
    expect(propagacionDe(res.json).propagadas).toBe(0);
    expect(Number((await leerBodega(id)).dryMatterPct)).toBeCloseTo(88.0, 2);
    expect(await contarAvisos()).toBe(antes);
  });

  it("celda vacía en la bodega y vacía en el maestro: se propaga (es el caso de las tres celdas de §1)", async () => {
    // IG-117 tiene P disponible vacío en el maestro y una bodega derivada lo heredó vacío. Al curarlo, la
    // bodega debe recibir el número: no hay desvío que respetar. Sin esta fila, `round2(NaN) !== round2(NaN)`
    // descartaba el caso en silencio y la tarea 9 curaba el maestro sin que llegara a ninguna granja.
    const id = await sembrarBodega({ derivedFromMaster: ["availablePhosphorusDmPct"] }, null, {
      availablePhosphorusDmPct: null,
    });
    const antes = await contarAvisos();
    const res = await parchar({ patch: {
      availablePhosphorusDmPct: "0.35",
      fieldSources: { ...FUENTES_BASE, available_phosphorus: "fao.org/x: disponible | g/kg | 350" },
      sourceUrl: "https://fao.org/x", compositionReviewedAt: "2026-12-26",
    } });
    expect(res.status, JSON.stringify(res.json)).toBe(200);
    expect(propagacionDe(res.json).propagadas).toBe(1);
    expect(Number((await leerBodega(id)).availablePhosphorusDmPct)).toBeCloseTo(0.35, 2);
    expect(await contarAvisos()).toBe(antes + 1);
  });

  it("la traducción de proteína no es identidad: 24 % MS llega como 21,12 % tal cual", async () => {
    // `crudeProteinDmPct` (maestro) alimenta `crudeProteinPct` (bodega) vía `crudeProteinAsFedPct` = 24 × 88 ÷ 100.
    // Filtrar el diff contra `COLUMNAS_DERIVABLES_DEL_MAESTRO` sin traducir (ese arreglo está escrito con
    // nombres de bodega) descartaría la proteína en silencio y daría verde: este caso es lo que lo impide.
    const id = await sembrarBodega({ derivedFromMaster: ["crudeProteinPct"] }, "88.00", {
      crudeProteinPct: "17.60",
    });
    const antes = await contarAvisos();
    const res = await parchar({ patch: {
      crudeProteinDmPct: "24",
      fieldSources: { ...FUENTES_BASE, crude_protein: "fao.org/x: Crude protein | % DM | 24.0" },
      sourceUrl: "https://fao.org/x", compositionReviewedAt: "2026-12-26",
    } });
    expect(res.status, JSON.stringify(res.json)).toBe(200);
    expect(propagacionDe(res.json).propagadas).toBe(1);
    expect(Number((await leerBodega(id)).crudeProteinPct)).toBeCloseTo(21.12, 2);
    expect(await contarAvisos()).toBe(antes + 1);
  });

  it("reintentar no duplica avisos ni reescribe celdas", async () => {
    const id = await sembrarBodega({ derivedFromMaster: ["dryMatterPct"] }, "88.00");
    const antes = await contarAvisos();
    const noOp = await parchar({ patch: { dryMatterPct: "88.0" } }); // mismo valor → diff vacío
    expect(noOp.json.cambiadas).toEqual([]);
    expect(noOp.json.propagacion, "sin cambio no hay nada que propagar").toBeUndefined();
    await parchar({ patch: { dryMatterPct: "92.0" } });
    await parchar({ patch: { dryMatterPct: "92.0" } }); // reintento del mismo cambio
    expect(await contarAvisos()).toBe(antes + 1);
    expect(Number((await leerBodega(id)).dryMatterPct)).toBeCloseTo(92.0, 2);
  });

  it("retirar la fila no pisa ninguna celda pero avisa a la granja", async () => {
    const id = await sembrarBodega({ derivedFromMaster: ["dryMatterPct"] }, "88.00");
    const antes = await contarAvisos();
    const res = await parchar({ patch: { status: "retirada" } });
    expect(res.status, JSON.stringify(res.json)).toBe(200);
    expect(propagacionDe(res.json).propagadas).toBe(0);
    // `1` y no el número de granjas: en `gallinero_ci` hay 132 filas en `farms`, y una retirada que avisara a
    // todas llenaría de pendientes la pantalla de las 131 que no compran este ingrediente.
    expect(propagacionDe(res.json).avisos).toBe(1);
    expect(Number((await leerBodega(id)).dryMatterPct)).toBeCloseTo(88.0, 2);
    const avisos = await avisosDeRetirada();
    expect(avisos).toHaveLength(1);
    const [aviso] = avisos;
    expect(aviso.column_name).toBe("status");
    expect(aviso.value_before).toBe("published");
    expect(aviso.value_after).toBe("retirada");
    expect(Number(aviso.bodegas_afectadas)).toBe(1);
  });
});
