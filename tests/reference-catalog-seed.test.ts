// tests/reference-catalog-seed.test.ts
import { describe, it, expect } from "vitest";
import { sql } from "drizzle-orm";
import { controlDb } from "@/db/control";
import { seedIcaVademecumIfEmpty } from "@/lib/ica-vademecum-repository";
import { seedNormativeCatalogIfEmpty } from "@/lib/normative-catalog-repository";
import { seedDivipolaIfEmpty } from "@/lib/divipola-catalog-repository";
import { seedFinanceMasters } from "../scripts/seed-finance-masters";

async function countTable(table: string): Promise<number> {
  const res = await controlDb.execute(sql.raw(`SELECT count(*)::int AS n FROM ${table}`));
  return (res.rows[0] as { n: number }).n;
}

describe("siembra de catálogos de referencia (conteos canónicos)", () => {
  it("ICA/normativa/DIVIPOLA quedan con sus conteos canónicos", async () => {
    await Promise.all([
      seedIcaVademecumIfEmpty(),
      seedNormativeCatalogIfEmpty(),
      seedDivipolaIfEmpty(),
    ]);
    expect(await countTable("ica_vademecum_items")).toBe(17);
    expect(await countTable("epidemiological_alerts")).toBe(6);
    expect(await countTable("normative_catalog_items")).toBe(12);
    expect(await countTable("divipola_municipalities")).toBe(95);
  });

  // El maestro son filas farm_id NULL (mismo filtro que tests/finance-concepts-seed.test.ts):
  // la BD de test también contiene filas tenant de otras corridas.
  async function countMasterTable(table: string): Promise<number> {
    const res = await controlDb.execute(
      sql.raw(`SELECT count(*)::int AS n FROM ${table} WHERE farm_id IS NULL`),
    );
    return (res.rows[0] as { n: number }).n;
  }

  it("maestro financiero queda con sus conteos canónicos", async () => {
    await seedFinanceMasters(controlDb);
    expect(await countMasterTable("finance_concept_families")).toBe(46);
    expect(await countMasterTable("finance_concepts")).toBe(289);
    expect(await countMasterTable("finance_capex_items")).toBe(242);
  });
});