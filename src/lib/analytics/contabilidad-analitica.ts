import { and, desc, eq, gte, lte } from "drizzle-orm";
import { NTC1240_GRADES } from "@/lib/ntc1240";
import { getConfiguredNumbers } from "@/lib/settings";
import { db } from "@/db";
import {
  costAllocations,
  dailyClosures,
  eggProduction,
  eggSales,
  eggSalesItems,
  farmLocations,
  meatSales,
  slaughter,
  transactions,
} from "@/db/schema";
import { SPECIES_LABELS } from "@/lib/species";
import { buildEggPeriodContract, buildFeedCostContract, buildSaleEconomicContract, summarizeFeedReconciliation } from "@/lib/economic-contract";
import { normalizeFeedQuantityToKg } from "@/lib/feeding/units";
import {
  classifyTransactionNature,
  computeThreeLayerFinancials,
  isNonOperatingCatalogueExpense,
} from "@/lib/analytics/biological-valuation";
import {
  resolveExpenseClassificationFrom,
  TREATMENT_LABELS,
  type ExpenseCatalogSource,
  type ExpenseTreatmentType,
} from "@/lib/finance/standard-expense-catalog";
import { loadCapexCatalog, loadExpenseCatalog } from "@/lib/finance/concepts-db";
import { loadFeedEconomicConsumptions } from "@/lib/analytics/feed-consumption";
import {
  computeAssetsDepreciationSummary,
  computeFeedWarehouseValuation,
  evaluateBiologicalPortfolio,
  loadFarmBiologicalContext,
} from "@/lib/analytics/biological-db";
import { computeSupplyWarehouseValuation } from "@/lib/analytics/payroll-tax-supplies";
import { loadPeriodPayrollAndSupplies } from "@/lib/analytics/payroll-tax-supplies-db";
import { computeUnitBreakEven } from "@/lib/analytics/unit-break-even";
import { syncMarketPricesSnapshot } from "@/lib/external-sources/wave1-territory-weather-market";
import { syncColombianTaxAndHolidaysSnapshot } from "@/lib/external-sources/wave3-tax-holidays-iot";

const round2 = (n: number) => Number((Number.isFinite(n) ? n : 0).toFixed(2));
const UNASSIGNED = "sin_asignar";

// Mapeo NTC 1240 estándar Colombia + tallas legadas
export function classifyNtc1240Caliber(rawSize: string | null | undefined): {
  code: string;
  label: string;
  minWeightG: number | null;
  maxWeightG: number | null;
} {
  const s = String(rawSize || "").trim().toLowerCase();
  const bridge: Record<string, string> = {
    grande: "AA (Grande)", mediano: "A (Mediano)", mediana: "A (Mediano)",
    pequeño: "B (Pequeño)", pequeno: "B (Pequeño)",
  };
  const standard = NTC1240_GRADES.find((grade) =>
    grade.code.toLowerCase() === s || grade.legacyAliases.includes(s),
  );
  if (standard) {
    const code = bridge[s] ?? standard.code;
    return { code, label: standard.label, minWeightG: standard.minWeightG, maxWeightG: standard.maxWeightG };
  }
  return { code: rawSize?.trim() || "Sin talla", label: rawSize?.trim() || "Sin talla", minWeightG: null, maxWeightG: null };
}

function speciesName(key: string): string {
  if (key === UNASSIGNED) return "Sin asignar";
  return (SPECIES_LABELS as Record<string, { singular?: string }>)[key]?.singular || key;
}

function isEggRelatedTx(tx: { category: string; sourceType: string | null; species: string | null }) {
  const cat = tx.category.toLowerCase();
  return cat.includes("huevo") || tx.sourceType === "venta";
}

function isMeatRelatedTx(tx: { category: string; sourceType: string | null }) {
  const cat = tx.category.toLowerCase();
  return cat.includes("carne") || cat.includes("sacrificio") || tx.sourceType === "venta_carne" || tx.sourceType === "sacrificio";
}

export interface ComputeAnalyticsOptions {
  from: string;
  to: string;
  speciesFilter?: string | null;
  locationIdFilter?: string | null;
  batchIdFilter?: string | null;
  includeProrated?: boolean;
}

export async function computeAnalyticalAccounting(opts: ComputeAnalyticsOptions) {
  const {
    from,
    to,
    speciesFilter = null,
    locationIdFilter = null,
    batchIdFilter = null,
    includeProrated = true,
  } = opts;

  const [
    txRows,
    allocationRows,
    locations,
    feedConsumptions,
    prodEggRows,
    eggSaleRows,
    slaughterRows,
    meatSaleRows,
    bioCtx,
    payrollSuppliesCtx,
    closureRows,
    configuredNumbers,
    expenseCatalog,
    capexCatalog,
  ] = await Promise.all([
    db.select().from(transactions).where(and(gte(transactions.date, from), lte(transactions.date, to))),
    db
      .select()
      .from(costAllocations)
      .where(and(gte(costAllocations.date, from), lte(costAllocations.date, to)))
      .orderBy(desc(costAllocations.date)),
    db.select({ id: farmLocations.id, name: farmLocations.name }).from(farmLocations),
    loadFeedEconomicConsumptions(from, to),
    db.select().from(eggProduction).where(and(gte(eggProduction.date, from), lte(eggProduction.date, to))),
    db
      .select({
        saleId: eggSales.id,
        date: eggSales.date,
        species: eggSales.species,
        locationId: eggSales.locationId,
        batchId: eggSales.batchId,
        size: eggSalesItems.size,
        quantity: eggSalesItems.quantity,
        pricePerUnit: eggSalesItems.pricePerUnit,
        totalAmount: eggSalesItems.totalAmount,
      })
      .from(eggSalesItems)
      .innerJoin(eggSales, eq(eggSalesItems.saleId, eggSales.id))
      .where(and(gte(eggSales.date, from), lte(eggSales.date, to))),
    db.select().from(slaughter).where(and(gte(slaughter.date, from), lte(slaughter.date, to))),
    db.select().from(meatSales).where(and(gte(meatSales.date, from), lte(meatSales.date, to))),
    loadFarmBiologicalContext({ speciesFilter, locationIdFilter, batchIdFilter, referenceDate: to }),
    loadPeriodPayrollAndSupplies({ from, to, speciesFilter, locationIdFilter, batchIdFilter }),
    db.select({ closureDate: dailyClosures.closureDate, status: dailyClosures.status, summarySnapshot: dailyClosures.summarySnapshot })
      .from(dailyClosures).where(and(gte(dailyClosures.closureDate, from), lte(dailyClosures.closureDate, to))),
    getConfiguredNumbers([
      "finance.shared_layer_fallback_pct",
      "kpi.monthly_projection_days",
      "kpi.annualization_days",
    ]),
    // Historia: maestro + LOC INCLUDING inactive concepts (la desactivación no
    // invalida códigos ya escritos en transactions/farm_assets).
    loadExpenseCatalog(undefined, { includeInactive: true }),
    loadCapexCatalog(undefined, { includeInactive: true }),
  ]);

  const assetsSummary = await computeAssetsDepreciationSummary(bioCtx.assets, {
    operationalSettings: bioCtx.operationalSettings, fromDate: from, toDate: to,
  }, capexCatalog);
  // Catálogo de egresos (maestro + LOC) cargado una vez para la clasificación por fila.
  const expenseSource: ExpenseCatalogSource = { items: expenseCatalog.items, families: expenseCatalog.families };
  const warehouseSummary = computeFeedWarehouseValuation(bioCtx.feedRows);
  const supplyWarehouseSummary = computeSupplyWarehouseValuation(bioCtx.supplyRows);
  const biologicalSummary = evaluateBiologicalPortfolio({
    flocks: bioCtx.flocks,
    broilerBatches: bioCtx.batches,
    locations: bioCtx.locations,
    marketPrices: bioCtx.marketOverrides,
    operationalSettings: bioCtx.operationalSettings,
    targetWeightKgBySpecies: bioCtx.targetWeightKgBySpecies,
    referenceDate: to,
  });

  const filteredFeedConsumptions = feedConsumptions.filter((fc) =>
    (!speciesFilter || fc.species === speciesFilter)
    && (!locationIdFilter || fc.locationId === locationIdFilter)
    // Only a movement explicitly linked to the selected batch belongs to it.
    && (!batchIdFilter || fc.batchId === batchIdFilter),
  );
  const potentiallyRelevantFeedConsumptions = feedConsumptions.filter((fc) =>
    (!speciesFilter || !fc.species || fc.species === speciesFilter)
    && (!locationIdFilter || !fc.locationId || fc.locationId === locationIdFilter),
  );
  const attributedFeedConsumptions = filteredFeedConsumptions;
  const isLayerFeed = (fc: { productionPurpose: string | null; species: string | null }) =>
    fc.productionPurpose === "postura_huevo"
    || (!fc.productionPurpose && (!fc.species || ["gallina", "codorniz", "pato"].includes(fc.species)));
  const isMeatFeed = (fc: { productionPurpose: string | null; species: string | null }) =>
    fc.productionPurpose === "engorde_carne"
    || (!fc.productionPurpose && Boolean(fc.species && ["pollo", "conejo", "cuy", "pato"].includes(fc.species)));
  const feedReconciliation = summarizeFeedReconciliation({
    from, through: to, closures: closureRows,
  });
  const feedScopeGaps = potentiallyRelevantFeedConsumptions.filter((fc) =>
    (Boolean(speciesFilter) && !fc.species)
    || (Boolean(locationIdFilter) && !fc.locationId)
    || (Boolean(batchIdFilter) && !fc.batchId),
  ).length;
  const feedCostContract = buildFeedCostContract({
    from, through: to, usefulEggs: 0,
    movements: attributedFeedConsumptions,
    modelCost: null,
    reconciliation: feedReconciliation,
    unattributedMovements: feedScopeGaps,
    unconvertedMovements: attributedFeedConsumptions.filter((fc) =>
      !normalizeFeedQuantityToKg(Number(fc.quantity), fc.unit).isConvertible,
    ).length,
  });
  const totalAccruedFeedCost = feedCostContract.amount ?? 0;
  const hasFeedConsumptionBasis = feedCostContract.recordedMovements > 0 && feedCostContract.amount !== null;

  const locNames = new Map(locations.map((l) => [l.id, l.name]));
  const allocationsById = new Map(allocationRows.map((allocation) => [allocation.id, allocation]));
  const allocatedTxIds = new Set(
    allocationRows.map((a) => a.sourceTransactionId).filter((id): id is string => Boolean(id)),
  );

  const bySpeciesMap = new Map<
    string,
    { label: string; directRevenue: number; directCost: number; proratedCost: number; feedCost: number; supplyCost: number; imputedLaborCost: number }
  >();
  const byLocationMap = new Map<
    string,
    { label: string; directRevenue: number; directCost: number; proratedCost: number; feedCost: number; supplyCost: number; imputedLaborCost: number }
  >();

  const ensureBucket = (
    map: Map<string, { label: string; directRevenue: number; directCost: number; proratedCost: number; feedCost: number; supplyCost: number; imputedLaborCost: number }>,
    key: string,
    label: string,
  ) => {
    let row = map.get(key);
    if (!row) {
      row = { label, directRevenue: 0, directCost: 0, proratedCost: 0, feedCost: 0, supplyCost: 0, imputedLaborCost: 0 };
      map.set(key, row);
    }
    return row;
  };

  let totalDirectRevenue = 0;
  let totalDirectCost = 0;
  let totalCashOutflow = 0;
  let capexExcluded = 0;
  let feedPurchasesExcluded = 0;
  let supplyPurchasesExcluded = 0;
  let nonOperatingExcluded = 0;
  let totalProratedCost = 0;
  let unallocatedSharedCost = 0;
  const expensesByFamilyMap = new Map<
    string,
    { family: string; treatment: string; isOpex: boolean; total: number; count: number; conceptSet: Set<string> }
  >();
  const expensesByTreatmentMap = new Map<string, { treatment: string; label: string; isOpex: boolean; total: number; count: number }>();
  const hasSupplyConsumptionBasis = payrollSuppliesCtx.hasSupplyConsumptionRecords;
  const filteredTxs = txRows.filter((tx) => {
    if (speciesFilter && tx.species !== speciesFilter) return false;
    if (locationIdFilter && tx.locationId !== locationIdFilter) return false;
    if (batchIdFilter && tx.batchId !== batchIdFilter) return false;
    return true;
  });

  for (const tx of filteredTxs) {
    const amt = Number(tx.amount || 0);
    const nature = classifyTransactionNature(tx);
    const spKey = tx.species || UNASSIGNED;
    const locKey = tx.locationId || UNASSIGNED;
    const spBucket = ensureBucket(bySpeciesMap, spKey, speciesName(spKey));
    const locBucket = ensureBucket(
      byLocationMap,
      locKey,
      tx.locationId ? locNames.get(tx.locationId) || "Lugar" : "Sin asignar",
    );

    if (tx.type === "ingreso") {
      totalDirectRevenue += amt;
      spBucket.directRevenue += amt;
      locBucket.directRevenue += amt;
    } else {
      totalCashOutflow += amt;
      const resolvedExp = resolveExpenseClassificationFrom({
        type: tx.type,
        category: tx.category,
        expenseCatalogId: tx.expenseCatalogId,
        expenseFamily: tx.expenseFamily,
        expenseConcept: tx.expenseConcept,
        expenseTreatment: tx.expenseTreatment,
        expenseDriver: tx.expenseDriver,
        description: tx.description,
        sourceType: tx.sourceType,
      }, expenseSource);
      const famKey = resolvedExp.expenseFamily || tx.category || "Sin clasificar";
      const treatment = String(resolvedExp.expenseTreatment || "VARIABLE");
      let famRow = expensesByFamilyMap.get(famKey);
      if (!famRow) {
        famRow = {
          family: famKey,
          treatment,
          isOpex: resolvedExp.isOpex,
          total: 0,
          count: 0,
          conceptSet: new Set<string>(),
        };
        expensesByFamilyMap.set(famKey, famRow);
      }
      famRow.total += amt;
      famRow.count += 1;
      if (resolvedExp.expenseConcept || tx.category) {
        famRow.conceptSet.add(resolvedExp.expenseConcept || tx.category);
      }

      const trRow = expensesByTreatmentMap.get(treatment) || {
        treatment,
        label: TREATMENT_LABELS[treatment as ExpenseTreatmentType] || treatment,
        isOpex: resolvedExp.isOpex,
        total: 0,
        count: 0,
      };
      trRow.total += amt;
      trRow.count += 1;
      expensesByTreatmentMap.set(treatment, trRow);

      if (nature === "capex") {
        capexExcluded += amt;
        continue;
      }
      if (nature === "feed_inventory_purchase" && hasFeedConsumptionBasis) {
        feedPurchasesExcluded += amt;
        continue;
      }
      if (nature === "supply_inventory_purchase" && hasSupplyConsumptionBasis) {
        supplyPurchasesExcluded += amt;
        continue;
      }
      if (await isNonOperatingCatalogueExpense(tx, expenseSource)) {
        nonOperatingExcluded += amt;
        continue;
      }
      const alreadySplit = includeProrated && allocatedTxIds.has(tx.id);
      if (!alreadySplit) {
        totalDirectCost += amt;
        spBucket.directCost += amt;
        locBucket.directCost += amt;
        if (!tx.species && !tx.locationId) {
          unallocatedSharedCost += amt;
        }
      }
    }
  }

  if (includeProrated) {
    for (const rule of allocationRows) {
      for (const item of rule.allocations || []) {
        if (speciesFilter && item.species !== speciesFilter) continue;
        if (locationIdFilter && item.locationId !== locationIdFilter) continue;
        if (batchIdFilter && item.batchId !== batchIdFilter) continue;
        const amt = Number(item.amount || 0);
        totalProratedCost += amt;
        if (item.species) {
          ensureBucket(bySpeciesMap, item.species, speciesName(item.species)).proratedCost += amt;
        }
        if (item.locationId) {
          ensureBucket(
            byLocationMap,
            item.locationId,
            locNames.get(item.locationId) || item.label || "Lugar",
          ).proratedCost += amt;
        }
      }
    }
  }

  for (const fc of attributedFeedConsumptions) {
    const cost = Number(fc.quantity || 0) * Number(fc.unitCost ?? fc.fallbackCost ?? 0);
    if (cost <= 0) continue;
    const spKey = fc.species || UNASSIGNED;
    const locKey = fc.locationId || UNASSIGNED;
    const spBucket = ensureBucket(bySpeciesMap, spKey, speciesName(spKey));
    const locBucket = ensureBucket(
      byLocationMap,
      locKey,
      fc.locationId ? locNames.get(fc.locationId) || "Lugar" : "Sin asignar",
    );
    spBucket.feedCost += cost;
    locBucket.feedCost += cost;
    if (hasFeedConsumptionBasis) {
      totalDirectCost += cost;
      spBucket.directCost += cost;
      locBucket.directCost += cost;
    }
  }

  for (const sc of payrollSuppliesCtx.supplyConsumptions) {
    const cost = Number(sc.quantity || 0) * Number(sc.unitCost ?? sc.fallbackCost ?? 0);
    if (cost <= 0) continue;
    const spKey = sc.species || UNASSIGNED;
    const locKey = sc.locationId || UNASSIGNED;
    const spBucket = ensureBucket(bySpeciesMap, spKey, speciesName(spKey));
    const locBucket = ensureBucket(
      byLocationMap,
      locKey,
      sc.locationId ? locNames.get(sc.locationId) || "Lugar" : "Sin asignar",
    );
    spBucket.supplyCost += cost;
    locBucket.supplyCost += cost;
    if (hasSupplyConsumptionBasis) {
      totalDirectCost += cost;
      spBucket.directCost += cost;
      locBucket.directCost += cost;
    }
  }

  let totalImputedOwnerLabor = 0;
  let layerImputedOwnerLabor = 0;
  let meatImputedOwnerLabor = 0;
  let unassignedImputedOwnerLabor = 0;
  if (payrollSuppliesCtx.taxConfig.includeImputedOwnerLabor) {
    for (const pe of payrollSuppliesCtx.payrollEntries) {
      if (pe.accountingMode !== "imputed_economic") continue;
      const linkedAllocation = pe.linkedAllocationId ? allocationsById.get(pe.linkedAllocationId) : null;
      if (linkedAllocation?.allocations?.length) {
        const matchingAllocations = linkedAllocation.allocations.filter((allocation) => {
          if (speciesFilter && allocation.species !== speciesFilter) return false;
          if (locationIdFilter && allocation.locationId !== locationIdFilter) return false;
          if (batchIdFilter && allocation.batchId !== batchIdFilter) return false;
          return true;
        });
        for (const allocation of matchingAllocations) {
          const amount = Math.max(0, Number(allocation.amount || 0));
          if (amount <= 0) continue;
          totalImputedOwnerLabor += amount;
          const spKey = allocation.species || UNASSIGNED;
          const locKey = allocation.locationId || UNASSIGNED;
          const spBucket = ensureBucket(bySpeciesMap, spKey, speciesName(spKey));
          const locBucket = ensureBucket(
            byLocationMap,
            locKey,
            allocation.locationId ? locNames.get(allocation.locationId) || "Lugar" : "Sin asignar",
          );
          spBucket.imputedLaborCost += amount;
          locBucket.imputedLaborCost += amount;

          if (allocation.species && ["gallina", "gallo", "codorniz", "pato"].includes(allocation.species)) {
            layerImputedOwnerLabor += amount;
          } else if (allocation.species && ["pollo", "conejo", "cuy"].includes(allocation.species)) {
            meatImputedOwnerLabor += amount;
          } else {
            unassignedImputedOwnerLabor += amount;
          }
        }
        continue;
      }

      const amt = Math.max(0, Number(pe.totalEmployerCostCop || 0));
      if (amt <= 0) continue;
      totalImputedOwnerLabor += amt;
      const spKey = pe.species || UNASSIGNED;
      const locKey = pe.locationId || UNASSIGNED;
      const spBucket = ensureBucket(bySpeciesMap, spKey, speciesName(spKey));
      const locBucket = ensureBucket(
        byLocationMap,
        locKey,
        pe.locationId ? locNames.get(pe.locationId) || "Lugar" : "Sin asignar",
      );
      spBucket.imputedLaborCost += amt;
      locBucket.imputedLaborCost += amt;

      if (pe.species && ["gallina", "gallo", "codorniz", "pato"].includes(pe.species)) {
        layerImputedOwnerLabor += amt;
      } else if (pe.species && ["pollo", "conejo", "cuy"].includes(pe.species)) {
        meatImputedOwnerLabor += amt;
      } else {
        unassignedImputedOwnerLabor += amt;
      }
    }
  }

  const formatRows = (
    map: Map<string, { label: string; directRevenue: number; directCost: number; proratedCost: number; feedCost: number; supplyCost: number; imputedLaborCost: number }>,
  ) =>
    Array.from(map.entries())
      .map(([key, v]) => {
        const totalCost = v.directCost + v.proratedCost + v.imputedLaborCost;
        const netProfit = v.directRevenue - totalCost;
        return {
          key,
          label: v.label,
          directRevenue: round2(v.directRevenue),
          directCost: round2(v.directCost),
          proratedCost: round2(v.proratedCost),
          totalCost: round2(totalCost),
          accruedFeedCost: round2(v.feedCost),
          accruedSupplyCost: round2(v.supplyCost),
          imputedLaborCost: round2(v.imputedLaborCost),
          netProfit: round2(netProfit),
          marginPct: v.directRevenue > 0 ? round2((netProfit / v.directRevenue) * 100) : null,
        };
      })
      .sort((a, b) => b.directRevenue - a.directRevenue || b.totalCost - a.totalCost);

  const filteredEggProd = prodEggRows.filter((e) => {
    if (speciesFilter && e.species !== speciesFilter) return false;
    if (locationIdFilter && e.locationId !== locationIdFilter) return false;
    if (batchIdFilter && e.batchId !== batchIdFilter) return false;
    return true;
  });
  const layerFeedCandidates = potentiallyRelevantFeedConsumptions.filter(isLayerFeed);
  const layerFeedRows = attributedFeedConsumptions.filter(isLayerFeed);
  const layerFeedGaps = layerFeedCandidates.filter((fc) =>
    (Boolean(speciesFilter) && !fc.species)
    || (Boolean(locationIdFilter) && !fc.locationId)
    || (Boolean(batchIdFilter) && !fc.batchId),
  ).length;
  const layerFeedCostContract = buildFeedCostContract({
    from, through: to, usefulEggs: 0,
    movements: layerFeedRows,
    modelCost: null,
    reconciliation: feedReconciliation,
    unattributedMovements: layerFeedGaps,
    unconvertedMovements: layerFeedRows.filter((fc) =>
      !normalizeFeedQuantityToKg(Number(fc.quantity), fc.unit).isConvertible,
    ).length,
  });
  const layerAccruedFeedCost = layerFeedCostContract.amount ?? 0;
  const eggPeriodEconomic = buildEggPeriodContract({
    from, through: to,
    records: filteredEggProd.map((e) => ({
      date: e.date,
      totalCollected: Number(e.totalCollected || 0),
      broken: Number(e.broken || 0),
      discarded: Number(e.discarded || 0),
      forIncubation: Number(e.forIncubation || 0),
      quantityAutoconsumo: Number(e.quantityAutoconsumo || 0),
      quantityExcedente: Number(e.quantityExcedente || 0),
      referenceUnitPrice: e.referenceUnitPrice == null ? null : Number(e.referenceUnitPrice),
    })),
    feedCost: layerFeedCostContract,
  });
  const totalEggsCollected = eggPeriodEconomic.destinations.useful;
  const netSaleableEggs = eggPeriodEconomic.destinations.saleable;
  const householdEggs = eggPeriodEconomic.destinations.household;
  const pendingEggs = eggPeriodEconomic.destinations.pending;

  const layerSupplyRows = payrollSuppliesCtx.supplyConsumptions.filter((sc) =>
    !sc.species || ["gallina", "codorniz", "pato"].includes(sc.species),
  );
  const layerSupplyUsesCurrentPrice = layerSupplyRows.some((sc) =>
    sc.unitCost == null && Number(sc.fallbackCost || 0) > 0,
  );
  const layerAccruedSupplyCost = layerSupplyRows.reduce(
    (sum, sc) => sum + Number(sc.quantity || 0) * Number(sc.unitCost ?? sc.fallbackCost ?? 0),
    0,
  );
  let layerDirectExpenses = 0;
  for (const t of txRows) {
    if (t.type !== "egreso") continue;
    if (includeProrated && allocatedTxIds.has(t.id)) continue;
    if (speciesFilter && t.species !== speciesFilter) continue;
    if (locationIdFilter && t.locationId !== locationIdFilter) continue;
    if (batchIdFilter && t.batchId !== batchIdFilter) continue;
    const nature = classifyTransactionNature(t);
    if (nature === "capex") continue;
    if (nature === "feed_inventory_purchase" && hasFeedConsumptionBasis) continue;
    if (nature === "supply_inventory_purchase" && hasSupplyConsumptionBasis) continue;
    if (await isNonOperatingCatalogueExpense(t, expenseSource)) continue;
    if (isEggRelatedTx(t) || t.species === "gallina" || t.species === "codorniz") {
      layerDirectExpenses += Number(t.amount || 0);
    }
  }
  const layerProratedShare = includeProrated
    ? allocationRows.reduce(
        (s, r) =>
          s +
          (r.allocations || [])
            .filter((a) => !speciesFilter || a.species === speciesFilter)
            .filter((a) => !locationIdFilter || a.locationId === locationIdFilter)
            .filter((a) => !batchIdFilter || a.batchId === batchIdFilter)
            .filter((a) => !a.species || ["gallina", "codorniz", "pato"].includes(a.species))
            .reduce((acc, a) => acc + Number(a.amount || 0), 0),
        0,
      )
    : 0;

  const filteredSlaughter = slaughterRows.filter((r) => {
    if (speciesFilter && r.species !== speciesFilter) return false;
    if (locationIdFilter && r.locationId !== locationIdFilter) return false;
    if (batchIdFilter && r.batchId !== batchIdFilter) return false;
    return true;
  });
  const totalCarcassKg = filteredSlaughter.reduce((s, r) => s + Number(r.weightKg || 0), 0);
  const totalLiveKg = filteredSlaughter.every((record) => Number(record.liveWeightKg) > 0)
    ? filteredSlaughter.reduce((sum, record) => sum + Number(record.liveWeightKg), 0)
    : 0;

  const sharedLayerPct = configuredNumbers["finance.shared_layer_fallback_pct"];
  const totalBioValue = biologicalSummary.totalBiologicalValueCop;
  const bothProductLines = totalCarcassKg > 0 && totalEggsCollected > 0;
  const mixedLayerShare = bothProductLines && sharedLayerPct !== null ? sharedLayerPct / 100 : null;
  const layerShareOfAssets = totalBioValue > 0
    ? biologicalSummary.layerCapitalValueCop / totalBioValue
    : bothProductLines
      ? mixedLayerShare ?? 0
      : totalEggsCollected > 0 ? 1 : 0;
  const meatShareOfAssets = totalBioValue > 0
    ? biologicalSummary.meatBiologicalValueCop / totalBioValue
    : bothProductLines
      ? mixedLayerShare === null ? 0 : 1 - mixedLayerShare
      : totalCarcassKg > 0 ? 1 : 0;
  const deprByDestination = new Map(
    (assetsSummary.byDestination ?? []).map((item) => [item.key, item.periodDepreciationCop]),
  );
  const dedicatedEggCapexDepr = batchIdFilter ? 0 : deprByDestination.get("Huevos") ?? 0;
  const dedicatedMeatCapexDepr = batchIdFilter ? 0 : deprByDestination.get("Aves/carne") ?? 0;
  const dedicatedOtherCapexDepr =
    (deprByDestination.get("Reproducción") ?? 0) +
    (deprByDestination.get("Gallinaza/compost") ?? 0);
  const sharedCapexDepr = Math.max(
    0,
    assetsSummary.periodDepreciationCop -
      dedicatedEggCapexDepr -
      dedicatedMeatCapexDepr -
      dedicatedOtherCapexDepr,
  );
  const eggBreakEven = computeUnitBreakEven({
    directExpenses: layerDirectExpenses,
    accruedFeedCost: layerAccruedFeedCost,
    accruedSupplyCost: layerAccruedSupplyCost,
    proratedSharedCost: layerProratedShare,
    imputedOwnerLabor: layerImputedOwnerLabor + unassignedImputedOwnerLabor * layerShareOfAssets,
    depreciationCost: dedicatedEggCapexDepr + (batchIdFilter ? 0 : sharedCapexDepr * layerShareOfAssets),
    usefulUnits: totalEggsCollected,
  });
  const eggProductionPoolCost = eggBreakEven.poolCost;
  const realCostPerEgg = eggBreakEven.costPerUnit;
  const realCostPerTray30 = eggBreakEven.costPerTray30;

  const filteredEggSaleItems = eggSaleRows.filter((s) => {
    if (speciesFilter && s.species !== speciesFilter) return false;
    if (locationIdFilter && s.locationId !== locationIdFilter) return false;
    if (batchIdFilter && s.batchId !== batchIdFilter) return false;
    return true;
  });
  const totalEggSoldQty = filteredEggSaleItems.reduce((s, i) => s + Number(i.quantity || 0), 0);
  const totalEggSoldRev = filteredEggSaleItems.reduce((s, i) => s + Number(i.totalAmount || 0), 0);
  const avgSalePricePerEgg = totalEggSoldQty > 0 ? round2(totalEggSoldRev / totalEggSoldQty) : 0;
  const eggCostQuality = realCostPerEgg === null ? "unavailable" as const
    : layerFeedCostContract.quality === "estimated" || layerSupplyUsesCurrentPrice ? "estimated" as const : "partial" as const;
  const eggSalesMargin = totalEggSoldQty > 0 && realCostPerEgg !== null
    ? buildSaleEconomicContract({
      date: to, quantity: totalEggSoldQty, quantityUnit: "huevos", revenue: totalEggSoldRev,
      providedUnitCost: realCostPerEgg,
      providedCostSource: eggCostQuality === "estimated" ? "estimado_asignado" : "registrado_asignado",
      providedQuality: eggCostQuality === "estimated" ? "estimated" : "partial",
      defaultUnitCost: 0,
    })
    : null;
  const eggCostCoverage = {
    unit: "COP" as const,
    period: { from, through: to },
    source: eggCostQuality === "estimated" ? "costos_registrados_con_precio_actual" as const : "costos_registrados_y_asignados" as const,
    quality: eggCostQuality,
    reconciliation: layerFeedCostContract.reconciliation,
    amount: round2(eggProductionPoolCost),
    perUsefulEgg: realCostPerEgg,
    components: {
      feed: layerFeedCostContract,
      directExpenses: round2(layerDirectExpenses),
      accruedSupplies: round2(layerAccruedSupplyCost),
      sharedAllocations: round2(layerProratedShare),
      ownerLabor: round2(layerImputedOwnerLabor + unassignedImputedOwnerLabor * layerShareOfAssets),
      depreciation: round2(dedicatedEggCapexDepr + sharedCapexDepr * layerShareOfAssets),
    },
    limitations: [
      "Solo resume costos registrados o asignados; no demuestra que se hayan capturado todos los costos del período.",
      "El costo unitario se divide entre huevos útiles producidos y la venta puede corresponder a existencias de otro período.",
      "El alimento se atribuye solo a movimientos con especie, ubicación y lote compatibles con el alcance consultado.",
      ...(eggCostQuality === "estimated" ? ["Algún insumo usa el precio actual como respaldo."] : []),
      ...(layerFeedCostContract.reconciliation.state !== "conciliado"
        ? ["El costo de alimentación no tiene cobertura R4 limpia en todos los días del período."] : []),
    ],
  };

  const caliberAgg = new Map<string, { code: string; label: string; quantitySold: number; revenue: number }>();
  for (const item of filteredEggSaleItems) {
    const info = classifyNtc1240Caliber(item.size);
    const prev = caliberAgg.get(info.code) || { code: info.code, label: info.label, quantitySold: 0, revenue: 0 };
    prev.quantitySold += Number(item.quantity || 0);
    prev.revenue += Number(item.totalAmount || 0);
    caliberAgg.set(info.code, prev);
  }
  const caliberMargins = Array.from(caliberAgg.values())
    .map((c) => {
      const avgPrice = c.quantitySold > 0 ? c.revenue / c.quantitySold : 0;
      const allocatedCost = realCostPerEgg === null ? null : c.quantitySold * realCostPerEgg;
      const grossMargin = allocatedCost === null ? null : c.revenue - allocatedCost;
      return {
        caliber: c.code,
        ntcLabel: c.label,
        quantitySold: c.quantitySold,
        revenue: round2(c.revenue),
        avgUnitPrice: round2(avgPrice),
        unitCost: realCostPerEgg,
        unitMargin: realCostPerEgg === null ? null : round2(avgPrice - realCostPerEgg),
        grossMargin: grossMargin === null ? null : round2(grossMargin),
        marginPct: grossMargin !== null && c.revenue > 0 ? round2((grossMargin / c.revenue) * 100) : null,
      };
    })
    .sort((a, b) => b.revenue - a.revenue);

  let meatAccruedFeedCost = 0;
  for (const fc of attributedFeedConsumptions.filter(isMeatFeed)) {
    meatAccruedFeedCost += Number(fc.quantity || 0) * Number(fc.unitCost ?? fc.fallbackCost ?? 0);
  }
  let meatAccruedSupplyCost = 0;
  for (const sc of payrollSuppliesCtx.supplyConsumptions) {
    if (sc.species && ["pollo", "conejo", "cuy", "pato"].includes(sc.species)) {
      meatAccruedSupplyCost += Number(sc.quantity || 0) * Number(sc.unitCost ?? sc.fallbackCost ?? 0);
    }
  }
  let meatDirectExpenses = 0;
  for (const t of txRows) {
    if (t.type !== "egreso") continue;
    if (includeProrated && allocatedTxIds.has(t.id)) continue;
    if (speciesFilter && t.species !== speciesFilter) continue;
    if (locationIdFilter && t.locationId !== locationIdFilter) continue;
    if (batchIdFilter && t.batchId !== batchIdFilter) continue;
    const nature = classifyTransactionNature(t);
    if (nature === "capex") continue;
    if (nature === "feed_inventory_purchase" && hasFeedConsumptionBasis) continue;
    if (nature === "supply_inventory_purchase" && hasSupplyConsumptionBasis) continue;
    if (await isNonOperatingCatalogueExpense(t, expenseSource)) continue;
    if (isMeatRelatedTx(t) || (t.species && ["pollo", "pato", "conejo", "cuy"].includes(t.species))) {
      meatDirectExpenses += Number(t.amount || 0);
    }
  }
  const meatProratedShare = includeProrated
    ? allocationRows.reduce(
        (s, r) =>
          s +
          (r.allocations || [])
            .filter((a) => !speciesFilter || a.species === speciesFilter)
            .filter((a) => !locationIdFilter || a.locationId === locationIdFilter)
            .filter((a) => !batchIdFilter || a.batchId === batchIdFilter)
            .filter((a) => a.species && ["pollo", "pato", "conejo", "cuy"].includes(a.species))
            .reduce((acc, a) => acc + Number(a.amount || 0), 0),
        0,
      )
    : 0;
  const meatBreakEvenInputs = {
    directExpenses: meatDirectExpenses,
    accruedFeedCost: meatAccruedFeedCost,
    accruedSupplyCost: meatAccruedSupplyCost,
    proratedSharedCost: meatProratedShare,
    imputedOwnerLabor: meatImputedOwnerLabor + unassignedImputedOwnerLabor * meatShareOfAssets,
    depreciationCost: dedicatedMeatCapexDepr + (batchIdFilter ? 0 : sharedCapexDepr * meatShareOfAssets),
  };
  const meatLiveBreakEven = computeUnitBreakEven({ ...meatBreakEvenInputs, usefulUnits: totalLiveKg });
  const meatCarcassBreakEven = computeUnitBreakEven({ ...meatBreakEvenInputs, usefulUnits: totalCarcassKg });
  const meatPoolCost = meatCarcassBreakEven.poolCost;
  const realCostPerLiveKg = meatLiveBreakEven.costPerUnit;
  const realCostPerCarcassKg = meatCarcassBreakEven.costPerUnit;

  const filteredMeatSales = meatSaleRows.filter((m) => {
    if (speciesFilter && m.species !== speciesFilter) return false;
    if (locationIdFilter && m.locationId !== locationIdFilter) return false;
    if (batchIdFilter && m.batchId !== batchIdFilter) return false;
    return true;
  });
  const soldMeatKg = filteredMeatSales.reduce((s, m) => s + Number(m.quantityKg || 0), 0);
  const soldMeatRev = filteredMeatSales.reduce((s, m) => s + Number(m.totalAmount || 0), 0);
  const avgMeatSalePrice = soldMeatKg > 0 ? round2(soldMeatRev / soldMeatKg) : 0;
  const meatPriceBelowAvailableCost = soldMeatKg > 0 && realCostPerCarcassKg !== null
    ? avgMeatSalePrice < realCostPerCarcassKg : null;

  const totalAssetCapex = assetsSummary.totalAcquisitionCostCop;
  const totalAccruedCostWithDepr =
    totalDirectCost + totalProratedCost + totalImputedOwnerLabor + assetsSummary.periodDepreciationCop;
  const netOperatingProfit = totalDirectRevenue - totalAccruedCostWithDepr;
  const days = Math.max(
    1,
    Math.round((new Date(`${to}T12:00:00`).getTime() - new Date(`${from}T12:00:00`).getTime()) / 86400000) + 1,
  );
  const monthDays = configuredNumbers["kpi.monthly_projection_days"];
  const yearDays = configuredNumbers["kpi.annualization_days"];
  const monthlyProfit = monthDays === null ? null : (netOperatingProfit / days) * monthDays;
  const annualizedProfit = yearDays === null ? null : (netOperatingProfit / days) * yearDays;
  const roiPercent = totalAssetCapex > 0 && annualizedProfit !== null ? round2((annualizedProfit / totalAssetCapex) * 100) : null;
  const paybackMonths = totalAssetCapex > 0 && monthlyProfit !== null && monthlyProfit > 0 ? round2(totalAssetCapex / monthlyProfit) : null;

  const threeLayer = await computeThreeLayerFinancials({
    transactions: filteredTxs.map((t) => ({
      type: t.type,
      category: t.category,
      description: t.description,
      sourceType: t.sourceType,
      expenseCatalogId: t.expenseCatalogId,
      expenseFamily: t.expenseFamily,
      expenseTreatment: t.expenseTreatment,
      amount: t.amount,
      date: t.date,
    })),
    accruedFeedConsumedCostCop: totalAccruedFeedCost,
    hasFeedConsumptionRecords: hasFeedConsumptionBasis,
    accruedSupplyConsumedCostCop: payrollSuppliesCtx.accruedSupplyCostCop,
    hasSupplyConsumptionRecords: hasSupplyConsumptionBasis,
    imputedOwnerLaborCop: totalImputedOwnerLabor,
    warehouseSupplyAssetCop: supplyWarehouseSummary.totalValueCop,
    assetsSummary,
    warehouseSummary,
    biologicalSummary,
    expenseSource,
  });

  const taxAndDeductions = payrollSuppliesCtx.summarizeTaxes(filteredTxs, totalCashOutflow);

  const [marketSnap, taxSnap] = await Promise.all([
    syncMarketPricesSnapshot().catch(() => null),
    syncColombianTaxAndHolidaysSnapshot().catch(() => null),
  ]);
  const marketPayload = marketSnap?.payload;
  const taxPayload = taxSnap?.payload;
  const taxAndFinanceContext = taxPayload
    ? {
        uvtCop: taxPayload.uvtCop,
        totalRevenueUvt: taxPayload.uvtCop > 0 ? round2(totalDirectRevenue / taxPayload.uvtCop) : null,
        totalCostUvt:
          taxPayload.uvtCop > 0
            ? round2((totalDirectCost + totalProratedCost) / taxPayload.uvtCop)
            : null,
        agriculturalRetentionThresholdCop: taxPayload.retentionAgroThresholdCop,
        purchasesRetentionThresholdCop: taxPayload.retentionPurchasesThresholdCop,
        finagroReferenceRateEaPct: taxPayload.finagroIbrEaPct,
        roiAboveFinagroRate:
          roiPercent !== null ? roiPercent >= taxPayload.finagroIbrEaPct : null,
        finagroLines: taxPayload.finagroLines,
        source: taxSnap.providerName,
      }
    : null;
  const marketBenchmarks = marketPayload
    ? {
        providerName: marketSnap.providerName,
        status: marketSnap.status,
        fetchedAt: marketSnap.fetchedAt,
        regionDepartment: marketPayload.regionDepartment,
        trmCopPerUsd: marketPayload.trmCopPerUsd,
        sipsaEggAaCop: marketPayload.eggs.aaUnitCop,
        sipsaEggAaTray30Cop: marketPayload.eggs.aaTray30Cop,
        sipsaChickenKgCop: marketPayload.meat.polloCanalKgCop,
        sipsaConcentrate40KgCop: marketPayload.feed.concentrado40KgBagCop,
        eggSaleVsSipsaPct:
          avgSalePricePerEgg > 0 && marketPayload.eggs.aaUnitCop > 0
            ? round2(((avgSalePricePerEgg - marketPayload.eggs.aaUnitCop) / marketPayload.eggs.aaUnitCop) * 100)
            : null,
        meatSaleVsSipsaPct:
          avgMeatSalePrice > 0 && marketPayload.meat.polloCanalKgCop > 0
            ? round2(((avgMeatSalePrice - marketPayload.meat.polloCanalKgCop) / marketPayload.meat.polloCanalKgCop) * 100)
            : null,
        sellingEggsBelowSipsa:
          avgSalePricePerEgg > 0 && marketPayload.eggs.aaUnitCop > 0 && avgSalePricePerEgg < marketPayload.eggs.aaUnitCop * 0.9,
        sellingMeatBelowSipsa:
          avgMeatSalePrice > 0 && marketPayload.meat.polloCanalKgCop > 0 && avgMeatSalePrice < marketPayload.meat.polloCanalKgCop * 0.9,
      }
    : null;

  return {
    from,
    to,
    includeProrated,
    filters: { species: speciesFilter, locationId: locationIdFilter, batchId: batchIdFilter },
    totals: {
      directRevenue: round2(totalDirectRevenue),
      directCost: round2(totalDirectCost),
      proratedCost: round2(totalProratedCost),
      imputedOwnerLaborCost: round2(totalImputedOwnerLabor),
      supplyCost: round2(payrollSuppliesCtx.accruedSupplyCostCop),
      depreciationCost: round2(assetsSummary.periodDepreciationCop),
      totalCost: round2(totalAccruedCostWithDepr),
      netProfit: round2(netOperatingProfit),
      unallocatedSharedCost: round2(unallocatedSharedCost),
      cashOutflows: round2(totalCashOutflow),
      cashNetFlow: round2(totalDirectRevenue - totalCashOutflow),
      capexExcluded: round2(capexExcluded),
      feedPurchasesExcluded: round2(feedPurchasesExcluded),
      supplyPurchasesExcluded: round2(supplyPurchasesExcluded),
      nonOperatingExcluded: round2(nonOperatingExcluded),
    },
    expensesByFamily: Array.from(expensesByFamilyMap.values())
      .map((f) => ({
        family: f.family,
        treatment: f.treatment,
        isOpex: f.isOpex,
        total: round2(f.total),
        count: f.count,
        conceptsCount: f.conceptSet.size,
      }))
      .sort((a, b) => b.total - a.total),
    expensesByTreatment: Array.from(expensesByTreatmentMap.values())
      .map((tr) => ({ ...tr, total: round2(tr.total) }))
      .sort((a, b) => b.total - a.total),
    threeLayer,
    biologicalPortfolio: biologicalSummary,
    biologicalAlerts: biologicalSummary.alerts,
    assetsDepreciation: assetsSummary,
    warehouseFeed: warehouseSummary,
    warehouseSupply: supplyWarehouseSummary,
    taxAndDeductions,
    lifecycleMode: biologicalSummary.lifecycleMode,
    lifecycleLabel: biologicalSummary.lifecycleLabel,
    lifecycleDescription: biologicalSummary.lifecycleDescription,
    bySpecies: formatRows(bySpeciesMap),
    byLocation: formatRows(byLocationMap),
    unitEconomics: {
      eggs: {
        totalEggsCollected,
        netSaleableEggs,
        soldEggs: totalEggSoldQty,
        destinations: eggPeriodEconomic.destinations,
        poolCost: round2(eggProductionPoolCost),
        realCostPerEgg,
        realCostPerTray30,
        avgSalePricePerEgg,
        breakevenPricePerEgg: realCostPerEgg,
        breakevenAlert: eggSalesMargin !== null && eggSalesMargin.unitMargin < 0,
        priceBelowAvailableCost: eggSalesMargin === null ? null : eggSalesMargin.unitMargin < 0,
        costCoverage: eggCostCoverage,
        productionEconomic: eggPeriodEconomic,
        saleMargin: eggSalesMargin,
        marginPerTray30: eggSalesMargin ? round2(eggSalesMargin.unitMargin * 30) : null,
      },
      caliberMargins,
      meat: {
        totalLiveKg: round2(totalLiveKg),
        totalCarcassKg: round2(totalCarcassKg),
        soldMeatKg: round2(soldMeatKg),
        poolCost: round2(meatPoolCost),
        realCostPerLiveKg,
        realCostPerCarcassKg,
        avgSalePricePerKg: avgMeatSalePrice,
        breakevenPricePerCarcassKg: realCostPerCarcassKg,
        breakevenAlert: meatPriceBelowAvailableCost === true,
        costQuality: realCostPerCarcassKg === null ? "unavailable" : "partial",
        priceBelowAvailableCost: meatPriceBelowAvailableCost,
        limitations: ["Costos registrados/asignados; no es costo completo ni confirma punto de equilibrio."],
      },
    },
    pendingValuation: {
      assetIds: assetsSummary.pendingAssetIds,
      sharedCostsUnassignedCop: round2((sharedCapexDepr + unassignedImputedOwnerLabor) *
        Math.max(0, 1 - layerShareOfAssets - meatShareOfAssets)),
    },
    capexRoi: {
      totalAssetCapex: round2(totalAssetCapex),
      activeAssetsCount: bioCtx.assets.length,
      monthlyProjectedProfit: monthlyProfit === null ? null : round2(monthlyProfit),
      annualizedProfit: annualizedProfit === null ? null : round2(annualizedProfit),
      roiPercent,
      paybackMonths,
      capexRecoveryPct: assetsSummary.capexRecoveryPct,
      periodDepreciationCop: assetsSummary.periodDepreciationCop,
      netBookValueCop: assetsSummary.netBookValueCop,
    },
    marketBenchmarks,
    taxAndFinanceContext,
    proratedRulesCount: allocationRows.length,
  };
}

