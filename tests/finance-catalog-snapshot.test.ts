import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { and, eq, isNull, sql } from "drizzle-orm";
import { db, pool } from "@/db";
import { controlDb } from "@/db/control";
import { farms, financeCapexItems, financeConcepts } from "@/db/schema";
import { DEFAULT_FARM_ID, runWithFarmContext } from "@/db/tenant-context";
import { runPendingMigrations } from "@/db/migrate-prod";
import { seedFinanceMasters } from "../scripts/seed-finance-masters";
import {
  createLocalConcept,
  deleteLocalConcept,
  nextLocalConceptCode,
  updateLocalConcept,
} from "@/lib/finance/concepts-db";
import {
  getFinanceCapexSnapshot,
  getFinanceExpenseSnapshot,
  invalidateFinanceCatalogCache,
} from "@/lib/finance/finance-catalog-snapshot";

// Segunda granja del fixture (mismo id que usan tests/reference-curator-rbac.test.ts:28
// y los tests de RLS): sirve para probar que la clave de caché aísla LOC.
const OTHER_FARM = "00000000-0000-0000-0000-000000000099";
const LOC_NAME = "Concepto 1-toque 0059";

beforeAll(async () => {
  await runPendingMigrations(pool);
  await seedFinanceMasters(controlDb);
  // La "segunda granja del fixture" no existe como fila: guard_farm_lifecycle_write
  // (drizzle/0036) rechaza con FARM_LIFECYCLE_FARM_MISSING cualquier escritura con
  // farm_id de una granja ausente. Se siembra aquí y se retira en afterAll.
  await db.insert(farms).values({
    id: OTHER_FARM,
    name: "Granja Fixture B",
    slug: "fixture-b-0059",
    lifecycleState: "active",
    deploymentMode: "saas",
  }).onConflictDoNothing();
  invalidateFinanceCatalogCache();
});

afterAll(async () => {
  // Orden importa: el guard de ciclo de vida mira la fila farms en cada DELETE de tablas
  // con farm_id, y en cascada el padre ya no estaría (mismo orden que
  // tests/server-libs-concepts-db.test.ts).
  await db.delete(financeConcepts).where(eq(financeConcepts.farmId, OTHER_FARM));
  await db.delete(financeCapexItems).where(eq(financeCapexItems.farmId, OTHER_FARM));
  await db.delete(farms).where(eq(farms.id, OTHER_FARM));
  await pool.end();
});

describe("snapshot del maestro financiero", () => {
  it("sirve el maestro desde BD y deriva las 9 familias de 1 toque", async () => {
    const snap = await getFinanceExpenseSnapshot({ includeInactive: true });
    expect(snap.source).toBe("database");
    expect(snap.items.length).toBeGreaterThanOrEqual(289);
    expect(snap.families.length).toBeGreaterThanOrEqual(25);
    expect(snap.families.filter((f) => f.isQuickCapture).map((f) => f.name)).toEqual(
      snap.quickCaptureFamilyNames,
    );
    expect(snap.quickCaptureFamilyNames).toHaveLength(9);
    // El índice viene construido una sola vez: identidad de objeto entre lecturas cacheadas.
    expect((await getFinanceExpenseSnapshot({ includeInactive: true })).index).toBe(snap.index);
  });

  it("capex expone items, familias, subfamilias e índice", async () => {
    const snap = await getFinanceCapexSnapshot({ includeInactive: true });
    expect(snap.source).toBe("database");
    expect(snap.items.length).toBeGreaterThanOrEqual(242);
    expect(snap.families.length).toBeGreaterThanOrEqual(21);
    expect(snap.subfamilies.length).toBeGreaterThan(0);
    expect(snap.index.findItem("CAP-001")).not.toBeNull();
  });

  it("cachea: una escritura LOC no aparece hasta invalidar", async () => {
    const antes = await getFinanceExpenseSnapshot();
    // Escritura directa a BD, SIN pasar por createLocalConcept: los mutadores LOC invalidan
    // el snapshot al terminar (mismo patrón que updateSettings → invalidateSettingsCache,
    // src/lib/settings.ts:1787) y este caso fija la semántica de TTL del caché — espejo de
    // tests/reference-settings-repository.test.ts ("cachea dentro de la TTL y relee tras
    // invalidar"), que también escribe en crudo.
    const code = await nextLocalConceptCode(DEFAULT_FARM_ID, "egresos");
    await db.insert(financeConcepts).values({
      farmId: DEFAULT_FARM_ID,
      code,
      name: LOC_NAME,
      family: "16 Administración y TIC",
      treatment: "VARIABLE",
      driver: "EVENTO",
      csvState: "",
    });
    const despuesDeEscribir = await getFinanceExpenseSnapshot();
    // La TTL explicite que la app sirve el catálogo cacheado, no una lectura por request.
    expect(despuesDeEscribir.items.some((i) => i.id === code)).toBe(false);
    invalidateFinanceCatalogCache(DEFAULT_FARM_ID);
    const trasInvalidar = await getFinanceExpenseSnapshot();
    expect(trasInvalidar.items.some((i) => i.id === code)).toBe(true);
    expect(trasInvalidar.items).not.toBe(antes.items);
    await deleteLocalConcept(DEFAULT_FARM_ID, "egresos", code);
  });

  it("los mutadores LOC invalidan el snapshot al instante (create, update y delete)", async () => {
    // Step 5: sin esta invalidación, la TTL dejaría hasta 60 s de ventana en la que la app
    // ofrece un catálogo que la BD ya no tiene. Cada fase repuebla la caché antes de mutar
    // para que la aserción sea discriminante solo si el mutador invalidó.
    await getFinanceExpenseSnapshot();
    const code = await createLocalConcept(DEFAULT_FARM_ID, "egresos", {
      name: LOC_NAME,
      family: "16 Administración y TIC",
      treatment: "VARIABLE",
      driver: "EVENTO",
    });
    expect((await getFinanceExpenseSnapshot()).items.some((i) => i.id === code)).toBe(true);
    await updateLocalConcept(DEFAULT_FARM_ID, "egresos", code, { isActive: false });
    expect((await getFinanceExpenseSnapshot()).items.some((i) => i.id === code)).toBe(false);
    await getFinanceExpenseSnapshot({ includeInactive: true });
    await deleteLocalConcept(DEFAULT_FARM_ID, "egresos", code);
    expect((await getFinanceExpenseSnapshot({ includeInactive: true })).items.some((i) => i.id === code)).toBe(false);
  });

  it("dos lecturas concurrentes comparten una sola carga", async () => {
    invalidateFinanceCatalogCache();
    const [a, b] = await Promise.all([getFinanceExpenseSnapshot(), getFinanceExpenseSnapshot()]);
    // Sin dedupe en vuelo serían dos objetos distintos (cada build crea un literal nuevo).
    expect(a).toBe(b);
  });

  it("la clave es por granja: el LOC de B no aparece en A", async () => {
    // Sin este aislamiento, una caché global mezclaría conceptos de dos granjas.
    const code = await createLocalConcept(OTHER_FARM, "egresos", {
      name: LOC_NAME,
      family: "16 Administración y TIC",
      treatment: "VARIABLE",
      driver: "EVENTO",
    });
    invalidateFinanceCatalogCache();
    const [enA, enB] = await Promise.all([
      runWithFarmContext(DEFAULT_FARM_ID, () => getFinanceExpenseSnapshot({ farmId: DEFAULT_FARM_ID })),
      runWithFarmContext(OTHER_FARM, () => getFinanceExpenseSnapshot({ farmId: OTHER_FARM })),
    ]);
    expect(enA.farmId).toBe(DEFAULT_FARM_ID);
    expect(enB.farmId).toBe(OTHER_FARM);
    expect(enA.items.some((i) => i.id === code)).toBe(false);
    expect(enB.items.some((i) => i.id === code)).toBe(true);
    expect(enA.farmId).not.toBe(enB.farmId);
    await deleteLocalConcept(OTHER_FARM, "egresos", code);
  });

  it("maestro vacío es database_empty, no un catálogo inventado", async () => {
    await controlDb.execute(sql`DELETE FROM finance_concepts WHERE farm_id IS NULL`);
    invalidateFinanceCatalogCache();
    const snap = await getFinanceExpenseSnapshot();
    expect(snap).toMatchObject({ source: "database_empty" });
    expect(snap.items).toEqual([]);
    expect(snap.quickCaptureFamilyNames).toEqual([]);
    await seedFinanceMasters(controlDb);
    invalidateFinanceCatalogCache();
    expect((await getFinanceExpenseSnapshot()).items.length).toBeGreaterThanOrEqual(289);
  });

  it("un fallo de BD propaga y no deja snapshot cacheado", async () => {
    // `db` envuelve este mismo pool (src/db/index.ts:88-101) y drizzle ejecuta cada
    // consulta como pool.query(...), así que fallar aquí falla la lectura del snapshot.
    invalidateFinanceCatalogCache();
    const spy = vi.spyOn(pool, "query").mockRejectedValueOnce(new Error("boom"));
    // drizzle envuelve el rechazo del pool en DrizzleQueryError (`cause` = boom): el
    // contrato es que el fallo propaga sin cachearse, no el envoltorio del driver.
    const fallo = await getFinanceCapexSnapshot({ bypassCache: true }).then(
      () => { throw new Error("el fallo de BD no propagó"); },
      (err: Error & { cause?: Error }) => err,
    );
    expect(fallo.cause?.message ?? fallo.message).toContain("boom");
    spy.mockRestore();
    const despues = await getFinanceCapexSnapshot({ bypassCache: true });
    expect(despues.source).toBe("database");
  });

  it("includeInactive separa claves de caché", async () => {
    const activos = await getFinanceExpenseSnapshot();
    const historia = await getFinanceExpenseSnapshot({ includeInactive: true });
    expect(historia.items.length).toBeGreaterThanOrEqual(activos.items.length);
    expect(historia).not.toBe(activos);
    const desactivados = await db
      .select({ id: financeConcepts.id })
      .from(financeConcepts)
      .where(and(isNull(financeConcepts.farmId), eq(financeConcepts.isActive, false)));
    // Con maestro curado activo, la diferencia de universo debe ser exactamente la de
    // las filas inactivas: si la clave estuviera mal indexada, las dos fotos coincidirían.
    expect(historia.items.length - activos.items.length).toBe(desactivados.length);
  });
});
