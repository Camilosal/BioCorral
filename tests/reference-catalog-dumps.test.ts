// tests/reference-catalog-dumps.test.ts
import { describe, it, expect } from "vitest";
import { sql } from "drizzle-orm";
import { controlDb } from "@/db/control";
import { readDumpStatements, executeDumpStatementsGrouped, REFERENCE_DUMP_FILES } from "@/lib/db/seed-dump";

const REFERENCE_TABLES = [
  "ica_vademecum_items",
  "epidemiological_alerts",
  "normative_catalog_items",
  "divipola_municipalities",
] as const;

async function clearReferenceTables(): Promise<void> {
  for (const t of REFERENCE_TABLES) {
    await controlDb.execute(sql.raw(`DELETE FROM ${t}`));
  }
}

describe("dumps canónicos de referencia", () => {
  it("round-trip: carga los 3 dumps y aserta los conteos canónicos", async () => {
    await clearReferenceTables();
    try {
      const counts: Record<string, number> = {};
      for (const file of Object.values(REFERENCE_DUMP_FILES)) {
        Object.assign(counts, await executeDumpStatementsGrouped(readDumpStatements(file), controlDb));
      }
      expect(counts["ica_vademecum_items"]).toBe(17);
      expect(counts["epidemiological_alerts"]).toBe(6);
      expect(counts["normative_catalog_items"]).toBe(12);
      expect(counts["divipola_municipalities"]).toBe(95);
    } finally {
      await clearReferenceTables();
    }
  });

  it("idempotencia: re-cargar el dump ICA no inserta duplicados", async () => {
    await clearReferenceTables();
    try {
      await executeDumpStatementsGrouped(readDumpStatements(REFERENCE_DUMP_FILES.icaVademecum), controlDb);
      const second = await executeDumpStatementsGrouped(readDumpStatements(REFERENCE_DUMP_FILES.icaVademecum), controlDb);
      expect(second["ica_vademecum_items"]).toBe(0);
      expect(second["epidemiological_alerts"]).toBe(0);
    } finally {
      await clearReferenceTables();
    }
  });
});