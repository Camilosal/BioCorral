import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { pool } from "@/db";
import { controlDb } from "@/db/control";
import { DEFAULT_FARM_ID, runWithFarmContext } from "@/db/tenant-context";
import { runPendingMigrations } from "@/db/migrate-prod";
import { seedFinanceMasters } from "../scripts/seed-finance-masters";
import { getFinanceExpenseSnapshot, getFinanceCapexSnapshot } from "@/lib/finance/finance-catalog-snapshot";
import { MASTER_CATALOG_DEFS, buildMasterCatalogDefs } from "@/lib/configuration/list-references";

beforeAll(async () => {
  await runPendingMigrations(pool);
  await seedFinanceMasters(controlDb);
});

afterAll(async () => {
  await pool.end();
});

describe("listas derivadas del maestro", () => {
  it("las dos categorías de catálogo salen de las familias de BD", async () => {
    const entries = await runWithFarmContext(DEFAULT_FARM_ID, async () =>
      buildMasterCatalogDefs({
        expenses: (await getFinanceExpenseSnapshot({ includeInactive: true })).families,
        capex: (await getFinanceCapexSnapshot({ includeInactive: true })).families,
      }),
    );
    const egresos = entries.filter((e) => e.category === "categoria_egreso").map((e) => e.value);
    const capex = entries.filter((e) => e.category === "categoria_capex").map((e) => e.value);
    // Las dos fijas van primero (sortOrder 0 y 1) y luego las familias no alimentarias.
    expect(egresos.slice(0, 2)).toEqual(["Compra de alimento", "Mano de obra"]);
    // Conteos exactos del maestro canónico: 24 familias no alimentarias + 2 fijas, y las
    // 20 familias CAPEX productivas (la 21 es la frontera y no es categoría de catálogo).
    expect(egresos).toHaveLength(26);
    expect(capex).toHaveLength(20);
    expect(egresos).not.toContain("24 Alimentación");
    expect(egresos).not.toContain("22 Activos / inversión");
  });

  it("sin maestro no se siembran esas dos categorías (y el resto sigue)", async () => {
    const entries = buildMasterCatalogDefs({ expenses: [], capex: [] });
    expect(entries.filter((e) => e.category === "categoria_egreso").map((e) => e.value)).toEqual([
      "Compra de alimento",
      "Mano de obra",
    ]);
    expect(entries.some((e) => e.category === "categoria_capex")).toBe(false);
    // Sin familias de BD la composición debe ser exactamente la hoja estática: ni una entrada
    // de más (no se inventan categorías) ni una de menos.
    expect(entries).toEqual(MASTER_CATALOG_DEFS);
  });

  it("MASTER_CATALOG_DEFS ya no arranca el maestro en el import", () => {
    expect(MASTER_CATALOG_DEFS.some((e) => e.category === "categoria_capex")).toBe(false);
    expect(MASTER_CATALOG_DEFS.some((e) => e.category === "categoria_egreso" && e.sortOrder > 1)).toBe(false);
  });
});
