import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { db, pool } from "@/db";
import { controlDb } from "@/db/control";
import {
  catalogos,
  financeCapexItems,
  financeConceptFamilies,
  financeConcepts,
} from "@/db/schema";
import { runPendingMigrations } from "@/db/migrate-prod";
import { runCoreSeed } from "@/db/seed-config";
import { DEFAULT_FARM_ID, runWithFarmContext } from "@/db/tenant-context";
import { loadExpenseCatalog } from "@/lib/finance/concepts-db";
import { resolveExpenseClassificationFrom } from "@/lib/finance/standard-expense-catalog";
import { invalidateFinanceCatalogCache } from "@/lib/finance/finance-catalog-snapshot";
import { seedFinanceMasters } from "../scripts/seed-finance-masters";

/**
 * El maestro financiero es prerequisito de la Capa Core, no un paso manual previo
 * (fix I-4 del bloque 1 del Plan D). Antes `db:seed` / `db:bootstrap` dependían de que
 * alguien hubiera corrido el seed de Superadmin: sobre una BD recién creada el snapshot
 * salía vacío, `categoria_egreso`/`categoria_capex` nacían sin opciones y los egresos del
 * seed de demostración se guardaban sin clasificar.
 *
 * Todo corre contra la BD de tests: se borra el maestro global, se vuelve a sembrar con la
 * propia cadena de seed y se restaura al estado canónico al terminar.
 */

const CUENTAS_MAESTRO = { egresos: 289, capex: 242, familias: 46 };
const FILAS_MAESTRO = CUENTAS_MAESTRO.egresos + CUENTAS_MAESTRO.capex + CUENTAS_MAESTRO.familias;

const CATEGORIAS_FINANCIERAS = ["categoria_egreso", "categoria_capex"] as const;

async function contarMaestroGlobal() {
  const [egresos, capex, familias] = await Promise.all([
    controlDb
      .select({ n: sql<number>`count(*)::int` })
      .from(financeConcepts)
      .where(isNull(financeConcepts.farmId)),
    controlDb
      .select({ n: sql<number>`count(*)::int` })
      .from(financeCapexItems)
      .where(isNull(financeCapexItems.farmId)),
    controlDb
      .select({ n: sql<number>`count(*)::int` })
      .from(financeConceptFamilies)
      .where(isNull(financeConceptFamilies.farmId)),
  ]);
  return {
    egresos: Number(egresos[0]?.n ?? 0),
    capex: Number(capex[0]?.n ?? 0),
    familias: Number(familias[0]?.n ?? 0),
  };
}

async function borrarMaestroGlobal() {
  await controlDb.execute(sql`DELETE FROM finance_concepts WHERE farm_id IS NULL`);
  await controlDb.execute(sql`DELETE FROM finance_capex_items WHERE farm_id IS NULL`);
  await controlDb.execute(sql`DELETE FROM finance_concept_families WHERE farm_id IS NULL`);
  invalidateFinanceCatalogCache();
}

async function categoriasFinancieras(): Promise<{ egreso: string[]; capex: string[] }> {
  return runWithFarmContext(DEFAULT_FARM_ID, async () => {
    const filas = await db
      .select({ category: catalogos.category, value: catalogos.value })
      .from(catalogos)
      .where(
        and(
          eq(catalogos.farmId, DEFAULT_FARM_ID),
          inArray(catalogos.category, [...CATEGORIAS_FINANCIERAS]),
        ),
      );
    return {
      egreso: filas.filter((f) => f.category === "categoria_egreso").map((f) => f.value),
      capex: filas.filter((f) => f.category === "categoria_capex").map((f) => f.value),
    };
  });
}

beforeAll(async () => {
  await runPendingMigrations(pool);
});

afterAll(async () => {
  // Estado canónico para los archivos que corren después en esta misma BD.
  await seedFinanceMasters(controlDb);
  invalidateFinanceCatalogCache();
  await pool.end();
});

describe("core seed auto-suficiente con el maestro financiero", () => {
  it("sin maestro global lo siembra y llena las dos categorías de catálogo", async () => {
    await borrarMaestroGlobal();
    // Se retiran también las dos categorías para que la aserción mida el efecto del seed, no
    // la basura de corridas anteriores.
    await runWithFarmContext(DEFAULT_FARM_ID, () =>
      db
        .delete(catalogos)
        .where(
          and(
            eq(catalogos.farmId, DEFAULT_FARM_ID),
            inArray(catalogos.category, [...CATEGORIAS_FINANCIERAS]),
          ),
        ),
    );

    const res = await runCoreSeed({ includeStarterFeeding: false });
    expect(res.financeMasterRowsSeeded).toBe(FILAS_MAESTRO);
    await expect(contarMaestroGlobal()).resolves.toEqual(CUENTAS_MAESTRO);

    // 24 familias no alimentarias + las 2 fijas; y las 20 familias CAPEX productivas
    // (la 21 es la de frontera y no es categoría de catálogo).
    const categorias = await categoriasFinancieras();
    expect(categorias.egreso).toHaveLength(26);
    expect(categorias.capex).toHaveLength(20);
    expect(categorias.capex).not.toContain("22 Activos / inversión");
    expect(res.masterCatalogsAdded).toBeGreaterThanOrEqual(44);

    // Clasificación de los egresos del seed de demostración (src/db/seed.ts:494-516 usa esta
    // misma fuente y estos tres códigos): con el maestro sembrado resuelven concepto y familia.
    const fuente = await runWithFarmContext(DEFAULT_FARM_ID, () =>
      loadExpenseCatalog(DEFAULT_FARM_ID, { includeInactive: true }),
    );
    expect(fuente.items).toHaveLength(CUENTAS_MAESTRO.egresos);
    const demo = ["CST-001", "CST-079", "CST-080"].map((code) => {
      const r = resolveExpenseClassificationFrom({ type: "egreso", expenseCatalogId: code }, fuente);
      return {
        code,
        estandar: r.isStandardMatched,
        concepto: r.expenseConcept,
        familia: r.expenseFamily,
      };
    });
    expect(demo).toEqual([
      { code: "CST-001", estandar: true, concepto: "Vacunas adquiridas", familia: "01 Sanidad preventiva" },
      { code: "CST-079", estandar: true, concepto: "Reparación de mallas y cercas", familia: "07 Equipos e infraestructura" },
      { code: "CST-080", estandar: true, concepto: "Mantenimiento preventivo de galpón", familia: "07 Equipos e infraestructura" },
    ]);
  });

  it("no resucita conceptos que la curaduría borró", async () => {
    // El guard es el mismo del route 409 de Superadmin: sembrar sobre un maestro curado
    // reinsertaría filas que alguien retiró a propósito.
    await controlDb.execute(sql`DELETE FROM finance_concepts WHERE farm_id IS NULL AND code = 'CST-002'`);
    invalidateFinanceCatalogCache();
    try {
      const res = await runCoreSeed({ includeStarterFeeding: false });
      expect(res.financeMasterRowsSeeded).toBe(0);
      const restante = await controlDb
        .select({ code: financeConcepts.code })
        .from(financeConcepts)
        .where(and(isNull(financeConcepts.farmId), eq(financeConcepts.code, "CST-002")));
      expect(restante).toEqual([]);
    } finally {
      await seedFinanceMasters(controlDb);
      invalidateFinanceCatalogCache();
    }
    await expect(contarMaestroGlobal()).resolves.toEqual(CUENTAS_MAESTRO);
  });

  it("los CLI de BD resuelven las dependencias del grafo de seed", () => {
    // Regresión encontrada al hacer el seed auto-suficiente: `src/db/seed-config.ts` importa el
    // snapshot, que importa `server-only`, y `tsx` a secas no lo resuelve (el alias lo ponen el
    // build de Next y vitest.config.ts). Los tres comandos deben pasar por tsconfig.cli.json.
    const leer = (rel: string) => readFileSync(path.resolve(process.cwd(), rel), "utf8");
    const pkg = JSON.parse(leer("package.json")) as { scripts: Record<string, string> };
    // tsconfig.cli.json es JSONC (lleva la justificación del alias en comentarios).
    const jsonc = (texto: string) => JSON.parse(texto.replace(/^\s*\/\/.*$/gm, "")) as {
      compilerOptions: { paths: Record<string, string[]> };
    };
    const cli = jsonc(leer("tsconfig.cli.json"));

    for (const script of ["db:bootstrap", "db:seed", "db:seed-config"]) {
      expect(pkg.scripts[script]).toContain("--tsconfig tsconfig.cli.json");
    }

    // El alias debe existir y viajar en la imagen: la etapa runner copia una lista
    // explícita de rutas (no `COPY . .`) y .dockerignore excluye tests/, así que un
    // stub bajo tests/ deja db:bootstrap fuera de servicio dentro del contenedor.
    const stub = cli.compilerOptions.paths["server-only"][0].replace(/^\.\//, "");
    const raiz = stub.split("/")[0];
    expect(existsSync(path.resolve(process.cwd(), stub))).toBe(true);
    expect(raiz).not.toBe("tests");
    const dockerignore = leer(".dockerignore")
      .split("\n")
      .map((linea) => linea.trim())
      .filter((linea) => linea && !linea.startsWith("#"));
    expect(dockerignore).not.toContain(raiz);
    const dockerfile = leer("Dockerfile");
    expect(dockerfile).toContain("COPY --from=builder /app/tsconfig.cli.json ./tsconfig.cli.json");
    expect(dockerfile).toContain(`COPY --from=builder /app/${raiz} ./${raiz}`);
  });
});
