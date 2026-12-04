import { normalizeFeedQuantityToKg } from "@/lib/feeding/inventory";
import {
  buildEggPeriodContract,
  buildFeedCostContract,
  summarizeFeedReconciliation,
} from "@/lib/economic-contract";
import { summarizeLayingObservations } from "@/lib/analytics/laying-observations";
import { calculateEpef, loadMeasuredGrowth } from "@/lib/analytics/measured-feed-conversion";
import { db } from "@/db";
import {
  mortalityRecords,
  hens,
  roosters,
  eggProduction,
  eggSales,
  transactions,
  broilerBatches,
  slaughter,
  catalogos,
  weightLogs,
  farmAssets,
  costAllocations,
  dailyClosures,
} from "@/db/schema";
import { and, desc, eq, gte, lte, ne, sql } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { withApiHandler } from "@/lib/api-handler";
import { loadFeedEconomicConsumptions } from "@/lib/analytics/feed-consumption";
import { computeAnimalInventory } from "@/lib/animal-inventory";
import { isHenPresent, isRoosterPresent } from "@/lib/animal-status";
import { loadSpeciesMasterParams, type SpeciesDbParams } from "@/lib/species-db";
import { getConfiguredNumbers, getNumberSetting } from "@/lib/settings";
import { isAnimalSpecies, normalizeFeedingSpecies } from "@/lib/species";

export const dynamic = "force-dynamic";

function dateString(date: Date): string {
  return date.toISOString().split("T")[0];
}

function daysBetween(start: string | null, end: string): number {
  if (!start) return Number.NaN;
  const startMs = new Date(`${start}T12:00:00`).getTime();
  const endMs = new Date(`${end}T12:00:00`).getTime();
  return Math.max(0, Math.floor((endMs - startMs) / 86400000));
}

function weekStart(date: string): string {
  const monday = new Date(`${date}T12:00:00`);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  return dateString(monday);
}

function paramsForSpecies(params: SpeciesDbParams[], species: string, breed?: string | null): SpeciesDbParams | undefined {
  const normalizedBreed = String(breed || "").toLowerCase();
  return params.find((item) => item.species === species && normalizedBreed && item.breed.toLowerCase().includes(normalizedBreed))
    || params.find((item) => item.species === species);
}

function saleableWeightKg(record: typeof slaughter.$inferSelect): number {
  const total = Math.max(0, Number(record.weightKg) || 0);
  const autoconsumo = Math.max(0, Number(record.weightKgAutoconsumo) || 0);
  const excedente = Math.max(0, Number(record.weightKgExcedente) || 0);
  if (record.destination === "venta") return Math.min(total, excedente || total);
  if (record.destination === "mixto") return Math.min(total, excedente || Math.max(0, total - autoconsumo));
  return 0;
}

export const GET = withApiHandler(async (req: NextRequest) => {
  const { searchParams } = new URL(req.url);
  const requestedPeriod = searchParams.get("period") ?? searchParams.get("days");
  const speciesParam = searchParams.get("species");
  const speciesFilter = speciesParam ? normalizeFeedingSpecies(speciesParam) : null;
  if (speciesParam && !speciesFilter) {
    return NextResponse.json({ error: "Especie no válida" }, { status: 400 });
  }
  const locationIdFilter = searchParams.get("locationId") || null;
  const batchIdFilter = searchParams.get("batchId")?.trim() || null;

  const [
    { buildKpiEnrichment, isValidUuid },
    { getSessionUser },
    { getCurrentFarmId },
  ] = await Promise.all([
    import("@/lib/kpi-dashboard-server"),
    import("@/lib/auth"),
    import("@/db/tenant-context"),
  ]);

  if (locationIdFilter && !isValidUuid(locationIdFilter)) {
    return NextResponse.json({ error: "locationId no válido" }, { status: 400 });
  }
  if (batchIdFilter && !isValidUuid(batchIdFilter)) {
    return NextResponse.json({ error: "batchId no válido" }, { status: 400 });
  }

  const days = requestedPeriod === null ? await getNumberSetting("kpi.default_period_days") : Number(requestedPeriod);
  if (!Number.isSafeInteger(days) || days < 1 || days > 3650) {
    return NextResponse.json({ error: "Periodo fuera del rango permitido." }, { status: 400 });
  }

  const configured = await getConfiguredNumbers([
    "kpi.harvest_warning_days", "kpi.harvest_overdue_days", "kpi.harvest_weight_pct",
    "kpi.peak_lookback_days", "kpi.recent_weight_limit", "kpi.laying_decline_warning_pct",
    "kpi.annualization_days", "kpi.monthly_projection_days",
  ]);
  const peakLookbackDays = configured["kpi.peak_lookback_days"];
  const weightLimit = configured["kpi.recent_weight_limit"];
  const warningDays = configured["kpi.harvest_warning_days"];
  const overdueDays = configured["kpi.harvest_overdue_days"];
  const warningWeightPct = configured["kpi.harvest_weight_pct"];
  const today = new Date();
  const cutoff = new Date(today);
  cutoff.setDate(cutoff.getDate() - days);
  const peakStart = new Date(today);
  peakStart.setDate(peakStart.getDate() - (peakLookbackDays ?? 0));
  const sevenDays = new Date(today);
  sevenDays.setDate(sevenDays.getDate() - 6);

  const todayStr = dateString(today);
  const cutoffStr = dateString(cutoff);
  const peakStartStr = dateString(peakStart);
  const sevenDaysStr = dateString(sevenDays);
  const periodFilter = (column: any) => and(gte(column, cutoffStr), lte(column, todayStr));

  const mortConds = [periodFilter(mortalityRecords.date)];
  if (speciesFilter && isAnimalSpecies(speciesFilter)) {
    mortConds.push(eq(mortalityRecords.species, speciesFilter));
  }
  if (batchIdFilter) mortConds.push(eq(mortalityRecords.batchId, batchIdFilter));
  if (locationIdFilter) mortConds.push(eq(mortalityRecords.locationId, locationIdFilter));

  const txExpConds = [eq(transactions.type, "egreso"), periodFilter(transactions.date)];
  if (speciesFilter) txExpConds.push(eq(transactions.species, speciesFilter));
  if (locationIdFilter) txExpConds.push(eq(transactions.locationId, locationIdFilter));

  const eggPeriodConds = [periodFilter(eggProduction.date)];
  if (speciesFilter && ["gallina", "codorniz", "pato"].includes(speciesFilter)) {
    eggPeriodConds.push(eq(eggProduction.species, speciesFilter as typeof eggProduction.$inferSelect.species));
  }
  if (batchIdFilter) eggPeriodConds.push(eq(eggProduction.batchId, batchIdFilter));
  if (locationIdFilter) eggPeriodConds.push(eq(eggProduction.locationId, locationIdFilter));

  const weightConditions = [periodFilter(weightLogs.date)];
  if (speciesFilter && isAnimalSpecies(speciesFilter)) weightConditions.push(eq(weightLogs.species, speciesFilter));
  if (locationIdFilter) weightConditions.push(eq(weightLogs.locationId, locationIdFilter));
  if (batchIdFilter) weightConditions.push(eq(weightLogs.batchId, batchIdFilter));

  const [
    deathRows,
    byCause,
    stageRows,
    periodEggRows,
    ninetyDayEggRows,
    expenseRows,
    expenseByCategory,
    currentHens,
    currentRoosters,
    allBatches,
    periodSlaughter,
    animalInventory,
    speciesParams,
    recentWeightLogs,
    periodFeedMovements,
    periodEggSalesRows,
    allocationsInPeriod,
    activeAssets,
    closureRows,
  ] = await Promise.all([
    db.select({ total: sql<number>`coalesce(sum(${mortalityRecords.quantity}), 0)::int` })
      .from(mortalityRecords).where(and(...mortConds)),
    db.select({
      cause: mortalityRecords.cause,
      total: sql<number>`coalesce(sum(${mortalityRecords.quantity}), 0)::int`,
    }).from(mortalityRecords).where(and(...mortConds)).groupBy(mortalityRecords.cause),
    db.select({ minWeeks: catalogos.minWeeks, expectedEggsPerHen: catalogos.expectedEggsPerHen })
      .from(catalogos)
      .where(and(eq(catalogos.category, "etapa_crecimiento"), eq(catalogos.isActive, true))),
    db.select().from(eggProduction).where(and(...eggPeriodConds)),
    peakLookbackDays === null ? Promise.resolve([]) :
      db.select().from(eggProduction).where(and(gte(eggProduction.date, peakStartStr), lte(eggProduction.date, todayStr))),
    db.select({ total: sql<string>`coalesce(sum(${transactions.amount}), 0)::text` })
      .from(transactions).where(and(...txExpConds)),
    db.select({
      category: transactions.category,
      total: sql<string>`coalesce(sum(${transactions.amount}), 0)::text`,
    }).from(transactions)
      .where(and(...txExpConds))
      .groupBy(transactions.category)
      .orderBy(sql`sum(${transactions.amount}) desc`),
    db.select({
      id: hens.id,
      birthDate: hens.birthDate,
      status: hens.status,
      breed: hens.breed,
      locationId: hens.locationId,
    }).from(hens),
    db.select({
      id: roosters.id,
      birthDate: roosters.birthDate,
      status: roosters.status,
      breed: roosters.breed,
      locationId: roosters.locationId,
    }).from(roosters),
    db.select({
      id: broilerBatches.id,
      code: broilerBatches.code,
      species: broilerBatches.species,
      purpose: broilerBatches.purpose,
      status: broilerBatches.status,
      currentQuantity: broilerBatches.currentQuantity,
      initialQuantity: broilerBatches.initialQuantity,
      initialLiveWeightKg: broilerBatches.initialLiveWeightKg,
      avgWeightKg: broilerBatches.avgWeightKg,
      targetWeightKg: broilerBatches.targetWeightKg,
      targetWeeks: broilerBatches.targetWeeks,
      targetDays: broilerBatches.targetDays,
      locationId: broilerBatches.locationId,
      startDate: broilerBatches.startDate,
      feedConversionTarget: broilerBatches.feedConversionTarget,
      breed: broilerBatches.breed,
    }).from(broilerBatches),
    db.select().from(slaughter).where(periodFilter(slaughter.date)),
    computeAnimalInventory(),
    loadSpeciesMasterParams(),
    weightLimit === null ? Promise.resolve([]) :
      db.select().from(weightLogs).where(and(...weightConditions)).orderBy(desc(weightLogs.date)).limit(weightLimit),
    loadFeedEconomicConsumptions(cutoffStr, todayStr),
    db.select().from(eggSales).where(periodFilter(eggSales.date)),
    db.select().from(costAllocations).where(periodFilter(costAllocations.date)),
    db.select().from(farmAssets).where(ne(farmAssets.status, "retirado")),
    db.select({ closureDate: dailyClosures.closureDate, status: dailyClosures.status, summarySnapshot: dailyClosures.summarySnapshot })
      .from(dailyClosures).where(periodFilter(dailyClosures.closureDate)),
  ]);

  const scopedHens = currentHens.filter((h) =>
    (!speciesFilter || speciesFilter === "gallina") && (!locationIdFilter || h.locationId === locationIdFilter),
  );
  const scopedRoosters = currentRoosters.filter((r) =>
    (!speciesFilter || speciesFilter === "gallo") && (!locationIdFilter || r.locationId === locationIdFilter),
  );
  const scopedBatches = allBatches.filter((b) =>
    (!speciesFilter || b.species === speciesFilter) && (!locationIdFilter || b.locationId === locationIdFilter),
  );

  const layingAgeCandidates = stageRows
    .filter((row) => Number(row.expectedEggsPerHen || 0) > 0 && row.minWeeks != null)
    .map((row) => Number(row.minWeeks));
  const minimumHenLayingWeeks = layingAgeCandidates.length > 0 ? Math.min(...layingAgeCandidates) : null;
  const eligibleHens = scopedHens.filter((hen) =>
    minimumHenLayingWeeks !== null && hen.status === "activa" && daysBetween(hen.birthDate, todayStr) >= minimumHenLayingWeeks * 7,
  );
  const presentScopedHens = scopedHens.filter((hen) => isHenPresent(hen.status));

  const eligibleBatches = scopedBatches.filter((batch) => {
    if (batch.purpose !== "postura_huevo" || !["activo", "listo_sacrificio"].includes(batch.status) || batch.currentQuantity <= 0) return false;
    if (!["codorniz", "pato"].includes(batch.species)) return false;
    const params = paramsForSpecies(speciesParams, batch.species, batch.breed);
    return !!params && daysBetween(batch.startDate, todayStr) >= params.cycleWeeks * 7;
  });
  const eligibleBatchById = new Map(eligibleBatches.map((batch) => [batch.id, batch]));
  const eligibleAnimals = eligibleHens.length + eligibleBatches.reduce((sum, batch) => sum + batch.currentQuantity, 0);
  const isEligibleEggRecord = (row: typeof periodEggRows[number]) => {
    if ((row.species || "gallina") === "gallina") return !row.batchId && eligibleHens.length > 0;
    if (!row.batchId) return false;
    const batch = eligibleBatchById.get(row.batchId);
    return !!batch && batch.species === row.species;
  };
  const eligiblePeriodEggRows = periodEggRows.filter(isEligibleEggRecord);
  const economicEggRows = periodEggRows;
  const eligibleEconomicEggRows = eligiblePeriodEggRows;
  const hasComparableEggScope = eligibleEconomicEggRows.length === economicEggRows.length;
  const eligibleUsefulEggs = eligibleEconomicEggRows.reduce((sum, row) =>
    sum + Math.max(0, Number(row.totalCollected) - Number(row.broken || 0)
      - Number(row.discarded || 0) - Number(row.forIncubation || 0)), 0);
  const scopedPeakEggRows = ninetyDayEggRows.filter((row) =>
    (!speciesFilter || row.species === speciesFilter) && (!locationIdFilter || row.locationId === locationIdFilter),
  );
  const recordedEggs = periodEggRows.reduce((sum, row) => sum + row.totalCollected, 0);
  const eligibleEggs = eligiblePeriodEggRows.reduce((sum, row) => sum + row.totalCollected, 0);
  const { rate: layingRate, series: layingSeries } = summarizeLayingObservations(periodEggRows);
  const avgDaily = recordedEggs / days;

  const scopedFeed = periodFeedMovements.filter((movement) =>
    (!speciesFilter || movement.species === speciesFilter) && (!locationIdFilter || movement.locationId === locationIdFilter) &&
    (!batchIdFilter || movement.batchId === batchIdFilter),
  );
  const recordedFeedCost = (purpose: string) => scopedFeed
    .filter((movement) => movement.productionPurpose === purpose)
    .reduce((sum, movement) => sum + Number(movement.quantity) * Number(movement.unitCost ?? movement.fallbackCost ?? 0), 0);

  const potentiallyRelevantEggFeedMovements = periodFeedMovements.filter((movement) =>
    (movement.productionPurpose === "postura_huevo"
      || (!movement.productionPurpose && (!movement.species || ["gallina", "codorniz", "pato"].includes(movement.species))))
    && (!speciesFilter || !movement.species || movement.species === speciesFilter)
    && (!locationIdFilter || !movement.locationId || movement.locationId === locationIdFilter)
    && (!batchIdFilter || !movement.batchId || movement.batchId === batchIdFilter),
  );
  const eggFeedMovements = potentiallyRelevantEggFeedMovements.filter((movement) =>
    (!speciesFilter || movement.species === speciesFilter)
    && (!locationIdFilter || movement.locationId === locationIdFilter)
    && (!batchIdFilter || movement.batchId === batchIdFilter),
  );
  const unattributedEggFeedMovements = potentiallyRelevantEggFeedMovements.filter((movement) =>
    (Boolean(speciesFilter) && !movement.species)
    || (Boolean(locationIdFilter) && !movement.locationId)
    || (Boolean(batchIdFilter) && !movement.batchId),
  ).length;

  const eligiblePopulationBySpecies = new Map<string, number>([["gallina", eligibleHens.length]]);
  for (const batch of eligibleBatches) {
    eligiblePopulationBySpecies.set(batch.species, (eligiblePopulationBySpecies.get(batch.species) || 0) + batch.currentQuantity);
  }
  let estimatedEggFeedCost = 0;
  for (const [species, count] of eligiblePopulationBySpecies) {
    const params = paramsForSpecies(speciesParams, species);
    if (!params) continue;
    estimatedEggFeedCost += count * params.dailyFeedGPerHead / 1000 * params.feedCostPerKgCOP * days;
  }
  const feedReconciliation = summarizeFeedReconciliation({
    from: cutoffStr, through: todayStr, closures: closureRows,
  });
  const feedCostContract = buildFeedCostContract({
    from: cutoffStr, through: todayStr, usefulEggs: eligibleUsefulEggs,
    movements: eggFeedMovements, modelCost: estimatedEggFeedCost,
    reconciliation: feedReconciliation,
    unattributedMovements: unattributedEggFeedMovements,
    unconvertedMovements: eggFeedMovements.filter((movement) =>
      !normalizeFeedQuantityToKg(movement.quantity, movement.unit).isConvertible,
    ).length,
  });

  const eggRowsByWeek = new Map<string, typeof scopedPeakEggRows>();
  for (const row of scopedPeakEggRows) {
    const key = weekStart(row.date);
    const rows = eggRowsByWeek.get(key) ?? [];
    rows.push(row);
    eggRowsByWeek.set(key, rows);
  }
  let peakWeek: { weekStart: string; avgDaily: number; totalEggs: number; rate: number | null } | null = null;
  for (const [start, rows] of eggRowsByWeek) {
    const { rate, series } = summarizeLayingObservations(rows);
    if (series.length !== 7) continue;
    const totalEggs = rows.reduce((sum, row) => sum + row.totalCollected, 0);
    if (!peakWeek || totalEggs > peakWeek.totalEggs) peakWeek = { weekStart: start, avgDaily: totalEggs / 7, totalEggs, rate };
  }
  const recentLaying = summarizeLayingObservations(scopedPeakEggRows.filter((row) => row.date >= sevenDaysStr));
  const peakRate = peakWeek?.rate ?? null;
  const currentRate = recentLaying.series.length === 7 ? recentLaying.rate : null;
  const declinePercent = peakRate !== null && peakRate > 0 && currentRate !== null
    ? Number(((peakRate - currentRate) / peakRate * 100).toFixed(2)) : null;

  const scopedSlaughter = periodSlaughter.filter((record) =>
    (!speciesFilter || record.species === speciesFilter) && (!locationIdFilter || record.locationId === locationIdFilter) &&
    (!batchIdFilter || record.batchId === batchIdFilter),
  );
  const saleableMeatKg = scopedSlaughter.reduce((sum, record) => sum + saleableWeightKg(record), 0);
  const totalCarcassMeatKg = scopedSlaughter.reduce((sum, record) => sum + Number(record.weightKg ?? 0), 0);
  const totalLiveMeatKg = scopedSlaughter.every((record) => Number(record.liveWeightKg) > 0)
    ? scopedSlaughter.reduce((sum, record) => sum + Number(record.liveWeightKg), 0) : 0;
  const meatEstimatedCost = recordedFeedCost("engorde_carne");
  const totalExpenses = Number(expenseRows[0]?.total || 0);
  const perEgg = feedCostContract.perEgg;
  const perTray30 = perEgg === null ? null : Number((perEgg * 30).toFixed(2));
  const perKgMeat = totalCarcassMeatKg > 0 ? meatEstimatedCost / totalCarcassMeatKg : 0;
  const perLiveKgMeat = totalLiveMeatKg > 0 ? meatEstimatedCost / totalLiveMeatKg : 0;

  const filteredEggSales = periodEggSalesRows.filter((s) =>
    (!speciesFilter || s.species === speciesFilter) && (!locationIdFilter || s.locationId === locationIdFilter),
  );
  const totalEggsSold = filteredEggSales.reduce((s, r) => s + Number(r.quantity || 0), 0);
  const totalEggSalesRev = filteredEggSales.reduce((s, r) => s + Number(r.totalAmount || 0), 0);
  const avgSalePricePerEgg = totalEggsSold > 0 ? totalEggSalesRev / totalEggsSold : 0;

  const totalDeaths = deathRows[0]?.total || 0;
  const scopedFlockCount = (speciesFilter || locationIdFilter)
    ? presentScopedHens.length + scopedRoosters.filter((r) => isRoosterPresent(r.status)).length + scopedBatches.filter((b) => ["activo", "listo_sacrificio"].includes(b.status)).reduce((s, b) => s + b.currentQuantity, 0)
    : animalInventory.summary.totalAnimals;
  const mortalityRate = scopedFlockCount > 0 ? totalDeaths / scopedFlockCount * 100 : 0;

  let totalAgeWeeks = 0;
  let countWithAge = 0;
  for (const hen of scopedHens) {
    if (!isHenPresent(hen.status) || !hen.birthDate) continue;
    totalAgeWeeks += daysBetween(hen.birthDate, todayStr) / 7;
    countWithAge++;
  }
  for (const rooster of scopedRoosters) {
    if (!isRoosterPresent(rooster.status) || !rooster.birthDate) continue;
    totalAgeWeeks += daysBetween(rooster.birthDate, todayStr) / 7;
    countWithAge++;
  }
  const avgAgeWeeks = countWithAge > 0 ? totalAgeWeeks / countWithAge : 0;
  const productiveRatio = scopedFlockCount > 0 ? eligibleAnimals / scopedFlockCount : 0;

  // Zootechnical KPIs: CV%, Uniformity, GDP/ADG, EPEF (broilers), Slaughter Window Alerts
  const filteredWeights = recentWeightLogs;
  const cvValues = filteredWeights.flatMap((w) => w.cvPercent === null ? [] : [Number(w.cvPercent)]).filter(Number.isFinite);
  const uniValues = filteredWeights.flatMap((w) => w.uniformityPct === null ? [] : [Number(w.uniformityPct)]).filter(Number.isFinite);
  const gdpValues = filteredWeights.flatMap((w) => w.dailyGainG === null ? [] : [Number(w.dailyGainG)]).filter(Number.isFinite);
  const avgCvPercent = cvValues.length > 0 ? cvValues.reduce((s, v) => s + v, 0) / cvValues.length : null;
  const avgUniformityPct = uniValues.length > 0 ? uniValues.reduce((s, v) => s + v, 0) / uniValues.length : null;
  const avgDailyGainG = gdpValues.length > 0 ? gdpValues.reduce((s, v) => s + v, 0) / gdpValues.length : null;

  // EPEF = ((Viabilidad % * Peso vivo kg) / (Edad días * ICA)) * 100
  const meatBatches = scopedBatches.filter((b) =>
    b.purpose === "engorde_carne" && ["activo", "listo_sacrificio"].includes(b.status) && b.currentQuantity > 0,
  );
  const measuredGrowth = await loadMeasuredGrowth(meatBatches, todayStr);
  let epefScore: number | null = null;
  const epefScores: number[] = [];
  const slaughterWindowAlerts: Array<{ batchId: string; code: string; species: string; ageDays: number; targetDays: number; avgWeightKg: number; targetWeightKg: number; recommendation: string }> = [];

  const measuredFeedKg = scopedFeed.map((movement) => normalizeFeedQuantityToKg(movement.quantity, movement.unit).quantityKg);
  const totalFeedKgPeriod = measuredFeedKg.some((amount) => amount === null) ? null
    : measuredFeedKg.reduce<number>((sum, amount) => sum + (amount ?? 0), 0);

  for (const b of meatBatches) {
    if (!b.startDate) continue;
    const ageDays = daysBetween(b.startDate, todayStr);
    const spParams = paramsForSpecies(speciesParams, b.species, b.breed);
    const targetDays = b.targetDays ?? (b.targetWeeks == null ? spParams?.cycleDays ?? 0 : b.targetWeeks * 7);
    const avgW = Number(b.avgWeightKg);
    const targetW = b.targetWeightKg == null ? spParams?.targetWeightKg ?? 0 : Number(b.targetWeightKg);
    const measured = measuredGrowth.get(b.id);
    if (b.species === "pollo" && measured) {
      const epef = calculateEpef(b, measured.fcr, ageDays);
      if (epef !== null) epefScores.push(epef);
    }
    const reachedAge = targetDays > 0 && warningDays !== null && ageDays >= targetDays - warningDays;
    const reachedWeight = avgW > 0 && targetW > 0 && warningWeightPct !== null && avgW >= targetW * warningWeightPct / 100;
    if (reachedAge || reachedWeight) {
      slaughterWindowAlerts.push({
        batchId: b.id,
        code: b.code,
        species: b.species,
        ageDays,
        targetDays,
        avgWeightKg: Number(avgW.toFixed(2)),
        targetWeightKg: Number(targetW.toFixed(2)),
        recommendation: targetDays > 0 && overdueDays !== null && ageDays > targetDays + overdueDays
          ? "Sobre-edad: programar beneficio inmediato para evitar deterioro de conversión alimenticia"
          : "En ventana óptima de beneficio/venta",
      });
    }
  }
  if (epefScores.length > 0) {
    epefScore = epefScores.reduce((s, v) => s + v, 0) / epefScores.length;
  }

  // CAPEX ROI
  const proratedSum = allocationsInPeriod.reduce((s, a) => s + Number(a.totalAmount || 0), 0);
  const totalCapex = activeAssets
    .filter((a) => !locationIdFilter || a.locationId === locationIdFilter)
    .reduce((s, a) => s + Number(a.acquisitionCost || 0), 0);

  const sessionUser = await getSessionUser().catch(() => null);
  const farmId = sessionUser?.farmId || getCurrentFarmId();

  const baseMortality = {
    rate: Number(mortalityRate.toFixed(2)),
    totalDeaths,
    totalFlock: scopedFlockCount,
    byCause,
  };
  const baseLaying = {
    rate: layingRate,
    haaRate: null,
    totalEggs: recordedEggs,
    eligibleEggs,
    eligibleAnimals,
    avgDaily: Number(avgDaily.toFixed(1)),
    series: layingSeries,
  };
  const baseCostPerUnit = {
    perEgg,
    perTray30,
    avgSalePricePerEgg: Number(avgSalePricePerEgg.toFixed(2)),
    perKgMeat: Number(perKgMeat.toFixed(2)),
    perLiveKgMeat: Number(perLiveKgMeat.toFixed(2)),
    totalExpenses,
    proratedCostsInPeriod: Number(proratedSum.toFixed(2)),
    eggFeedCost: feedCostContract.amount,
    feedCostContract,
    meatEstimatedCost: Number(meatEstimatedCost.toFixed(2)),
    saleableMeatKg: Number(saleableMeatKg.toFixed(2)),
    totalCarcassKg: Number(totalCarcassMeatKg.toFixed(2)),
    totalLiveKg: Number(totalLiveMeatKg.toFixed(2)),
  };
  const baseZootechnical = {
    cvPercent: avgCvPercent !== null ? Number(avgCvPercent.toFixed(2)) : null,
    uniformityPct: avgUniformityPct !== null ? Number(avgUniformityPct.toFixed(1)) : null,
    dailyGainG: avgDailyGainG !== null ? Number(avgDailyGainG.toFixed(1)) : null,
    epef: epefScore !== null ? Number(epefScore.toFixed(1)) : null,
    feedKgConsumed: totalFeedKgPeriod === null ? null : Number(totalFeedKgPeriod.toFixed(2)),
    slaughterWindowAlerts,
  };
  const baseFlock = {
    avgAgeWeeks: Number(avgAgeWeeks.toFixed(1)),
    totalBirds: scopedFlockCount,
    productiveRatio: Number(productiveRatio.toFixed(2)),
  };
  const basePeakProduction = {
    peakWeek: peakWeek?.weekStart || null,
    peakDate: peakWeek?.weekStart || null,
    peakRate,
    currentRate,
    declinePercent,
    avgDaily: Number((peakWeek?.avgDaily || 0).toFixed(1)),
    totalEggs: peakWeek?.totalEggs || 0,
  };

  const enrichment = await buildKpiEnrichment({
    farmId,
    userId: sessionUser?.id || "anonymous",
    days,
    startDate: cutoffStr,
    endDate: todayStr,
    speciesFilter: (speciesFilter as any) || null,
    locationIdFilter,
    batchIdFilter,
    currentSnapshot: {
      mortalityRate: baseMortality.rate,
      layingRate: baseLaying.rate,
      layingHaaRate: baseLaying.haaRate,
      costPerEgg: baseCostPerUnit.perEgg,
      avgSalePricePerEgg: baseCostPerUnit.avgSalePricePerEgg,
      costPerKgMeat: baseCostPerUnit.perKgMeat,
      totalEggs: baseLaying.totalEggs,
      saleableMeatKg: baseCostPerUnit.saleableMeatKg,
      totalCarcassKg: baseCostPerUnit.totalCarcassKg,
      epef: baseZootechnical.epef,
      uniformityPct: baseZootechnical.uniformityPct,
      totalFlock: baseFlock.totalBirds,
      eligibleAnimals: baseLaying.eligibleAnimals,
    },
  });

  if (enrichment.notFound) {
    return NextResponse.json({ error: "Lote no encontrado" }, { status: 404 });
  }

  const resolvedBatch = enrichment.batchOverride;
  const accruedNetProfit = enrichment.finance.netProfit;
  const monthDays = configured["kpi.monthly_projection_days"];
  const yearDays = configured["kpi.annualization_days"];
  const accruedMonthlyProfit = monthDays === null ? 0 : (accruedNetProfit / days) * monthDays;
  const effectiveRoiAnnualizedPct =
    totalCapex > 0 && yearDays !== null ? (((accruedNetProfit / days) * yearDays) / totalCapex) * 100 : null;
  const effectivePaybackMonths =
    totalCapex > 0 && accruedMonthlyProfit > 0 ? totalCapex / accruedMonthlyProfit : null;

  const valuationCost = hasComparableEggScope
    ? feedCostContract
    : {
      ...feedCostContract,
      source: "sin_datos" as const,
      amount: null,
      perEgg: null,
      quality: "unavailable" as const,
      limitations: [...feedCostContract.limitations,
        "La producción registrada no coincide con los animales elegibles del alcance; el alimento no puede atribuirse con certeza a esos huevos."],
    };
  const effectiveCostPerUnit = resolvedBatch ? {
    ...resolvedBatch.costPerUnit,
    eggFeedCost: valuationCost.amount,
    feedCostContract: valuationCost,
  } : baseCostPerUnit;
  const effectiveAvgSalePricePerEgg = resolvedBatch
    ? resolvedBatch.costPerUnit.avgSalePricePerEgg
    : avgSalePricePerEgg;
  const eggEconomic = buildEggPeriodContract({
    from: cutoffStr, through: todayStr,
    records: economicEggRows,
    feedCost: valuationCost,
  });
  const finalValuationCost = eggEconomic.feedCost;

  return NextResponse.json({
    eggEconomic,
    filters: {
      species: resolvedBatch ? resolvedBatch.species : speciesFilter,
      locationId: locationIdFilter,
      batchId: batchIdFilter,
    },
    mortality: resolvedBatch ? resolvedBatch.mortality : baseMortality,
    laying: resolvedBatch ? resolvedBatch.laying : baseLaying,
    costPerUnit: {
      ...effectiveCostPerUnit,
      feedCostContract: finalValuationCost,
      eggFeedCost: finalValuationCost.amount,
      breakevenAlertEggs: finalValuationCost.perEgg !== null && finalValuationCost.perEgg > 0 && effectiveAvgSalePricePerEgg < finalValuationCost.perEgg,
      perEgg: finalValuationCost.perEgg,
      perTray30: finalValuationCost.perEgg === null ? null : Number((finalValuationCost.perEgg * 30).toFixed(2)),
    },
    zootechnical: resolvedBatch ? resolvedBatch.zootechnical : baseZootechnical,
    capexRoi: {
      totalCapex: Number(totalCapex.toFixed(2)),
      roiAnnualizedPct: effectiveRoiAnnualizedPct !== null ? Number(effectiveRoiAnnualizedPct.toFixed(1)) : null,
      paybackMonths: effectivePaybackMonths !== null ? Number(effectivePaybackMonths.toFixed(1)) : null,
    },
    flock: resolvedBatch ? resolvedBatch.flock : baseFlock,
    expenseByCategory: resolvedBatch ? resolvedBatch.expenseByCategory : expenseByCategory,
    periodDays: days,
    peakProduction: { ...(resolvedBatch ? resolvedBatch.peakProduction : basePeakProduction), warningDeclinePct: configured["kpi.laying_decline_warning_pct"] },
    previousPeriod: enrichment.previousPeriod,
    finance: enrichment.finance,
    feedAutonomy: enrichment.feedAutonomy,
    benchmarks: enrichment.benchmarks,
    widgetTargets: enrichment.widgetTargets,
    customTargetBands: enrichment.customTargetBands,
    missingSettings: Object.entries(configured).filter(([, value]) => value === null).map(([key]) => key),
    farmContext: enrichment.farmContext,
    customConfig: enrichment.customConfig,
    biologicalContext: enrichment.biologicalContext,
  });
});
