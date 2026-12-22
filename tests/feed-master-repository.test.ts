// tests/feed-master-repository.test.ts
// Parte 1 (B2): round-trip del dump canónico del maestro de alimentos,
// independiente del snapshot del repository (eso llega con B3/B4).
import { describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import { controlDb } from "@/db/control";
import { feedMasterItems } from "@/db/schema";
import {
  executeDumpStatementsGrouped,
  readDumpStatements,
  REFERENCE_DUMP_FILES,
} from "@/lib/db/seed-dump";
import { seedFeedMasterIfEmpty } from "@/lib/feeding/feed-master-repository";

describe("maestro de alimentos: dump canónico", () => {
  it("dump del maestro de alimentos: round-trip 126 filas e idempotencia", async () => {
    await controlDb.execute(sql.raw("DELETE FROM feed_master_items"));
    try {
      const counts = await executeDumpStatementsGrouped(
        readDumpStatements(REFERENCE_DUMP_FILES.feedMaster),
        controlDb,
      );
      expect(counts["feed_master_items"]).toBe(126);

      // Campos estables sin timestamps crudos (Ruling D): numeric devuelve
      // string en node-postgres; jsonb llega parseado.
      const [maize] = await controlDb
        .select()
        .from(feedMasterItems)
        .where(eq(feedMasterItems.id, "IG-015"));
      expect(maize?.dryMatterPct).toBe("86.3");
      expect(maize?.crudeProteinDmPct).toBe("8.8");
      expect(maize?.sanitaryStatus).toBe("CONDICIONAL");
      expect(maize?.defaultCategory).toBe("Preparados");
      expect(maize?.defaultFeedType).toBe("Maiz en Grano");

      const [multi] = await controlDb
        .select()
        .from(feedMasterItems)
        .where(eq(feedMasterItems.id, "IG-126"));
      expect(multi?.targetSpeciesJson).toEqual(["conejo", "cuy"]);
      expect(multi?.regionalNamesJson).toEqual([
        "Cuido conejo y cuy",
        "Conejina multiuso",
        "Pellet curí y conejo",
      ]);

      const [blocked] = await controlDb
        .select()
        .from(feedMasterItems)
        .where(eq(feedMasterItems.id, "IG-027"));
      expect(blocked?.sanitaryStatus).toBe("NO USAR");

      const second = await executeDumpStatementsGrouped(
        readDumpStatements(REFERENCE_DUMP_FILES.feedMaster),
        controlDb,
      );
      expect(second["feed_master_items"]).toBe(0);
    } finally {
      // Ruling B: sin DELETE+reload en el finally — re-siembra idempotente
      // (ON CONFLICT DO NOTHING) garantiza la tabla sembrada para la suite.
      await seedFeedMasterIfEmpty();
    }
  });
});
