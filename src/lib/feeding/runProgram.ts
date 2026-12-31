import { normalizeFeedQuantityToKg } from "@/lib/feeding/inventory";
import { addDaysIso, isDateOnly, todayColombiaIso } from "@/lib/date-validation";
import { getCurrentFarmId } from "@/db/tenant-context";
import { db } from "@/db";
import { catalogos, hens, roosters, broilerBatches, feedPrograms, feedInventory, feedMovements, appSettings } from "@/db/schema";
import { eq, and, sql, inArray, gt, gte, lte, isNotNull } from "drizzle-orm";
import { getStageSpecies, type FeedingSpecies } from "@/lib/feeding/stage-species";
import { computeConsumptionTotals, deductStockWithoutFloor, nextCatchupStart } from "./program-consumption";
import { FEEDING_SPECIES } from "@/lib/species";

export const dynamic = "force-dynamic";

const FEED_PROGRAM_CHECKPOINT_KEY = "feeding.program_checkpoint_date";

function dateStr(d: Date): string {
  return d.toISOString().split("T")[0];
}

/** Cuenta los animales de cada etapa por especie y alojamiento a una fecha dada. */
export async function countAnimalsByStageAndLocationForDate(
  asOf: Date,
  client: any = db,
): Promise<Record<string, { locationId: string | null; count: number }[]>> {
  const [stages, henRows, roosterRows, batchRows] = await Promise.all([
    client
      .select()
      .from(catalogos)
      .where(and(eq(catalogos.category, "etapa_crecimiento"), eq(catalogos.isActive, true))),
    client
      .select({ birthDate: hens.birthDate, locationId: hens.locationId })
      .from(hens)
      .where(inArray(hens.status, ["activa", "empollando", "recomendada_sacrificio"])),
    client
      .select({ birthDate: roosters.birthDate, locationId: roosters.locationId })
      .from(roosters)
      .where(inArray(roosters.status, ["activo", "enfermo"])),
    client
      .select({ species: broilerBatches.species, birthDate: broilerBatches.startDate, currentQuantity: broilerBatches.currentQuantity, locationId: broilerBatches.locationId })
      .from(broilerBatches)
      .where(and(
        inArray(broilerBatches.status, ["activo", "listo_sacrificio"]),
        gt(broilerBatches.currentQuantity, 0),
      )),
  ]);

  type Population = { birthDate: string; locationId: string | null; count: number };
  const populationsBySpecies = new Map<FeedingSpecies, Population[]>(
    FEEDING_SPECIES.map((species) => [species, [] as Population[]]),
  );
  populationsBySpecies.set("gallina", henRows.map((row: { birthDate: string; locationId: string | null }) => ({ ...row, count: 1 })));
  populationsBySpecies.set("gallo", roosterRows.map((row: { birthDate: string; locationId: string | null }) => ({ ...row, count: 1 })));
  for (const batch of batchRows) {
    populationsBySpecies.get(batch.species)?.push({
      birthDate: batch.birthDate,
      locationId: batch.locationId,
      count: batch.currentQuantity,
    });
  }

  const counts: Record<string, { locationId: string | null; count: number }[]> = {};
  for (const stage of stages) {
    const minWeeks = stage.minWeeks ?? 0;
    const maxWeeks = stage.maxWeeks;
    const minDate = new Date(asOf);
    minDate.setDate(minDate.getDate() - minWeeks * 7);
    const minimumBirthDate = dateStr(minDate);
    let maximumBirthDate: string | null = null;
    if (maxWeeks !== null) {
      const maxDate = new Date(asOf);
      maxDate.setDate(maxDate.getDate() - maxWeeks * 7);
      maximumBirthDate = dateStr(maxDate);
    }
    const byLocation = new Map<string | null, number>();
    for (const animal of populationsBySpecies.get(getStageSpecies(stage)) ?? []) {
      if (animal.birthDate > minimumBirthDate) continue;
      if (maximumBirthDate !== null && animal.birthDate <= maximumBirthDate) continue;
      byLocation.set(animal.locationId, (byLocation.get(animal.locationId) ?? 0) + animal.count);
    }
    counts[stage.id] = Array.from(byLocation, ([locationId, count]) => ({ locationId, count }));
  }
  return counts;
}

/** Conteo agregado de animales por etapa, para predicciones y resúmenes. */
export async function countAnimalsByStageForDate(asOf: Date, client: any = db): Promise<Record<string, number>> {
  const byLocation = await countAnimalsByStageAndLocationForDate(asOf, client);
  return Object.fromEntries(
    Object.entries(byLocation).map(([stageId, groups]) => [
      stageId,
      groups.reduce((total, group) => total + group.count, 0),
    ]),
  );
}

/** Backward-compatible exports used by older callers and tests. */
export const countHensByStageForDate = countAnimalsByStageForDate;
export const countHensByStageAndLocationForDate = countAnimalsByStageAndLocationForDate;

/**
 * Desde qué día cobraría el catch-up si se activara ahora.
 *
 * La promesa que se muestra al productor («a partir del martes le descuenta») tiene que salir del mismo cálculo
 * que la cumple, así que vive acá y `runFeedProgramCatchup` la llama: escrita dos veces, la pantalla puede
 * prometer un día que el motor nunca cobra.
 */
export async function proximoDiaDeConsumo(
  client: Pick<typeof db, "select"> = db,
  asOfStr: string = todayColombiaIso(),
): Promise<string> {
  // Use a durable calendar checkpoint as well as the movement ledger. The
  // latter alone cannot advance on days with no stock, causing later runs to
  // replay those days after a new purchase and consume fresh stock retroactively.
  const [checkpointRow] = await client.select({ value: appSettings.value }).from(appSettings)
    .where(eq(appSettings.key, FEED_PROGRAM_CHECKPOINT_KEY));
  const [lastRow] = await client
    .select({ lastDate: sql<string>`MAX(${feedMovements.date})` })
    .from(feedMovements)
    .where(and(eq(feedMovements.isEntry, false), eq(feedMovements.autoGenerated, true)));
  const checkpointCandidates = [checkpointRow?.value, lastRow?.lastDate]
    .filter((value): value is string => isDateOnly(value));

  // Sin histórico previo: solo materializa desde el día de consulta.
  return nextCatchupStart(checkpointCandidates.sort().at(-1) ?? null, asOfStr);
}

/** Materializa consumos y confirma el checkpoint en la misma transacción. */
export async function runFeedProgramCatchup(asOfStr: string = todayColombiaIso()) {
  if (!isDateOnly(asOfStr) || asOfStr > todayColombiaIso()) {
    throw new Error("Fecha inválida para ejecutar el programa de alimentación");
  }

  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${"feed-program:" + getCurrentFarmId()}, 0))`);

    // Dentro de la transacción para leer SU snapshot: el checkpoint que ve el catch-up es el que acaba de
    // bloquear, no el que estaba antes de la llave.
    const startStr = await proximoDiaDeConsumo(tx, asOfStr);
    if (startStr > asOfStr) return; // nada pendiente

    // 2. Programas agrupados por etapa y stock actual
    const programs = await tx.select().from(feedPrograms);
    // Hold row locks while calculating and applying consumption so manual
    // movements and purchases cannot overwrite a stale stock snapshot.
    const feeds = await tx.select().from(feedInventory).for("update");
    const measuredRows = await tx.select({
      date: feedMovements.date, feedId: feedMovements.feedId, locationId: feedMovements.locationId, species: feedMovements.species,
    }).from(feedMovements).where(and(
      eq(feedMovements.isEntry, false), eq(feedMovements.autoGenerated, false),
      eq(feedMovements.movementType, "consumo_manual"), isNotNull(feedMovements.productionPurpose),
      gte(feedMovements.date, startStr), lte(feedMovements.date, asOfStr),
    ));
    const measuredKeys = new Set(measuredRows.map((row) => JSON.stringify([row.date, row.feedId, row.locationId, row.species])));
    const kilogramsPerUnit = new Map(feeds.map((feed) => [feed.id, normalizeFeedQuantityToKg(1, feed.unit).quantityKg]));
    const programByStage = new Map<string, { feedId: string; gramsPerHen: number }[]>();
    for (const p of programs) {
      if (!programByStage.has(p.stageCatalogoId)) programByStage.set(p.stageCatalogoId, []);
      programByStage.get(p.stageCatalogoId)!.push({ feedId: p.feedId, gramsPerHen: Number(p.dailyAmountPerHen) });
    }
    const stockById = new Map<string, number>();
    for (const f of feeds) stockById.set(f.id, Number(f.currentStock));
    // Costo unitario y especie se congelan en cada consumo para la contabilidad analítica.
    const factorById = new Map(feeds.map((feed) => [feed.id, normalizeFeedQuantityToKg(1, feed.unit).conversionFactor]));
    const skippedItems = new Set<string>();
    const costById = new Map<string, string>(feeds.map((f) => [f.id, f.costPerUnit]));
    const stageRows = await tx.select().from(catalogos).where(eq(catalogos.category, "etapa_crecimiento"));
    const speciesByStage = new Map<string, FeedingSpecies>(stageRows.map((s) => [s.id, getStageSpecies(s)]));

    const movementsToInsert: {
      feedId: string;
      quantity: string;
      isEntry: boolean;
      movementType: string;
      autoGenerated: boolean;
      stageCatalogoId: string;
      henCount: number;
      species: string | null;
      unitCost: string | null;
      locationId: string | null;
      date: string;
      notes: string;
    }[] = [];

    // 3. Materializar cada día pendiente
    let cur = startStr;
    while (cur <= asOfStr) {
      const dayDate = new Date(cur + "T12:00:00Z");
      const animalCounts = await countAnimalsByStageAndLocationForDate(dayDate, tx);

      for (const [stageId, entries] of programByStage) {
        for (const group of animalCounts[stageId] ?? []) {
          if (group.count <= 0) continue;
          for (const e of entries) {
            const species = speciesByStage.get(stageId) ?? null;
            if (measuredKeys.has(JSON.stringify([cur, e.feedId, group.locationId, species]))) continue;
            const factor = kilogramsPerUnit.get(e.feedId);
            const kg = (e.gramsPerHen * group.count) / 1000;
            if (kg <= 0 || !factor) continue;
            movementsToInsert.push({
              feedId: e.feedId,
              quantity: (kg / factor).toFixed(2),
              isEntry: false,
              movementType: "consumo_programa",
              autoGenerated: true,
              stageCatalogoId: stageId,
              henCount: group.count,
              species,
              unitCost: costById.get(e.feedId) ?? null,
              locationId: group.locationId,
              date: cur,
              notes: "Consumo automático por programa",
            });
          }
        }
      }
      cur = addDaysIso(cur, 1);
    }

    // El consumo se materializa COMPLETO aunque no haya stock registrado: las aves
    // comen todos los días y el saldo puede quedar negativo (deuda de alimento).
    // Al ingresar inventario después, el libro de movimientos reconcilia el saldo.
    const consumptionTotals = computeConsumptionTotals(movementsToInsert);

    if (movementsToInsert.length > 0) {
      await tx.insert(feedMovements).values(movementsToInsert as any);
    }

    // 4. Descontar el consumo completo; current_stock puede quedar negativo.
    for (const [feedId, consumed] of Object.entries(consumptionTotals)) {
      await tx
        .update(feedInventory)
        .set({ currentStock: deductStockWithoutFloor(stockById.get(feedId) ?? 0, consumed), updatedAt: new Date() })
        .where(eq(feedInventory.id, feedId));
    }

    // El checkpoint avanza siempre: los días sin stock también quedan materializados
    // (como deuda), y una reposición posterior reconcilia el saldo sola.
    await tx.insert(appSettings).values({ key: FEED_PROGRAM_CHECKPOINT_KEY, value: asOfStr })
      .onConflictDoUpdate({
        target: [appSettings.farmId, appSettings.key],
        set: { value: asOfStr, updatedAt: new Date() },
      });
    return { throughDate: asOfStr, movementsCreated: movementsToInsert.length, skippedItems: [...skippedItems] };
  });
}
