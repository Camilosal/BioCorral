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
    try {
      // drizzle envuelve el rechazo del pool en DrizzleQueryError (`cause` = boom): el
      // contrato es que el fallo propaga sin cachearse, no el envoltorio del driver.
      const fallo = await getFinanceCapexSnapshot({ bypassCache: true }).then(
        () => { throw new Error("el fallo de BD no propagó"); },
        (err: Error & { cause?: Error }) => err,
      );
      expect(fallo.cause?.message ?? fallo.message).toContain("boom");
    } finally {
      // Si la aserción falla, el spy se retira igual: sin esto el resto del archivo (y el
      // pool compartido) quedaría con una consulta envenenada.
      spy.mockRestore();
    }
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

  it("bypassCache comparte la lectura en vuelo y no sirve la foto cacheada", async () => {
    // §3.6: `bypassCache` salta los datos, pero dos lecturas simultáneas no deben abrir dos
    // consultas. El matiz que este caso fija es que SOLO reutiliza lo ya en vuelo: con una
    // foto vigente en caché y una lectura en curso, el bypass devuelve la lectura en curso.
    invalidateFinanceCatalogCache();
    const fotoCacheada = await getFinanceExpenseSnapshot({ farmId: DEFAULT_FARM_ID });

    const original = pool.query.bind(pool) as (...args: unknown[]) => Promise<unknown>;
    let consultas = 0;
    let soltar: () => void = () => {};
    const bloqueo = new Promise<void>((resolve) => {
      soltar = resolve;
    });
    const spy = vi.spyOn(pool, "query").mockImplementation(((...args: unknown[]) => {
      consultas += 1;
      return bloqueo.then(() => original(...args));
    }) as unknown as typeof pool.query);

    try {
      const enVuelo = getFinanceExpenseSnapshot({ farmId: DEFAULT_FARM_ID, bypassCache: true });
      // Cesión de microtasks para que drizzle despache la primera consulta antes de medir.
      await Promise.resolve();
      await Promise.resolve();
      const consultasEnVuelo = consultas;
      const segundoBypass = getFinanceExpenseSnapshot({ farmId: DEFAULT_FARM_ID, bypassCache: true });
      const tercero = getFinanceExpenseSnapshot({ farmId: DEFAULT_FARM_ID, bypassCache: true });

      expect(consultasEnVuelo).toBeGreaterThan(0);
      // El dedupe en vuelo es lo que se prueba: ni el segundo ni el tercer bypass abren consulta.
      expect(consultas).toBe(consultasEnVuelo);
      // Identidad de promesa entre los que encuentran la lectura ya en vuelo. Quien la abrió
      // recibe la cadena `.then` que escribe la caché, no el objeto crudo del mapa, así que su
      // identidad se compara por valor resuelto (las tres dan el mismo snapshot).
      expect(tercero).toBe(segundoBypass);
      soltar();
      const [primera, segunda] = await Promise.all([enVuelo, segundoBypass]);
      expect(segunda).toBe(primera);
      // Si el bypass hubiera caído en la rama de caché fresco, `primera` sería `fotoCacheada`.
      expect(primera).not.toBe(fotoCacheada);
      expect(primera.items.length).toBeGreaterThanOrEqual(289);
    } finally {
      soltar();
      spy.mockRestore();
    }
  });

  it("invalidar una granja conserva la foto cacheada de la otra", async () => {
    // §3.6: la clave `farmId:activo` es por granja. Sin este aislamiento, curar el LOC de A
    // descartaría también la foto de B y cada request de B pagaría una lectura completa.
    const fotoA = await getFinanceExpenseSnapshot({ farmId: DEFAULT_FARM_ID });
    const fotoB = await runWithFarmContext(OTHER_FARM, () => getFinanceExpenseSnapshot({ farmId: OTHER_FARM }));

    invalidateFinanceCatalogCache(DEFAULT_FARM_ID);

    expect(await getFinanceExpenseSnapshot({ farmId: OTHER_FARM })).toBe(fotoB);
    // Contraprueba: la granja invalidada sí se relée (objeto nuevo, misma data).
    const releidaA = await getFinanceExpenseSnapshot({ farmId: DEFAULT_FARM_ID });
    expect(releidaA).not.toBe(fotoA);
    expect(releidaA.items.map((i) => i.id)).toEqual(fotoA.items.map((i) => i.id));
  });
});
