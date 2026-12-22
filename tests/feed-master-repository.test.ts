// tests/feed-master-repository.test.ts
// Parte 1 (B2): round-trip del dump canónico del maestro de alimentos.
// Parte 2 (B3): snapshot DB del repository (caché 60s, database_empty,
// findStandardFeedByIdAsync, idempotencia de seedFeedMasterIfEmpty).
import { describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import { controlDb } from "@/db/control";
import { feedMasterItems } from "@/db/schema";
import {
  executeDumpStatementsGrouped,
  readDumpStatements,
  REFERENCE_DUMP_FILES,
} from "@/lib/db/seed-dump";
import {
  findStandardFeedByIdAsync,
  getFeedMasterSnapshot,
  invalidateFeedMasterCache,
  seedFeedMasterIfEmpty,
} from "@/lib/feeding/feed-master-repository";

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

describe("maestro de alimentos: snapshot del repository", () => {
  it("snapshot desde la BD: 126 items, source database, IG-015 con valores numéricos", async () => {
    await seedFeedMasterIfEmpty(); // idempotente: garantiza el estado sembrado
    invalidateFeedMasterCache();
    const snapshot = await getFeedMasterSnapshot({ bypassCache: true });
    expect(snapshot.source).toBe("database");
    expect(snapshot.items).toHaveLength(126);
    // Ruling: sin timestamps crudos — solo presencia de syncedAt.
    expect(snapshot.syncedAt).not.toBeNull();

    const maize = snapshot.items.find((item) => item.id === "IG-015");
    expect(maize).toMatchObject({
      id: "IG-015",
      name: "Maíz amarillo seco en grano",
      sanitaryStatus: "CONDICIONAL",
      dryMatterPct: 86.3,
      crudeProteinDmPct: 8.8,
      energyKcalKgDm: 3660,
      crudeProteinAsFedPct: 7.59,
      isBlocked: false,
      defaultFeedType: "Maiz en Grano",
      targetSpecies: ["gallina", "gallo", "pollo", "codorniz", "pato", "conejo", "cuy"],
    });
    // numeric de node-postgres llega como string: el mapeo debe convertirlo a number.
    expect(typeof maize?.dryMatterPct).toBe("number");
    expect(typeof maize?.crudeProteinDmPct).toBe("number");

    // Caché 60s: la llamada sin bypass devuelve la misma referencia.
    const cached = await getFeedMasterSnapshot();
    expect(cached).toBe(snapshot);
  });

  it("findStandardFeedByIdAsync: IG-027 NO USAR, normalización de id y null seguro", async () => {
    const soya = await findStandardFeedByIdAsync("IG-027");
    expect(soya?.sanitaryStatus).toBe("NO USAR");
    expect(soya?.isBlocked).toBe(true);

    expect((await findStandardFeedByIdAsync(" ig-015 "))?.id).toBe("IG-015");
    expect(await findStandardFeedByIdAsync("IG-999")).toBeNull();
    expect(await findStandardFeedByIdAsync(null)).toBeNull();
    expect(await findStandardFeedByIdAsync(undefined)).toBeNull();
  });

  it("tabla vacía → database_empty explícito; seedFeedMasterIfEmpty restaura 126 y es idempotente", async () => {
    await controlDb.execute(sql.raw("DELETE FROM feed_master_items"));
    invalidateFeedMasterCache();

    const empty = await getFeedMasterSnapshot({ bypassCache: true });
    expect(empty.source).toBe("database_empty");
    expect(empty.items).toHaveLength(0);
    expect(empty.syncedAt).toBeNull();

    const first = await seedFeedMasterIfEmpty();
    expect(first.seeded).toBe(true);
    expect(first.itemsCount).toBe(126);

    const second = await seedFeedMasterIfEmpty();
    expect(second.seeded).toBe(false);
    expect(second.itemsCount).toBe(0);

    invalidateFeedMasterCache();
    const restored = await getFeedMasterSnapshot({ bypassCache: true });
    expect(restored.source).toBe("database");
    expect(restored.items).toHaveLength(126);
  });
});
