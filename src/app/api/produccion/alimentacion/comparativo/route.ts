import { normalizeFeedQuantityToKg } from "@/lib/feeding/inventory";
import { todayColombiaIso } from "@/lib/date-validation";
import { getFeedingHorizonDays } from "@/lib/settings";
import { loadMeasuredGrowth } from "@/lib/analytics/measured-feed-conversion";
import { db } from "@/db";
import { feedPrograms, feedInventory, feedMovements, broilerBatches, catalogos } from "@/db/schema";
import { eq, and, sql, gte, inArray, lte, or } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { countAnimalsByStageForDate } from "@/lib/feeding/runProgram";
import { withApiHandler } from "@/lib/api-handler";

export const dynamic = "force-dynamic";

/**
 * GET /api/produccion/alimentacion/comparativo
 * Compara consumo planificado (de programas) vs consumo medido (registrado manualmente)
 * por alimento, en un rango de fechas.
 * 
 * Query params:
 * - days: número de días hacia atrás. Si se omite, usa el horizonte de alimentación confirmado.
 */
export const GET = withApiHandler(async (req: NextRequest) => {
  const { searchParams } = new URL(req.url);
  const daysParam = searchParams.get("days");
  const days = daysParam === null ? await getFeedingHorizonDays() : Number(daysParam);
  if (!Number.isSafeInteger(days) || days < 1 || days > 3650) {
    return NextResponse.json({ error: "Ingresa un número válido de días." }, { status: 400 });
  }

  const endDate = todayColombiaIso();
  const today = new Date(`${endDate}T12:00:00Z`);
  const dateAtIndex = (index: number) => new Date(today.getTime() - index * 86400000);
  const dateStr = dateAtIndex(days - 1).toISOString().slice(0, 10);

  // 1. Contar los animales correspondientes a cada programa alimenticio.
  const stageAnimalCounts = await countAnimalsByStageForDate(today);

  // 2. Calcular consumo planificado por alimento (kg/día)
  const programs = await db
    .select({
      feedId: feedPrograms.feedId,
      feedName: feedInventory.name,
      feedUnit: feedInventory.unit,
      costPerUnit: feedInventory.costPerUnit,
      currentStock: feedInventory.currentStock,
      stageCatalogoId: feedPrograms.stageCatalogoId,
      dailyAmountPerHen: feedPrograms.dailyAmountPerHen,
    })
    .from(feedPrograms)
    .leftJoin(feedInventory, eq(feedPrograms.feedId, feedInventory.id));

  const plannedByFeed: Record<string, { feedName: string; feedUnit: string; dailyKg: number; costPerUnit: number; currentStock: string | null; unit: string | null }> = {};
  for (const p of programs) {
    if (!p.feedId) continue;
    const animalCount = stageAnimalCounts[p.stageCatalogoId] || 0;
    const dailyGrams = Number(p.dailyAmountPerHen) * animalCount;
    const dailyKg = dailyGrams / 1000;

    if (!plannedByFeed[p.feedId]) {
      plannedByFeed[p.feedId] = {
        feedName: p.feedName || "",
        feedUnit: p.feedUnit || "kg",
        dailyKg: 0,
        costPerUnit: Number(p.costPerUnit),
        currentStock: p.currentStock,
        unit: p.feedUnit,
      };
    }
    plannedByFeed[p.feedId].dailyKg += dailyKg;
  }

  const movements = await db.select({
    feedId: feedMovements.feedId, name: feedInventory.name, unit: feedInventory.unit,
    date: feedMovements.date, isEntry: feedMovements.isEntry,
    stock: feedInventory.currentStock, cost: feedInventory.costPerUnit,
    quantity: sql<string>`coalesce(sum(${feedMovements.quantity}), 0)`,
  }).from(feedMovements).innerJoin(feedInventory, eq(feedMovements.feedId, feedInventory.id))
    .where(and(gte(feedMovements.date, dateStr), lte(feedMovements.date, endDate),
      or(eq(feedMovements.isEntry, true), eq(feedMovements.movementType, "consumo_manual"))))
    .groupBy(feedMovements.feedId, feedMovements.date, feedMovements.isEntry, feedInventory.id);

  const sumMass = (quantities: (number | null)[]) =>
    quantities.length && quantities.every((quantity) => quantity !== null)
      ? Number(quantities.reduce<number>((sum, quantity) => sum + (quantity ?? 0), 0).toFixed(2)) : null;
  const movementsByFeed = new Map<string, typeof movements>();
  const dailyMeasurements = new Map<string, Record<string, number | null>>();
  for (const movement of movements) {
    const feedRows = movementsByFeed.get(movement.feedId) ?? [];
    feedRows.push(movement);
    movementsByFeed.set(movement.feedId, feedRows);
    if (movement.isEntry) continue;
    const daily = dailyMeasurements.get(movement.date) ?? {};
    daily[movement.feedId] = normalizeFeedQuantityToKg(movement.quantity, movement.unit).quantityKg;
    dailyMeasurements.set(movement.date, daily);
  }

  const feedIds = new Set([...Object.keys(plannedByFeed), ...movementsByFeed.keys()]);
  const comparativo = [...feedIds].map((feedId) => {
    const plan = plannedByFeed[feedId];
    const recorded = movementsByFeed.get(feedId) ?? [];
    const quantity = (entry: boolean) => sumMass(recorded.filter((row) => row.isEntry === entry)
      .map((row) => normalizeFeedQuantityToKg(row.quantity, row.unit).quantityKg));
    const actualTotal = quantity(false);
    const plannedDaily = plan?.dailyKg ?? 0;
    const plannedTotal = plannedDaily * days;
    const variance = actualTotal === null ? null : actualTotal - plannedTotal;
    const unit = plan?.unit ?? recorded[0]?.unit;
    const stock = plan?.currentStock ?? recorded[0]?.stock;
    const cost = plan?.costPerUnit ?? Number(recorded[0]?.cost);
    const factor = normalizeFeedQuantityToKg(1, unit).quantityKg;

    return {
      feedId,
      feedName: plan?.feedName || recorded[0]?.name || "",
      plannedDaily: Number(plannedDaily.toFixed(2)),
      plannedTotal: Number(plannedTotal.toFixed(2)),
      actualTotal,
      entryTotal: quantity(true),
      variance: variance === null ? null : Number(variance.toFixed(2)),
      variancePercent: variance !== null && plannedTotal > 0 ? Math.round(variance * 100 / plannedTotal) : null,
      currentStock: stock === undefined ? null : normalizeFeedQuantityToKg(stock, unit).quantityKg,
      costPerUnit: factor && Number.isFinite(cost) ? cost / factor : null,
    };
  });

  const dailyPlan = Object.fromEntries(Object.entries(plannedByFeed)
    .map(([feedId, data]) => [feedId, Number(data.dailyKg.toFixed(2))]));
  const dailyData = Array.from({ length: days }, (_, index) => {
    const date = dateAtIndex(index);
    return {
      fecha: date.toLocaleDateString("es-CO", { day: "2-digit", month: "short", timeZone: "America/Bogota" }),
      planned: dailyPlan,
      actual: dailyMeasurements.get(date.toISOString().slice(0, 10)) ?? {},
    };
  });

  // 8. Comparativo zootécnico por especie/dieta (FCR y costo por kg ganado) + alertas nutricionales
  const [activeBatches, feedsList, stageCats] = await Promise.all([
    db.select().from(broilerBatches).where(and(eq(broilerBatches.purpose, "engorde_carne"),
      inArray(broilerBatches.status, ["activo", "listo_sacrificio"]))),
    db.select({ name: feedInventory.name, feedType: feedInventory.feedType, category: feedInventory.category }).from(feedInventory),
    db.select().from(catalogos).where(and(eq(catalogos.category, "etapa_crecimiento"), eq(catalogos.isActive, true))),
  ]);
  const measured = await loadMeasuredGrowth(activeBatches, endDate);
  const stageSpeciesById = new Map(stageCats.map((stage) => [stage.id, (stage.tipo || "gallina").toLowerCase()]));
  const programSpecies = programs.flatMap((program) => stageSpeciesById.get(program.stageCatalogoId) ?? []);

  const speciesBatches = new Map<string, typeof activeBatches>();
  for (const batch of activeBatches) {
    const group = speciesBatches.get(batch.species) ?? [];
    group.push(batch);
    speciesBatches.set(batch.species, group);
  }

  const dietPerformance = Array.from(new Set([...speciesBatches.keys(), ...programSpecies])).map((sp) => {
    const batches = speciesBatches.get(sp) ?? [];
    const records = batches.flatMap((batch) => measured.get(batch.id) ?? []);
    const totalGainKg = records.reduce((sum, record) => sum + record.gainKg, 0);
    const feedKg = records.reduce((sum, record) => sum + record.feedKg, 0);
    const cost = records.length && records.every((record) => record.feedCost !== null)
      ? records.reduce((sum, record) => sum + (record.feedCost ?? 0), 0) : null;
    return {
      species: sp,
      activeAnimals: batches.reduce((sum, batch) => sum + batch.currentQuantity, 0),
      measuredBatches: records.length,
      dailyFeedPerAnimalKg: null,
      feedCostPerKg: feedKg > 0 && cost !== null ? Math.round(cost / feedKg) : null,
      totalWeightGainKg: Number(totalGainKg.toFixed(2)),
      measuredFeedKg: records.length > 0 ? Number(feedKg.toFixed(2)) : null,
      fcr: totalGainKg > 0 ? Number((feedKg / totalGainKg).toFixed(2)) : null,
      costPerKgGain: totalGainKg > 0 && cost !== null ? Math.round(cost / totalGainKg) : null,
    };
  });

  const hasForage = feedsList.some((f) => /forraje|pasto|alfalfa|raygrass|morera|ramio/i.test(`${f.name} ${f.feedType} ${f.category}`));
  const hasCuy = speciesBatches.has("cuy") || programSpecies.includes("cuy");
  const hasConejo = speciesBatches.has("conejo") || programSpecies.includes("conejo");

  return NextResponse.json({
    days,
    comparativo: comparativo.reverse(),
    dailyData: dailyData.reverse(),
    dietPerformance,
    nutritionAlerts: {
      forageWiltingRecommended: hasForage || hasCuy || hasConejo,
      vitaminCForCuyRecommended: hasCuy,
    },
  });
});
