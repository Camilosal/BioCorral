// tests/feed-master-repository.test.ts
// Parte 1 (B2): round-trip del dump canónico del maestro de alimentos.
// Parte 2 (B3): snapshot DB del repository (caché 60s, database_empty,
// findStandardFeedByIdAsync, idempotencia de seedFeedMasterIfEmpty).
// Parte 3 (polimento): las columnas de curación de BD (default_*, *_json,
// description, image_url) son fuente para el runtime, con fallback a builders.
import { describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import { FEED_CURRENT_CATEGORIES, FEED_CURRENT_TYPES } from "@/lib/feed-classification";
import {
  normalizeFeedImageUrl,
  normalizeFeedSpeciesList,
  normalizeRegionalNamesList,
  type StandardFeedItem,
} from "@/lib/feeding/standard-feed-catalog";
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

/** Re-seed idempotente de restauración en finally: si falla no debe enmascarar el
 *  error de assertion original de la prueba — se consola el fallo de restauración
 *  y se deja propagar el original. */
async function reSembrarSinEnmascarar(contexto: string): Promise<void> {
  try {
    await seedFeedMasterIfEmpty();
  } catch (err) {
    console.warn(`[feed-master] fallo restaurando el seed (${contexto}); el error original de la prueba prevalece:`, err);
  }
}

/** Cura temporalmente columnas de IG-015 en la mesa de control, lee el snapshot
 *  resultante y RESTAURA el valor del dump en finally (convención parte 1). */
async function conCuracionTemporalIG015(
  curacion: Partial<
    Pick<
      typeof feedMasterItems.$inferInsert,
      | "defaultCategory"
      | "defaultFeedType"
      | "targetSpeciesJson"
      | "regionalNamesJson"
      | "description"
      | "imageUrl"
    >
  >,
  probar: (item: StandardFeedItem) => void,
): Promise<void> {
  await seedFeedMasterIfEmpty();
  invalidateFeedMasterCache();
  const [original] = await controlDb
    .select()
    .from(feedMasterItems)
    .where(eq(feedMasterItems.id, "IG-015"));
  expect(original).toBeTruthy();

  try {
    await controlDb.update(feedMasterItems).set(curacion).where(eq(feedMasterItems.id, "IG-015"));
    invalidateFeedMasterCache();
    const item = (await getFeedMasterSnapshot({ bypassCache: true })).items.find(
      (feed) => feed.id === "IG-015",
    );
    expect(item).toBeTruthy();
    probar(item!);
  } finally {
    await controlDb
      .update(feedMasterItems)
      .set({
        defaultCategory: original.defaultCategory,
        defaultFeedType: original.defaultFeedType,
        targetSpeciesJson: original.targetSpeciesJson,
        regionalNamesJson: original.regionalNamesJson,
        description: original.description,
        imageUrl: original.imageUrl,
      })
      .where(eq(feedMasterItems.id, "IG-015"));
    invalidateFeedMasterCache();
  }
}

describe("maestro de alimentos: dump canónico", () => {
  it("dump del maestro de alimentos: round-trip 132 filas e idempotencia", async () => {
    await controlDb.execute(sql.raw("DELETE FROM feed_master_items"));
    try {
      const counts = await executeDumpStatementsGrouped(
        readDumpStatements(REFERENCE_DUMP_FILES.feedMaster),
        controlDb,
      );
      expect(counts["feed_master_items"]).toBe(132);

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

      // drizzle/0086 purgó las 10 filas NO USAR: el dump ya no debe traer a IG-027, y el bloque
      // sanitario viajero se comprueba con una superviviente RESTRINGIDO (IG-060).
      const purgada = await controlDb
        .select()
        .from(feedMasterItems)
        .where(eq(feedMasterItems.id, "IG-027"));
      expect(purgada[0]).toBeUndefined();

      const restringido = await controlDb
        .select()
        .from(feedMasterItems)
        .where(eq(feedMasterItems.id, "IG-060"));
      expect(restringido[0]?.sanitaryStatus).toBe("RESTRINGIDO");

      const second = await executeDumpStatementsGrouped(
        readDumpStatements(REFERENCE_DUMP_FILES.feedMaster),
        controlDb,
      );
      expect(second["feed_master_items"]).toBe(0);
    } finally {
      // Ruling B: sin DELETE+reload en el finally — re-siembra idempotente
      // (ON CONFLICT DO NOTHING) garantiza la tabla sembrada para la suite.
      await reSembrarSinEnmascarar("round-trip del dump");
    }
  });
});

describe("maestro de alimentos: snapshot del repository", () => {
  it("snapshot desde la BD: 132 items, source database, IG-015 con valores numéricos", async () => {
    await seedFeedMasterIfEmpty(); // idempotente: garantiza el estado sembrado
    invalidateFeedMasterCache();
    const snapshot = await getFeedMasterSnapshot({ bypassCache: true });
    expect(snapshot.source).toBe("database");
    expect(snapshot.items).toHaveLength(132);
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

  it("findStandardFeedByIdAsync: IG-027 purgada (null), normalización de id y null seguro", async () => {
    // drizzle/0086 borró la soya cruda NO USAR: la lectura por id ya no la encuentra, que es lo que
    // espera un catálogo purgado.
    expect(await findStandardFeedByIdAsync("IG-027")).toBeNull();
    const soyaViva = await findStandardFeedByIdAsync("IG-060");
    expect(soyaViva?.sanitaryStatus).toBe("RESTRINGIDO");

    expect((await findStandardFeedByIdAsync(" ig-015 "))?.id).toBe("IG-015");
    expect(await findStandardFeedByIdAsync("IG-999")).toBeNull();
    expect(await findStandardFeedByIdAsync(null)).toBeNull();
    expect(await findStandardFeedByIdAsync(undefined)).toBeNull();
  });

  it("tabla vacía → database_empty explícito; seedFeedMasterIfEmpty restaura 132 y es idempotente", async () => {
    await controlDb.execute(sql.raw("DELETE FROM feed_master_items"));
    invalidateFeedMasterCache();

    try {
      const empty = await getFeedMasterSnapshot({ bypassCache: true });
      expect(empty.source).toBe("database_empty");
      expect(empty.items).toHaveLength(0);
      expect(empty.syncedAt).toBeNull();

      const first = await seedFeedMasterIfEmpty();
      expect(first.seeded).toBe(true);
      expect(first.itemsCount).toBe(132);

      const second = await seedFeedMasterIfEmpty();
      expect(second.seeded).toBe(false);
      expect(second.itemsCount).toBe(0);

      invalidateFeedMasterCache();
      const restored = await getFeedMasterSnapshot({ bypassCache: true });
      expect(restored.source).toBe("database");
      expect(restored.items).toHaveLength(132);
    } finally {
      // Convención de la parte 1: la restauración va SIEMPRE en finally — un
      // fallo a mitad no deja la tabla de control vacía para el resto de la
      // suite. Re-siembra idempotente (ON CONFLICT DO NOTHING) sin enmascarar
      // la assertion original + caché fuera siempre.
      await reSembrarSinEnmascarar("vaciado y resiemembra");
      invalidateFeedMasterCache();
    }
  });
});

describe("maestro de alimentos: curación en BD como fuente con fallback a builders", () => {
  it("curación gana: columnas curadas editadas a mano (especies, nombres, descripción, imagen, categoría/tipo) llegan al snapshot", async () => {
    await seedFeedMasterIfEmpty();
    invalidateFeedMasterCache();
    const [original] = await controlDb
      .select()
      .from(feedMasterItems)
      .where(eq(feedMasterItems.id, "IG-015"));
    expect(original).toBeTruthy();

    try {
      await controlDb
        .update(feedMasterItems)
        .set({
          // Valores deliberadamente distintos de los que derivarían los builders.
          targetSpeciesJson: ["conejo"],
          regionalNamesJson: ["Choclo curado a mano"],
          description: "Descripción curada a mano desde la mesa de control.",
          imageUrl: "/images/alimentos/frutas.svg",
          defaultCategory: "En Fresco",
          defaultFeedType: "Otro",
        })
        .where(eq(feedMasterItems.id, "IG-015"));
      invalidateFeedMasterCache();

      const snapshot = await getFeedMasterSnapshot({ bypassCache: true });
      const item = snapshot.items.find((feed) => feed.id === "IG-015");
      expect(item).toBeTruthy();
      expect(item?.targetSpecies).toEqual(["conejo"]);
      expect(item?.regionalNames).toEqual(["Choclo curado a mano"]);
      expect(item?.description).toBe("Descripción curada a mano desde la mesa de control.");
      expect(item?.imageUrl).toBe("/images/alimentos/frutas.svg");
      expect(item?.defaultCategory).toBe("En Fresco");
      expect(item?.defaultFeedType).toBe("Otro");
    } finally {
      // Restaurar el estado del dump (convención de la parte 1: siempre en finally).
      await controlDb
        .update(feedMasterItems)
        .set({
          targetSpeciesJson: original.targetSpeciesJson,
          regionalNamesJson: original.regionalNamesJson,
          description: original.description,
          imageUrl: original.imageUrl,
          defaultCategory: original.defaultCategory,
          defaultFeedType: original.defaultFeedType,
        })
        .where(eq(feedMasterItems.id, "IG-015"));
      invalidateFeedMasterCache();
    }
  });

  it("fallback a builders: curación ausente (arreglos [], strings ''/NULL) reconstruye el valor del builder", async () => {
    await seedFeedMasterIfEmpty();
    invalidateFeedMasterCache();
    const [original] = await controlDb
      .select()
      .from(feedMasterItems)
      .where(eq(feedMasterItems.id, "IG-015"));
    expect(original).toBeTruthy();

    // El dump escribió las columnas curadas derivadas de los mismos builders: la
    // línea base del snapshot es exactamente el valor que el builder debe reconstruir.
    const baseline = (await getFeedMasterSnapshot({ bypassCache: true })).items.find(
      (feed) => feed.id === "IG-015",
    );
    expect(baseline?.targetSpecies).toEqual([
      "gallina",
      "gallo",
      "pollo",
      "codorniz",
      "pato",
      "conejo",
      "cuy",
    ]);
    expect(baseline?.description).not.toBe("");
    expect(baseline?.imageUrl).toBe("/images/alimentos/cereales-semillas.svg");

    try {
      await controlDb
        .update(feedMasterItems)
        .set({
          targetSpeciesJson: [],
          regionalNamesJson: [],
          description: "",
          imageUrl: null,
          defaultCategory: null,
          defaultFeedType: null,
        })
        .where(eq(feedMasterItems.id, "IG-015"));
      invalidateFeedMasterCache();

      const snapshot = await getFeedMasterSnapshot({ bypassCache: true });
      const item = snapshot.items.find((feed) => feed.id === "IG-015");
      expect(item).toBeTruthy();
      // Sin curación, los builders reconstruyen el valor histórico de la fila.
      expect(item?.targetSpecies).toEqual(baseline?.targetSpecies);
      expect(item?.regionalNames).toEqual(baseline?.regionalNames);
      expect(item?.regionalNames.length).toBeGreaterThan(0);
      expect(item?.description).toBe(baseline?.description);
      expect(item?.imageUrl).toBe("/images/alimentos/cereales-semillas.svg");
      expect(item?.defaultCategory).toBe("Preparados");
      expect(item?.defaultFeedType).toBe("Maiz en Grano");
    } finally {
      await controlDb
        .update(feedMasterItems)
        .set({
          targetSpeciesJson: original.targetSpeciesJson,
          regionalNamesJson: original.regionalNamesJson,
          description: original.description,
          imageUrl: original.imageUrl,
          defaultCategory: original.defaultCategory,
          defaultFeedType: original.defaultFeedType,
        })
        .where(eq(feedMasterItems.id, "IG-015"));
      invalidateFeedMasterCache();
    }
  });

  // Helpers de gating: fijan el COMPORTAMIENTO observable del filtro de curación
  // (fuera de vocabulario / inválida → valor del builder en el snapshot), no la
  // identidad del filtro consigo mismo.
  it("gating de enums: default_category/default_feed_type con texto fuera de vocabulario cede al builder", async () => {
    await conCuracionTemporalIG015(
      { defaultCategory: "Croquetas espaciales", defaultFeedType: "Tipo libre inventado" },
      (item) => {
        // curatedEnumOrNull descarta el texto libre: el snapshot expone lo que
        // inferDefaultCategory/inferDefaultFeedType derivan para IG-015, no el curado.
        expect(item.defaultCategory).toBe("Preparados");
        expect(item.defaultFeedType).toBe("Maiz en Grano");
      },
    );
  });

  it("gating de especies: target_species_json solo con valores inválidos cae al builder", async () => {
    await conCuracionTemporalIG015(
      { targetSpeciesJson: ["perro-azul"] },
      (item) => {
        // normalizeFeedSpeciesList descarta el alias inexistente → lista vacía →
        // gana el builder (todas las especies de granja), nunca el valor inválido.
        expect(item.targetSpecies).toEqual([
          "gallina",
          "gallo",
          "pollo",
          "codorniz",
          "pato",
          "conejo",
          "cuy",
        ]);
        expect(item.targetSpecies).not.toContain("perro-azul");
      },
    );
  });

  it("gating de imagen: imageUrl curada con formato inválido se trata como ausente sin lanzar", async () => {
    await conCuracionTemporalIG015(
      { imageUrl: "javascript:alert('curado-malformado')" },
      (item) => {
        // normalizeFeedImageUrl marca error → buildStandardFeedItem descarta el
        // curado y cae al builder; una URL persistida a mano no rompe el runtime.
        expect(item.imageUrl).toBe("/images/alimentos/cereales-semillas.svg");
      },
    );
  });

  it("paridad del dump: los valores curados persistidos son puntos fijos de los normalizadores", async () => {
    // Invariante: lo que el dump canónico persiste sobrevive idéntico a su
    // normalizador. Un futuro override manual fuera de orden canónico (especies
    // reordenadas, nombres duplicados, enum obsoleto, URL inválida) rompe ESTE
    // test en vez de cambiar silenciosamente el snapshot del runtime.
    await seedFeedMasterIfEmpty();
    invalidateFeedMasterCache();
    const [rows, snapshot] = await Promise.all([
      controlDb
        .select()
        .from(feedMasterItems)
        .where(eq(feedMasterItems.status, "published")),
      getFeedMasterSnapshot({ bypassCache: true }),
    ]);
    expect(snapshot.items).toHaveLength(132);
    const rowsById = new Map(rows.map((row) => [row.id, row]));

    for (const item of snapshot.items) {
      const row = rowsById.get(item.id);
      if (!row) throw new Error(`fila ${item.id} ausente en feed_master_items`);
      if (row.defaultCategory) {
        expect(FEED_CURRENT_CATEGORIES, `default_category ${item.id}`).toContain(row.defaultCategory);
      }
      if (row.defaultFeedType) {
        expect(FEED_CURRENT_TYPES, `default_feed_type ${item.id}`).toContain(row.defaultFeedType);
      }
      if (row.targetSpeciesJson.length > 0) {
        expect(
          normalizeFeedSpeciesList(row.targetSpeciesJson),
          `target_species_json ${item.id} fuera de orden canónico`,
        ).toEqual(row.targetSpeciesJson);
      }
      if (row.regionalNamesJson.length > 0) {
        expect(
          normalizeRegionalNamesList(row.regionalNamesJson),
          `regional_names_json ${item.id} no es punto fijo`,
        ).toEqual(row.regionalNamesJson);
      }
      if (row.description && row.description.trim() !== "") {
        expect(row.description, `description ${item.id} con espacios sobrantes`).toBe(row.description.trim());
      }
      if (row.imageUrl) {
        // Además de la paridad del curado, documenta el cambio 8: para los datos
        // actuales del dump la validación en lectura no cambia el resultado.
        const { value, error } = normalizeFeedImageUrl(row.imageUrl);
        expect(error, `image_url ${item.id} inválida`).toBeUndefined();
        expect(value, `image_url ${item.id} no es punto fijo`).toBe(row.imageUrl);
      }
    }
  });
});
