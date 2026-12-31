// tests/dietas-guardadas-migracion.test.ts
/**
 * Contrato de la migración 0083: las tres tablas de las mezclas guardadas.
 *
 * Lo que se prueba acá es lo que los tasks 2-7 van a asumir sin volver a mirar: que `feed_diets` no deja dos
 * platos activos en la misma etapa, que borrar la etapa catalogada no borra la memoria de lo que se dio de
 * comer, que `feed_diet_items` declara su `farm_id` (sin él, `prepare_farm_lifecycle_purge` abortaría el
 * purgado de cualquier finca con mezclas guardadas) y que el borrador anónimo vive fuera del alcance por finca.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import crypto from "node:crypto";
import { eq, inArray, sql } from "drizzle-orm";
import { db, pool } from "@/db";
import { catalogos, feedDiets, feedDietItems, farms, publicRationDrafts } from "@/db/schema";
import { runPendingMigrations } from "@/db/migrate-prod";
import { purgeTestFarm } from "./helpers";

// `randomUUID` y no una constante: las corridas anteriores dejan la finca sembrada si el proceso muere antes
// del `afterAll`, y un `farms_pkey` duplicado en el `beforeAll` silenciaría los seis casos.
const GRANJA = crypto.randomUUID();
const Borradores: string[] = [];

/** Drizzle envuelve el error de Postgres en `Failed query: …` y el nombre de la restricción queda en `cause`
 *  (`node_modules/src/pg-core/session.ts:73`), así que mirar solo `error.message` no prueba nada. */
function textoDelError(e: unknown): string {
  const partes: string[] = [];
  let actual: unknown = e;
  for (let i = 0; i < 5 && actual; i++) {
    partes.push(actual instanceof Error ? actual.message : String(actual));
    actual = (actual as { cause?: unknown }).cause;
  }
  return partes.join(" ");
}

async function chocaCon(p: Promise<unknown>, constraint: string): Promise<void> {
  const error = await p.then(() => null, (e: unknown) => e);
  expect(error, `se esperaba un rechazo por ${constraint}`).toBeTruthy();
  expect(textoDelError(error)).toContain(constraint);
}

async function columnas(tabla: string): Promise<Set<string>> {
  const res = await db.execute(sql`
    SELECT column_name FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = ${tabla}`);
  return new Set((res as unknown as { rows: Array<{ column_name: string }> }).rows.map((r) => r.column_name));
}

async function sembrarEtapa(value: string, min: number | null, max: number | null): Promise<string> {
  const [fila] = await db.insert(catalogos).values({
    farmId: GRANJA, category: "etapa_crecimiento", value, tipo: "gallina",
    minWeeks: min, maxWeeks: max, isActive: true,
  }).returning({ id: catalogos.id });
  return fila.id;
}

async function insertarDieta(
  stageCatalogoId: string, estado: "guardada" | "activa", revision: number, stageKey = "gallina_postura",
) {
  const [fila] = await db.insert(feedDiets).values({
    farmId: GRANJA, nombre: `Dieta ${revision}`, especie: "gallina", stageKey,
    stageCatalogoId, gramosPorAnimal: "118.00", animales: 120,
    costoKgTalCual: "2035.4000", costoAnimalDia: "240.2000",
    insumos: { consulta: true }, revision, estado,
  }).returning({ id: feedDiets.id });
  return fila.id;
}

beforeAll(async () => {
  await runPendingMigrations(pool);
  await db.insert(farms).values({ id: GRANJA, slug: `dietas-${GRANJA.slice(0, 8)}`, name: "Granja Dietas Test" });
}, 180_000);

afterAll(async () => {
  await db.delete(publicRationDrafts).where(inArray(publicRationDrafts.id, Borradores)).catch(() => undefined);
  await purgeTestFarm(GRANJA).catch(() => undefined);
});

describe("0083 — dieta guardada", () => {
  it("crea las tres tablas con sus columnas ancla", async () => {
    expect([...await columnas("feed_diets")].filter((c) => ["insumos", "estado", "stage_catalogo_id"].includes(c)))
      .toHaveLength(3);
    expect([...await columnas("feed_diet_items")].filter((c) => ["diet_id", "ig", "farm_id"].includes(c)))
      .toHaveLength(3);
    expect(await columnas("public_ration_drafts")).toContain("token_hash");
  });

  it("no deja dos dietas activas en la misma etapa, pero sí dos guardadas", async () => {
    const etapa = await sembrarEtapa("Postura", 20, null);
    await insertarDieta(etapa, "activa", 1);
    await insertarDieta(etapa, "guardada", 2);
    await chocaCon(insertarDieta(etapa, "activa", 3), "feed_diets_unica_activa_idx");
  });

  it("dos etapas distintas de la misma finca sí conviven activas", async () => {
    const postura = await sembrarEtapa("Postura alterna", 20, null);
    const levante = await sembrarEtapa("Levante alterno", 6, 18);
    await expect(insertarDieta(postura, "activa", 1)).resolves.toBeTruthy();
    await expect(insertarDieta(levante, "activa", 1, "gallina_levante")).resolves.toBeTruthy();
  });

  it("borrar la etapa deja la dieta viva y huérfana de etapa", async () => {
    const etapa = await sembrarEtapa("Levante", 6, 18);
    const dieta = await insertarDieta(etapa, "activa", 1, "gallina_levante");
    await db.delete(catalogos).where(eq(catalogos.id, etapa));
    const [viva] = await db.select().from(feedDiets).where(eq(feedDiets.id, dieta));
    expect(viva).toBeTruthy();
    expect(viva.stageCatalogoId).toBeNull();
    expect(viva.stageKey).toBe("gallina_levante");
  });

  it("el renglón guarda la instantánea y el ordinal no se repite en el mismo plato", async () => {
    const etapa = await sembrarEtapa("Producción", 25, null);
    const dieta = await insertarDieta(etapa, "guardada", 1);
    await db.insert(feedDietItems).values([
      { farmId: GRANJA, dietId: dieta, ordinal: 0, ig: "00000000-0000-0000-0000-0000000000d1",
        nombre: "Maíz amarillo molido", gramosPorAnimal: "96.50", participacionTalCualPct: "81.80",
        precioKgTalCual: "1200.0000", deLaFinca: false, origenPrecio: "bodega" },
      // Fila del maestro sin ficha de bodega: `ig` es el código `IG-###`, no un uuid, y el plato puede llegar
      // a 40 ingredientes, así que el ancho tiene que dar para la cadena larga.
      { farmId: GRANJA, dietId: dieta, ordinal: 1, ig: `IG-9001-${"l".repeat(30)}`,
        nombre: "Núcleo vitaminado largo para probar el ancho de la clave", gramosPorAnimal: "21.50",
        participacionTalCualPct: "18.20", origenPrecio: "declarado" },
    ]);
    const items = await db.select().from(feedDietItems).where(eq(feedDietItems.dietId, dieta));
    expect(items).toHaveLength(2);
    expect(items[1].feedInventoryId).toBeNull();
    expect(items[1].precioKgTalCual).toBeNull();
    expect(items[0].camposEstimados).toEqual([]);
    await chocaCon(db.insert(feedDietItems).values({
      farmId: GRANJA, dietId: dieta, ordinal: 0, ig: "IG-0002", nombre: "Repetido",
      gramosPorAnimal: "1.00", participacionTalCualPct: "1.00", origenPrecio: "referencia",
    }), "feed_diet_items_ordinal_unique");
  });

  it("el borrador anónimo no tiene columna farm_id", async () => {
    expect(await columnas("public_ration_drafts")).not.toContain("farm_id");
    // Token aleatorio y borrado explícito en el `afterAll`: al no tener `farm_id`, `purgeTestFarm` no lo toca.
    // Lo único que limpia estos renglones en producción es el barrido por `expires_at` del propio POST.
    const hash = crypto.createHash("sha256").update(crypto.randomUUID()).digest("hex");
    const [fila] = await db.insert(publicRationDrafts).values({
      tokenHash: hash, tokenPrefix: hash.slice(0, 12), consulta: "especie=gallina&etapa=gallina_postura",
      resultado: { plato: true }, ipHash: hash, expiresAt: new Date(Date.now() + 86_400_000),
    }).returning({ id: publicRationDrafts.id });
    expect(fila.id).toBeTruthy();
    Borradores.push(fila.id);
    await chocaCon(db.insert(publicRationDrafts).values({
      tokenHash: hash, tokenPrefix: hash.slice(0, 12), consulta: "x", resultado: {}, ipHash: hash,
      expiresAt: new Date(),
    }), "public_ration_drafts_token_hash_key");
  });
});
