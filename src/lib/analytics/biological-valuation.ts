import { LAYING_AGE_KEYS, VALUATION_CYCLE_KEYS, VALUATION_SETTINGS } from "@/lib/configuration/valuation-settings";
import { getStandardCurve, interpolateStandard } from "@/lib/standard-curves";
import { calibrateTargetForEnvironment, ENVIRONMENT_CURVE_SETTING_KEYS } from "@/lib/zootechnics";
import {
  CAPEX_CLASSIFICATION_LABELS,
  resolveCapexClassificationFrom,
  type CapexCatalogSource,
} from "@/lib/finance/standard-capex-catalog";
import {
  inferAccountingNature,
  resolveExpenseClassificationFrom,
  type ExpenseCatalogSource,
} from "@/lib/finance/standard-expense-catalog";
import { loadCapexCatalog, loadExpenseCatalog } from "@/lib/finance/concepts-db";

export type SpeciesCode = "pollo" | "gallina" | "codorniz" | "pato" | "conejo" | "cuy";

export type TransactionNature =
  | "operating_income"
  | "capex"
  | "feed_inventory_purchase"
  | "supply_inventory_purchase"
  | "biological_stock_acquisition"
  | "operating_expense";

export type FarmLifecycleMode =
  | "pausa_sanitaria"
  | "cria_levante"
  | "produccion_plena"
  | "mixto"
  | "sin_poblacion";

export interface BiologicalAlert {
  id: string;
  species: string;
  entityName: string;
  severity: "info" | "warning" | "critical";
  title: string;
  detail: string;
  recommendedAction: string;
}

export interface AssetDepreciationRow {
  id: string;
  code: string;
  name: string;
  category: string;
  capexCatalogId?: string | null;
  capexFamily?: string | null;
  capexSubfamily?: string | null;
  capexClassification?: string;
  capexDestination?: string;
  capexDriver?: string;
  acquisitionCostCop: number;
  residualValueCop: number;
  depreciationBasis: "meses" | "ciclos";
  usefulLifeCount: number;
  periodDepreciationCop: number;
  accumulatedDepreciationCop: number;
  netBookValueCop: number;
  recoveryPct: number;
}

export interface CapexGroupSummaryRow {
  key: string;
  label: string;
  count: number;
  acquisitionCostCop: number;
  depreciableCop: number;
  periodDepreciationCop: number;
  accumulatedDepreciationCop: number;
  netBookValueCop: number;
}

export interface AssetsDepreciationSummary {
  pendingAssetIds: string[];
  totalAcquisitionCostCop: number;
  totalDepreciableCop: number;
  periodDepreciationCop: number;
  accumulatedDepreciationCop: number;
  netBookValueCop: number;
  capexRecoveryPct: number;
  activeAssetCount: number;
  breakdown: AssetDepreciationRow[];
  byFamily?: CapexGroupSummaryRow[];
  bySubfamily?: CapexGroupSummaryRow[];
  byClassification?: CapexGroupSummaryRow[];
  byDestination?: CapexGroupSummaryRow[];
}

export interface FeedWarehouseSummary {
  totalValueCop: number;
  totalKg: number;
  bultos40Kg: number;
  lowStockCount: number;
  items: {
    id: string;
    name: string;
    currentKg: number;
    unitCostCop: number;
    valueCop: number;
    belowReorder: boolean;
  }[];
}

export interface BiologicalUnitValuation {
  id: string;
  source: "broiler_batch" | "flock";
  name: string;
  species: string;
  purpose: "engorde_carne" | "postura_huevo" | "doble_proposito" | "pie_cria";
  animalCount: number;
  ageDays: number;
  ageWeeks: number;
  valuationStage:
    | "pendiente_configuracion"
    | "crecimiento_inicial"
    | "desarrollo_comercial"
    | "levante_prepostura"
    | "postura_activa"
    | "reproductor_base"
    | "listo_beneficio";
  valuationStageLabel: string;
  investedBaseCop: number;
  biologicalValueCop: number;
  unrealizedBiologicalGainCop: number;
  projectedHarvestValueCop: number;
  environmentFactor: number;
  environmentNotes: string[];
  avgWeightKg: number | null;
  targetWeightKg: number | null;
  weightDeviationPct: number | null;
}

export interface BiologicalPortfolioSummary {
  totalAliveAnimals: number;
  totalBiologicalValueCop: number;
  totalInvestedBaseCop: number;
  unrealizedBiologicalGainCop: number;
  projectedHarvestValueCop: number;
  meatBiologicalValueCop: number;
  layerCapitalValueCop: number;
  breederCapitalValueCop: number;
  lifecycleMode: FarmLifecycleMode;
  lifecycleLabel: string;
  lifecycleDescription: string;
  activeSanitaryPauseLocations: { id: string; name: string; sanitaryEmptyUntil: string }[];
  units: BiologicalUnitValuation[];
  alerts: BiologicalAlert[];
  bySpecies: Record<
    string,
    {
      species: string;
      animalCount: number;
      biologicalValueCop: number;
      investedBaseCop: number;
      unrealizedGainCop: number;
    }
  >;
}

export interface ThreeLayerFinancialSummary {
  // 1. Liquidez / Caja bruta
  cashInflowsCop: number;
  cashOutflowsCop: number;
  cashNetFlowCop: number;
  capexCashOutflowCop: number;
  feedPurchaseCashOutflowCop: number;
  supplyPurchaseCashOutflowCop?: number;
  biologicalPurchaseCashOutflowCop: number;
  directOperatingCashOutflowCop: number;
  nonOperatingCashOutflowCop?: number;
  // 2. Resultado Operativo Devengado (lo justo del periodo)
  operatingIncomeCop: number;
  accruedFeedCostCop: number;
  accruedSupplyCostCop?: number;
  imputedOwnerLaborCop?: number;
  periodDepreciationCop: number;
  accruedOperatingExpenseCop: number;
  operatingNetProfitCop: number;
  operatingMarginPct: number;
  // 3. Patrimonio Productivo (Activos en granja)
  warehouseFeedAssetCop: number;
  warehouseSupplyAssetCop?: number;
  netEquipmentBookValueCop: number;
  biologicalPortfolioValueCop: number;
  totalProductiveWealthCop: number;
  wealthChangeAfterCashCop: number;
  usedFeedConsumptionBasis: boolean;
  usedSupplyConsumptionBasis?: boolean;
}

export interface TransactionLike {
  type: string;
  category?: string | null;
  description?: string | null;
  sourceType?: string | null;
  expenseCatalogId?: string | null;
  expenseFamily?: string | null;
  expenseTreatment?: string | null;
  amount: string | number;
  date?: string | null;
}

export interface AssetLike {
  id: string;
  code: string;
  name: string;
  category: string;
  status: string;
  capexCatalogId?: string | null;
  capexFamily?: string | null;
  capexSubfamily?: string | null;
  capexClassification?: string | null;
  capexDestination?: string | null;
  capexDriver?: string | null;
  acquisitionDate?: string | null;
  acquisitionCost: string | number;
  usefulLifeMonths?: number | null;
  usefulLifeCycles?: number | null;
  residualValue?: string | number | null;
  depreciationBasis?: string | null;
}

export interface FeedInventoryLike {
  id: string;
  name: string;
  currentKg: string | number;
  unitCost: string | number;
  reorderLevelKg?: string | number | null;
}

export interface LocationLike {
  id: string;
  name: string;
  altitudeMeters?: number | null;
  floorType?: string | null;
  sanitaryEmptyUntil?: string | null;
}

export interface BroilerBatchLike {
  id: string;
  batchCode: string;
  species?: string | null;
  breed?: string | null;
  initialCount: number;
  currentCount: number;
  avgWeightG?: string | number | null;
  chickCostTotal?: string | number | null;
  startDate?: string | null;
  targetAgeDays?: number | null;
  targetWeightG?: number | null;
  status: string;
  locationId?: string | null;
  observedFcr?: number | null;
  uniformityCvPct?: number | null;
}

export interface FlockLike {
  id: string;
  name: string;
  species?: string | null;
  breed?: string | null;
  purpose?: string | null;
  initialCount: number;
  currentCount: number;
  acquisitionCost?: string | number | null;
  ageWeeks?: number | null;
  entryDate?: string | null;
  status: string;
  locationId?: string | null;
  latestAvgWeightG?: number | null;
  latestCvPct?: number | null;
  observedFcr?: number | null;
}

function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

function diffDaysInclusive(startStr: string, endStr: string): number {
  const s = new Date(`${startStr.slice(0, 10)}T00:00:00Z`).getTime();
  const e = new Date(`${endStr.slice(0, 10)}T00:00:00Z`).getTime();
  if (!Number.isFinite(s) || !Number.isFinite(e) || e < s) return 0;
  return Math.floor((e - s) / 86400000) + 1;
}

function diffDaysElapsed(startStr: string, endStr: string): number {
  const s = new Date(`${startStr.slice(0, 10)}T00:00:00Z`).getTime();
  const e = new Date(`${endStr.slice(0, 10)}T00:00:00Z`).getTime();
  if (!Number.isFinite(s) || !Number.isFinite(e) || e < s) return 0;
  return Math.floor((e - s) / 86400000);
}

/**
 * Classifies a ledger transaction by economic nature so CapEx equipment and
 * feed warehouse stockpiling do not artificially crush early-stage operating profit.
 */
export function classifyTransactionNature(tx: TransactionLike): TransactionNature {
  if (tx.type === "ingreso") return "operating_income";
  return inferAccountingNature({
    category: tx.category,
    description: tx.description,
    sourceType: tx.sourceType,
    expenseFamily: tx.expenseFamily,
    expenseTreatment: tx.expenseTreatment,
  });
}

/**
 * Identifica egresos que según el Catálogo de Egresos NO entran al OPEX operativo
 * (FINANCIERO, MERMA, NO_COSTO). Resuelve contra la fuente de catálogo de BD
 * (maestro + LOC, incluyendo inactivos: la historia sigue siendo válida); los
 * bucles deben inyectar una fuente cargada una vez (`expenseSource`) para evitar
 * N queries — sin fuente se carga el catálogo de BD bajo demanda.
 */
export async function isNonOperatingCatalogueExpense(
  tx: TransactionLike,
  source?: ExpenseCatalogSource,
): Promise<boolean> {
  if (tx.type === "ingreso") return false;
  const treatment = String(tx.expenseTreatment || "").toUpperCase();
  if (treatment === "FINANCIERO" || treatment === "MERMA" || treatment === "NO_COSTO") return true;
  if (!tx.expenseFamily && !tx.expenseCatalogId && !tx.category) return false;
  const catalog = source ?? await loadExpenseCatalog(undefined, { includeInactive: true });
  const resolved = resolveExpenseClassificationFrom({
    type: tx.type,
    category: tx.category,
    expenseCatalogId: tx.expenseCatalogId,
    expenseFamily: tx.expenseFamily,
    expenseTreatment: tx.expenseTreatment,
    description: tx.description,
    sourceType: tx.sourceType,
  }, catalog);
  const t = String(resolved.expenseTreatment || "").toUpperCase();
  return t === "FINANCIERO" || t === "MERMA" || t === "NO_COSTO";
}

/**
 * Computes linear depreciation per month or cycle for active CapEx assets.
 * Resuelve la clasificación CAPEX contra la fuente de BD (maestro + LOC, incluyendo
 * inactivos); inyecta `capexSource` (cargada una vez con `loadCapexCatalog`) en bucles
 * o cálculos ya cargados — sin fuente se carga bajo demanda.
 */
export async function computeAssetsDepreciationSummary(
  assets: AssetLike[],
  options: { fromDate: string; toDate: string; operationalSettings?: BiologicalOperationSettings },
  capexSource?: CapexCatalogSource,
): Promise<AssetsDepreciationSummary> {
  const { fromDate, toDate, operationalSettings = {} } = options;
  const windowDays = Math.max(1, diffDaysInclusive(fromDate, toDate));
  const breakdown: AssetDepreciationRow[] = [];
  const pendingAssetIds: string[] = [];

  let totalAcquisitionCostCop = 0;
  let totalDepreciableCop = 0;
  let periodDepreciationCop = 0;
  let accumulatedDepreciationCop = 0;
  let netBookValueCop = 0;

  const familyMap = new Map<string, CapexGroupSummaryRow>();
  const subfamilyMap = new Map<string, CapexGroupSummaryRow>();
  const classMap = new Map<string, CapexGroupSummaryRow>();
  const destMap = new Map<string, CapexGroupSummaryRow>();

  const bumpGroup = (
    map: Map<string, CapexGroupSummaryRow>,
    key: string,
    label: string,
    cost: number,
    depreciable: number,
    periodDepr: number,
    accumDepr: number,
    bookVal: number,
  ) => {
    const entry = map.get(key) ?? {
      key,
      label,
      count: 0,
      acquisitionCostCop: 0,
      depreciableCop: 0,
      periodDepreciationCop: 0,
      accumulatedDepreciationCop: 0,
      netBookValueCop: 0,
    };
    entry.count += 1;
    entry.acquisitionCostCop = round2(entry.acquisitionCostCop + cost);
    entry.depreciableCop = round2(entry.depreciableCop + depreciable);
    entry.periodDepreciationCop = round2(entry.periodDepreciationCop + periodDepr);
    entry.accumulatedDepreciationCop = round2(entry.accumulatedDepreciationCop + accumDepr);
    entry.netBookValueCop = round2(entry.netBookValueCop + bookVal);
    map.set(key, entry);
  };

  let capexCatalog: CapexCatalogSource | null = capexSource ?? null;

  for (const asset of assets) {
    if (asset.status === "retirado") continue;
    const cost = Math.max(0, Number(asset.acquisitionCost || 0));
    if (cost <= 0) continue;

    // Exclude assets clearly acquired after the report end date
    if (asset.acquisitionDate && asset.acquisitionDate > toDate) continue;

    if (!capexCatalog) capexCatalog = await loadCapexCatalog(undefined, { includeInactive: true });
    const resolvedCapex = resolveCapexClassificationFrom({
      capexCatalogId: asset.capexCatalogId,
      capexFamily: asset.capexFamily,
      capexSubfamily: asset.capexSubfamily,
      capexClassification: asset.capexClassification,
      capexDestination: asset.capexDestination,
      capexDriver: asset.capexDriver,
      name: asset.name,
      category: asset.category,
      usefulLifeMonths: asset.usefulLifeMonths,
    }, capexCatalog);

    const capexClass = asset.capexClassification ?? resolvedCapex.capexClassification;
    const capexFamily = asset.capexFamily ?? resolvedCapex.capexFamily ?? "Sin familia CapEx";
    const capexSubfamily = asset.capexSubfamily ?? resolvedCapex.capexSubfamily ?? "General";
    const capexDest = asset.capexDestination ?? resolvedCapex.capexDestination ?? "Compartido";
    const capexDriver = asset.capexDriver ?? resolvedCapex.capexDriver ?? "según activo";
    const capexCatalogId = asset.capexCatalogId ?? resolvedCapex.capexCatalogId ?? null;

    const isZeroDepr =
      capexClass === "CAPEX_NO_DEPRECIABLE" ||
      (capexClass !== "CAPEX_DEPRECIABLE" && capexClass !== "INTANGIBLE_AMORTIZABLE") ||
      (asset.depreciationBasis !== "ciclos" && asset.usefulLifeMonths === 0);

    const basis: "meses" | "ciclos" = asset.depreciationBasis === "ciclos" ? "ciclos" : "meses";
    let residual = 0;
    let depreciable = 0;
    let usefulLifeCount = 0;
    let periodDepr = 0;
    let accruedAccum = 0;
    let bookValue = cost;
    let recoveryPct = 0;

    if (!isZeroDepr) {
      residual = Math.min(cost, Math.max(0, Number(asset.residualValue || 0)));
      depreciable = Math.max(0, cost - residual);
      const recordedLife = basis === "ciclos" ? asset.usefulLifeCycles : asset.usefulLifeMonths;
      const referenceLife = basis === "ciclos" ? operationalSettings["valuation.asset_default_life_cycles"]
        : operationalSettings["valuation.asset_default_life_months"];
      const daysPerUnit = basis === "ciclos" ? operationalSettings["valuation.asset_cycle_days"]
        : operationalSettings["kpi.monthly_projection_days"];
      usefulLifeCount = positiveNumber(recordedLife) ?? referenceLife ?? 0;
      if (daysPerUnit && usefulLifeCount > 0 && asset.acquisitionDate) {
        const dailyDepr = depreciable / (usefulLifeCount * daysPerUnit);
        const effectivePeriodStart = asset.acquisitionDate > fromDate ? asset.acquisitionDate : fromDate;
        const periodDays = Math.min(windowDays, diffDaysInclusive(effectivePeriodStart, toDate));
        const totalElapsedDays = diffDaysInclusive(asset.acquisitionDate, toDate);
        accruedAccum = Math.min(depreciable, dailyDepr * totalElapsedDays);
        const beforePeriod = Math.min(depreciable, dailyDepr * Math.max(0, totalElapsedDays - periodDays));
        periodDepr = Math.max(0, accruedAccum - beforePeriod);
        bookValue = Math.max(residual, cost - accruedAccum);
        recoveryPct = clamp((accruedAccum / cost) * 100, 0, 100);
      } else {
        pendingAssetIds.push(asset.id);
      }
    }

    totalAcquisitionCostCop += cost;
    totalDepreciableCop += depreciable;
    periodDepreciationCop += periodDepr;
    accumulatedDepreciationCop += accruedAccum;
    netBookValueCop += bookValue;

    bumpGroup(familyMap, capexFamily, capexFamily, cost, depreciable, periodDepr, accruedAccum, bookValue);
    bumpGroup(subfamilyMap, capexSubfamily, capexSubfamily, cost, depreciable, periodDepr, accruedAccum, bookValue);
    bumpGroup(
      classMap,
      capexClass,
      CAPEX_CLASSIFICATION_LABELS[capexClass as keyof typeof CAPEX_CLASSIFICATION_LABELS] ?? capexClass,
      cost,
      depreciable,
      periodDepr,
      accruedAccum,
      bookValue,
    );
    bumpGroup(destMap, capexDest, capexDest, cost, depreciable, periodDepr, accruedAccum, bookValue);

    breakdown.push({
      id: asset.id,
      code: asset.code,
      name: asset.name,
      category: asset.category,
      capexCatalogId,
      capexFamily,
      capexSubfamily,
      capexClassification: capexClass,
      capexDestination: capexDest,
      capexDriver,
      acquisitionCostCop: round2(cost),
      residualValueCop: round2(residual),
      depreciationBasis: basis,
      usefulLifeCount,
      periodDepreciationCop: round2(periodDepr),
      accumulatedDepreciationCop: round2(accruedAccum),
      netBookValueCop: round2(bookValue),
      recoveryPct: round2(recoveryPct),
    });
  }

  const sortGroups = (m: Map<string, CapexGroupSummaryRow>) =>
    Array.from(m.values()).sort((a, b) => b.acquisitionCostCop - a.acquisitionCostCop);

  return {
    pendingAssetIds,
    totalAcquisitionCostCop: round2(totalAcquisitionCostCop),
    totalDepreciableCop: round2(totalDepreciableCop),
    periodDepreciationCop: round2(periodDepreciationCop),
    accumulatedDepreciationCop: round2(accumulatedDepreciationCop),
    netBookValueCop: round2(netBookValueCop),
    capexRecoveryPct:
      totalAcquisitionCostCop > 0
        ? round2((accumulatedDepreciationCop / totalAcquisitionCostCop) * 100)
        : 0,
    activeAssetCount: breakdown.length,
    breakdown,
    byFamily: sortGroups(familyMap),
    bySubfamily: sortGroups(subfamilyMap),
    byClassification: sortGroups(classMap),
    byDestination: sortGroups(destMap),
  };
}

/**
 * Values feed currently sitting in the farm warehouse as an available asset rather than a sunk expense.
 */
export function computeFeedWarehouseValuation(rows: FeedInventoryLike[]): FeedWarehouseSummary {
  let totalValueCop = 0;
  let totalKg = 0;
  let lowStockCount = 0;
  const items = rows.map((row) => {
    const currentKg = Math.max(0, Number(row.currentKg || 0));
    const unitCostCop = Math.max(0, Number(row.unitCost || 0));
    const reorderKg = Math.max(0, Number(row.reorderLevelKg || 0));
    const valueCop = round2(currentKg * unitCostCop);
    const belowReorder = reorderKg > 0 && currentKg <= reorderKg;
    if (belowReorder) lowStockCount += 1;
    totalValueCop += valueCop;
    totalKg += currentKg;
    return {
      id: row.id,
      name: row.name,
      currentKg: round2(currentKg),
      unitCostCop: round2(unitCostCop),
      valueCop,
      belowReorder,
    };
  });

  return {
    totalValueCop: round2(totalValueCop),
    totalKg: round2(totalKg),
    bultos40Kg: round2(totalKg / 40),
    lowStockCount,
    items,
  };
}

function positiveNumber(value: unknown): number | null {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : null;
}

function estimateCalibratedWeightKg(
  species: SpeciesCode,
  breed: string | null | undefined,
  weeksAlive: number | null,
  cycleWeeks: number | null,
  targetWeightKg: number | null,
  calFactor: number,
  settings: BiologicalOperationSettings,
): number | null {
  if (weeksAlive === null) return null;
  const curve = getStandardCurve(species, breed);
  if (curve?.metric === "peso" && curve.points.length > 0) {
    const first = curve.points[0];
    const last = curve.points[curve.points.length - 1];
    if (weeksAlive < first.week) {
      const minimumG = settings["valuation.early_curve_min_weight_g"];
      const minimumPct = settings["valuation.early_curve_min_pct"];
      if (minimumG == null || minimumPct == null) return null;
      return Math.max(minimumG, first.target * Math.max(minimumPct / 100, weeksAlive / first.week)) * calFactor / 1000;
    }
    const point = interpolateStandard(curve, Math.min(weeksAlive, last.week));
    return (point?.target ?? last.target) * calFactor / 1000;
  }
  if (targetWeightKg === null || cycleWeeks === null) return null;
  const minimumPct = settings["valuation.linear_growth_min_pct"];
  if (minimumPct == null) return null;
  return targetWeightKg * clamp(weeksAlive / cycleWeeks, minimumPct / 100, 1) * calFactor;
}

function meatStage(progress: number | null, settings: BiologicalOperationSettings) {
  const harvest = settings["valuation.harvest_stage_pct"];
  const commercial = settings["valuation.commercial_stage_pct"];
  if (progress === null || harvest == null || commercial == null) {
    return { stage: "pendiente_configuracion", label: "Etapa de valoración pendiente de datos maestros" } as const;
  }
  if (progress * 100 >= harvest) return { stage: "listo_beneficio", label: "Listo para beneficio" } as const;
  if (progress * 100 >= commercial) return { stage: "desarrollo_comercial", label: "Engorde comercial en pie" } as const;
  return { stage: "crecimiento_inicial", label: "Crecimiento inicial" } as const;
}

function normalizeSpeciesKey(raw?: string | null): SpeciesCode {
  const s = (raw || "gallina").toLowerCase().trim();
  if (s === "pollo" || s === "gallina" || s === "codorniz" || s === "pato" || s === "conejo" || s === "cuy") {
    return s;
  }
  return "gallina";
}

function normalizePurpose(raw?: string | null, species?: SpeciesCode): BiologicalUnitValuation["purpose"] {
  const p = (raw || "").toLowerCase().trim();
  if (p === "engorde_carne" || p === "postura_huevo" || p === "doble_proposito" || p === "pie_cria") {
    return p;
  }
  return species === "pollo" ? "engorde_carne" : "postura_huevo";
}

export const BIOLOGICAL_OPERATION_SETTINGS = [
  ...VALUATION_SETTINGS,
  "kpi.monthly_projection_days",
  ...ENVIRONMENT_CURVE_SETTING_KEYS,
  "harvest.days_pato", "harvest.days_cuy", "harvest.days_conejo",
  "alerts.duck_fcr_warning", "alerts.duck_fcr_critical", "alerts.duck_overdue_days",
  "alerts.cuy_overdue_days", "alerts.cuy_window_weight_kg", "alerts.rabbit_overdue_days",
  "alerts.biological_weight_warning_pct", "alerts.weight_deviation_pct", "alerts.biological_cv_warning_pct",
] as const;

export type BiologicalOperationSettings = Partial<Record<typeof BIOLOGICAL_OPERATION_SETTINGS[number], number | null>>;

function evaluateMeatAlerts(params: {
  id: string;
  species: SpeciesCode;
  name: string;
  daysAlive: number;
  actualWeightKg: number | null;
  weightDeviationPct: number | null;
  cvPct: number | null;
  observedFcr: number | null;
  envNotes: string[];
  settings: BiologicalOperationSettings;
}): BiologicalAlert[] {
  const alerts: BiologicalAlert[] = [];
  const { id, species, name, daysAlive, actualWeightKg, weightDeviationPct, cvPct, observedFcr, envNotes, settings } = params;

  const atLeast = (value: number | null, threshold: number | null | undefined) =>
    value !== null && threshold != null && value >= threshold;

  if (species === "pato" && (atLeast(daysAlive, settings["harvest.days_pato"]) ||
      atLeast(observedFcr, settings["alerts.duck_fcr_warning"]))) {
    alerts.push({
      id: `${id}-pato-inflection`,
      species,
      entityName: name,
      severity: atLeast(daysAlive, settings["alerts.duck_overdue_days"]) || atLeast(observedFcr, settings["alerts.duck_fcr_critical"]) ? "critical" : "warning",
      title: "Revisa la eficiencia alimenticia del lote de patos",
      detail: `El lote "${name}" alcanzó ${daysAlive} días${observedFcr ? ` con ${observedFcr.toFixed(2)} kg de alimento por kg ganado` : ""}..`,
      recommendedAction: "Programar sacrificio o venta esta semana para cuidar tu ganancia.",
    });
  }

  if (species === "cuy" && (atLeast(daysAlive, settings["harvest.days_cuy"]) ||
      atLeast(actualWeightKg, settings["alerts.cuy_window_weight_kg"]))) {
    alerts.push({
      id: `${id}-cuy-window`,
      species,
      entityName: name,
      severity: atLeast(daysAlive, settings["alerts.cuy_overdue_days"]) ? "critical" : "info",
      title: "Cuyes en ventana de salida",
      detail: `El lote "${name}" registra ${daysAlive} días${actualWeightKg ? ` (${actualWeightKg.toFixed(2)} kg promedio)` : ""}.`,
      recommendedAction: "Verifica el peso de los animales y programa la salida de los que alcanzaron la meta.",
    });
  }

  if (species === "conejo" && atLeast(daysAlive, settings["harvest.days_conejo"])) {
    alerts.push({
      id: `${id}-conejo-window`,
      species,
      entityName: name,
      severity: atLeast(daysAlive, settings["alerts.rabbit_overdue_days"]) ? "warning" : "info",
      title: "Conejos en ventana de beneficio",
      detail: `El lote "${name}" lleva ${daysAlive} días. Mantener engorde extra reduce la rentabilidad por consumo de forraje/concentrado.`,
      recommendedAction: "Evaluar peso de canal y programar despacho comercial.",
    });
  }

  if (weightDeviationPct !== null && atLeast(-weightDeviationPct, settings["alerts.biological_weight_warning_pct"])) {
    alerts.push({
      id: `${id}-weight-dev`,
      species,
      entityName: name,
      severity: atLeast(-weightDeviationPct, settings["alerts.weight_deviation_pct"]) ? "critical" : "warning",
      title: `Desviación de peso (${weightDeviationPct.toFixed(1)}% vs curva calibrada)`,
      detail: `El lote "${name}" pesa ${Math.abs(weightDeviationPct).toFixed(1)}% menos de lo esperado para su edad y altura.${envNotes.length > 0 ? ` (${envNotes[0]})` : ""}`,
      recommendedAction: "Revisar densidad, calidad de agua, temperatura de cama y gramaje diario de alimento.",
    });
  }

  if (cvPct !== null && atLeast(cvPct, settings["alerts.biological_cv_warning_pct"])) {
    alerts.push({
      id: `${id}-cv`,
      species,
      entityName: name,
      severity: "warning",
      title: `Uniformidad heterogénea (CV ${cvPct.toFixed(1)}%)`,
      detail: `Alta dispersión de pesos en "${name}". Indica competencia por comederos o subdosificación térmica.`,
      recommendedAction: "Separar por tamaños y verificar espacio lineal de comedero/bebedero.",
    });
  }

  return alerts;
}

/**
 * Evaluates live animals across flocks and meat batches using biological variability rules:
 * - Meat batches use conservative early-stage biological valuation converging to market liveweight value.
 * - Layer pullets (<18w hen, <6w quail) are valued as pre-lay productive capital (never meat).
 * - Breeding stock is valued as fixed genetic capital.
 * - Locations with active sanitaryEmptyUntil trigger pausa_sanitaria mode.
 */
export interface BiologicalMarketPrices {
  meatKgCopBySpecies?: Partial<Record<string, number>>;
  eggUnitCopBySpecies?: Partial<Record<string, number>>;
  initialUnitCostCopBySpecies?: Partial<Record<string, number>>;
  pointOfLayValueCopBySpecies?: Partial<Record<string, number>>;
  breederUnitValueCopBySpecies?: Partial<Record<string, number>>;
}

export function evaluateBiologicalPortfolio(input: {
  flocks: FlockLike[];
  broilerBatches: BroilerBatchLike[];
  locations?: LocationLike[];
  marketPrices?: BiologicalMarketPrices;
  referenceDate?: string;
  operationalSettings?: BiologicalOperationSettings;
  targetWeightKgBySpecies?: Partial<Record<string, number>>;
}): BiologicalPortfolioSummary {
  const operationalSettings = input.operationalSettings ?? {};
  const referenceDate = input.referenceDate || new Date().toISOString().slice(0, 10);
  const locationMap = new Map((input.locations || []).map((l) => [l.id, l]));

  const units: BiologicalUnitValuation[] = [];
  const alerts: BiologicalAlert[] = [];
  const addMissingMasterPriceAlert = (id: string, species: string, name: string, missing: string[]) => {
    if (missing.length === 0) return;
    alerts.push({
      id: `${id}-missing-master-price`,
      species,
      entityName: name,
      severity: "warning",
      title: `Faltan precios maestros para valorar "${name}"`,
      detail: `No hay ${missing.join(" y ")} configurado(s) en Catálogos. La valoración que requiere ese dato queda en cero o puede subestimar el activo.`,
      recommendedAction: "Completa los valores vigentes y sus unidades en Catálogos > Especies antes de usar esta valoración financiera.",
    });
  };

  for (const batch of input.broilerBatches) {
    if (batch.status !== "activo" || Number(batch.currentCount || 0) <= 0) continue;
    const species = normalizeSpeciesKey(batch.species || "pollo");
    const loc = batch.locationId ? locationMap.get(batch.locationId) : undefined;
    const cal = calibrateTargetForEnvironment(species, loc?.altitudeMeters ?? null, loc?.floorType ?? null, operationalSettings);
    const knownAge = batch.startDate ? diffDaysElapsed(batch.startDate, referenceDate) : null;
    const daysAlive = knownAge ?? 0;
    const weeksAlive = knownAge === null ? null : knownAge / 7;
    const cycleDays = positiveNumber(batch.targetAgeDays) ?? operationalSettings[VALUATION_CYCLE_KEYS[species]] ?? null;
    const cycleWeeks = cycleDays === null ? null : cycleDays / 7;
    const recordedTargetKg = positiveNumber(batch.targetWeightG);
    const targetKg = recordedTargetKg === null ? positiveNumber(input.targetWeightKgBySpecies?.[species]) : recordedTargetKg / 1000;
    const calibratedTargetWeightKg = estimateCalibratedWeightKg(species, batch.breed, weeksAlive, cycleWeeks, targetKg, cal.factor, operationalSettings);
    const observedWeightG = positiveNumber(batch.avgWeightG);
    const avgWeightKg = observedWeightG === null ? calibratedTargetWeightKg : observedWeightG / 1000;
    const weightDeviationPct = calibratedTargetWeightKg && observedWeightG !== null
      ? round2(((observedWeightG / 1000 - calibratedTargetWeightKg) / calibratedTargetWeightKg) * 100)
      : null;

    const cycleProgress = cycleDays && knownAge !== null ? clamp(knownAge / cycleDays, 0, 1) : null;
    const targetHarvestWeightKg = targetKg ?? estimateCalibratedWeightKg(species, batch.breed, cycleWeeks, cycleWeeks, null, cal.factor, operationalSettings);

    const pricePerKgLive =
      input.marketPrices?.meatKgCopBySpecies?.[species] ?? 0;

    const defaultChickUnit = input.marketPrices?.initialUnitCostCopBySpecies?.[species] ?? 0;
    addMissingMasterPriceAlert(batch.id, species, batch.batchCode, [
      ...(pricePerKgLive > 0 ? [] : ["precio maestro por kg en canal"]),
      ...(Number(batch.chickCostTotal || 0) > 0 || defaultChickUnit > 0 ? [] : ["costo inicial por animal"]),
    ]);
    const investedBaseCop =
      Number(batch.chickCostTotal || 0) > 0
        ? Number(batch.chickCostTotal)
        : batch.initialCount * defaultChickUnit;
    const chickUnit = batch.initialCount > 0 ? investedBaseCop / batch.initialCount : defaultChickUnit;

    const biologicalUnitCop = cycleProgress === null || avgWeightKg === null || pricePerKgLive <= 0
      ? chickUnit : chickUnit * (1 - cycleProgress) + avgWeightKg * pricePerKgLive;
    const biologicalValueCop = round2(batch.currentCount * biologicalUnitCop);
    const projectedHarvestValueCop = round2(batch.currentCount * (targetHarvestWeightKg ?? 0) * pricePerKgLive);
    const { stage: valuationStage, label: valuationStageLabel } = meatStage(cycleProgress, operationalSettings);

    units.push({
      id: batch.id,
      source: "broiler_batch",
      name: batch.batchCode,
      species,
      purpose: "engorde_carne",
      animalCount: batch.currentCount,
      ageDays: daysAlive,
      ageWeeks: round2(weeksAlive ?? 0),
      valuationStage,
      valuationStageLabel,
      investedBaseCop: round2(investedBaseCop),
      biologicalValueCop,
      unrealizedBiologicalGainCop: round2(biologicalValueCop - investedBaseCop),
      projectedHarvestValueCop,
      environmentFactor: cal.factor,
      environmentNotes: cal.notes,
      avgWeightKg: avgWeightKg === null ? null : round2(avgWeightKg),
      targetWeightKg: calibratedTargetWeightKg === null ? null : round2(calibratedTargetWeightKg),
      weightDeviationPct,
    });

    alerts.push(
      ...evaluateMeatAlerts({
        id: batch.id,
        species,
        name: batch.batchCode,
        daysAlive,
        actualWeightKg: observedWeightG === null ? null : observedWeightG / 1000,
        weightDeviationPct,
        cvPct: batch.uniformityCvPct ?? null,
        observedFcr: batch.observedFcr ?? null,
        envNotes: cal.notes,
        settings: operationalSettings,
      }),
    );
  }

  for (const flock of input.flocks) {
    if (flock.status !== "activo" || Number(flock.currentCount || 0) <= 0) continue;
    const species = normalizeSpeciesKey(flock.species || "gallina");
    const purpose = normalizePurpose(flock.purpose, species);
    const loc = flock.locationId ? locationMap.get(flock.locationId) : undefined;
    const cal = calibrateTargetForEnvironment(species, loc?.altitudeMeters ?? null, loc?.floorType ?? null, operationalSettings);
    const defaultChickUnit = input.marketPrices?.initialUnitCostCopBySpecies?.[species] ?? 0;

    const daysSinceEntry = flock.entryDate ? diffDaysElapsed(flock.entryDate, referenceDate) : 0;
    const ageKnown = flock.ageWeeks != null || flock.entryDate != null;
    const ageWeeks = round2((flock.ageWeeks ?? 0) + daysSinceEntry / 7);
    const ageDays = Math.round(ageWeeks * 7);
    const investedBaseCop =
      Number(flock.acquisitionCost || 0) > 0
        ? Number(flock.acquisitionCost)
        : flock.initialCount * defaultChickUnit;

    if (purpose === "postura_huevo") {
      const ageKeys = LAYING_AGE_KEYS[species as keyof typeof LAYING_AGE_KEYS];
      const pointOfLayW = ageKeys ? operationalSettings[ageKeys[0]] : null;
      const cullW = ageKeys ? operationalSettings[ageKeys[1]] : null;
      const pointOfLayUnitVal = input.marketPrices?.pointOfLayValueCopBySpecies?.[species] ?? 0;
      const startUnitCost = flock.initialCount > 0 ? investedBaseCop / flock.initialCount : defaultChickUnit;
      addMissingMasterPriceAlert(flock.id, species, flock.name, [
        ...(pointOfLayUnitVal > 0 ? [] : ["valor unitario de postura"]),
        ...(Number(flock.acquisitionCost || 0) > 0 || defaultChickUnit > 0 ? [] : ["costo inicial por animal"]),
      ]);

      let valuationStage: BiologicalUnitValuation["valuationStage"];
      let valuationStageLabel: string;
      let biologicalValueCop: number;
      let projectedHarvestValueCop: number;
      const prelayNotice = operationalSettings["valuation.prelay_notice_weeks"];
      const salvagePct = operationalSettings["valuation.lay_salvage_pct"];
      const minimumRemaining = operationalSettings["valuation.lay_min_remaining_pct"];
      const minimumHorizon = operationalSettings["valuation.lay_min_horizon_weeks"];

      if (!ageKnown || !pointOfLayW || (ageWeeks >= pointOfLayW &&
        (!cullW || cullW <= pointOfLayW || salvagePct == null || minimumRemaining == null || !minimumHorizon))) {
        valuationStage = "pendiente_configuracion";
        valuationStageLabel = "Valoración de postura pendiente de edad o datos maestros";
        biologicalValueCop = round2(flock.currentCount * startUnitCost);
        projectedHarvestValueCop = 0;
      } else if (ageWeeks < pointOfLayW) {
        const progressToLay = clamp(ageWeeks / pointOfLayW, 0, 1);
        const unitVal = startUnitCost + (Math.max(startUnitCost, pointOfLayUnitVal) - startUnitCost) * progressToLay;
        valuationStage = "levante_prepostura";
        valuationStageLabel = `Capital en levante (${Math.round(ageWeeks)}/${pointOfLayW} sem · pre-postura)`;
        biologicalValueCop = round2(flock.currentCount * unitVal);
        projectedHarvestValueCop = round2(flock.currentCount * pointOfLayUnitVal);

        if (prelayNotice != null && pointOfLayW - ageWeeks <= prelayNotice) {
          alerts.push({
            id: `${flock.id}-prelay`,
            species,
            entityName: flock.name,
            severity: "info",
            title: `Lote "${flock.name}" próximo a romper postura`,
            detail: `Con ${Math.round(ageWeeks)} semanas se acerca al inicio del ciclo productivo (${pointOfLayW} sem).`,
            recommendedAction: "Cambiar alimento a fase pre-postura, revisar el programa de iluminación y habilitar nidales.",
          });
        }
      } else {
        const remainingRatio = clamp(
          1 - (ageWeeks - pointOfLayW) / Math.max(minimumHorizon!, cullW! - pointOfLayW), minimumRemaining! / 100, 1,
        );
        const salvageFloor = pointOfLayUnitVal * salvagePct! / 100;
        const unitVal = salvageFloor + (pointOfLayUnitVal - salvageFloor) * remainingRatio;
        valuationStage = "postura_activa";
        valuationStageLabel = `Activo productor de huevo (${Math.round(ageWeeks)} sem)`;
        biologicalValueCop = round2(flock.currentCount * unitVal);
        projectedHarvestValueCop = round2(biologicalValueCop);

        if (cullW != null && ageWeeks >= cullW) {
          alerts.push({
            id: `${flock.id}-cull`,
            species,
            entityName: flock.name,
            severity: "warning",
            title: `Fin de ciclo productivo en "${flock.name}" (${Math.round(ageWeeks)} sem)`,
            detail: `Superó el horizonte económico estándar de ${cullW} semanas.`,
            recommendedAction: "Evaluar tasa de postura semanal vs consumo para programar descarte o renovación.",
          });
        }
      }

      units.push({
        id: flock.id,
        source: "flock",
        name: flock.name,
        species,
        purpose,
        animalCount: flock.currentCount,
        ageDays,
        ageWeeks,
        valuationStage,
        valuationStageLabel,
        investedBaseCop: round2(investedBaseCop),
        biologicalValueCop,
        unrealizedBiologicalGainCop: round2(biologicalValueCop - investedBaseCop),
        projectedHarvestValueCop,
        environmentFactor: cal.factor,
        environmentNotes: cal.notes,
        avgWeightKg: flock.latestAvgWeightG ? round2(flock.latestAvgWeightG / 1000) : null,
        targetWeightKg: null,
        weightDeviationPct: null,
      });
    } else if (purpose === "pie_cria") {
      const unitValue = input.marketPrices?.breederUnitValueCopBySpecies?.[species] ?? 0;
      addMissingMasterPriceAlert(flock.id, species, flock.name, [
        ...(unitValue > 0 || Number(flock.acquisitionCost || 0) > 0 ? [] : ["valor unitario de pie de cría"]),
        ...(Number(flock.acquisitionCost || 0) > 0 || defaultChickUnit > 0 ? [] : ["costo inicial por animal"]),
      ]);
      const biologicalValueCop = round2(flock.currentCount * Math.max(unitValue, flock.initialCount > 0 ? investedBaseCop / flock.initialCount : unitValue));
      units.push({
        id: flock.id,
        source: "flock",
        name: flock.name,
        species,
        purpose,
        animalCount: flock.currentCount,
        ageDays,
        ageWeeks,
        valuationStage: "reproductor_base",
        valuationStageLabel: "Pie de cría / Capital genético fijo",
        investedBaseCop: round2(investedBaseCop),
        biologicalValueCop,
        unrealizedBiologicalGainCop: round2(biologicalValueCop - investedBaseCop),
        projectedHarvestValueCop: biologicalValueCop,
        environmentFactor: cal.factor,
        environmentNotes: cal.notes,
        avgWeightKg: flock.latestAvgWeightG ? round2(flock.latestAvgWeightG / 1000) : null,
        targetWeightKg: null,
        weightDeviationPct: null,
      });
    } else {
      // engorde_carne or doble_proposito in flocks
      const cycleDays = operationalSettings[VALUATION_CYCLE_KEYS[species]] ?? null;
      const cycleWeeks = cycleDays === null ? null : cycleDays / 7;
      const configuredWeight = positiveNumber(input.targetWeightKgBySpecies?.[species]);
      const targetWeightKg = estimateCalibratedWeightKg(
        species, flock.breed, ageKnown ? ageWeeks : null, cycleWeeks, configuredWeight, cal.factor, operationalSettings,
      );
      const observedWeightG = positiveNumber(flock.latestAvgWeightG);
      const avgWeightKg = observedWeightG === null ? targetWeightKg : observedWeightG / 1000;
      const weightDeviationPct = observedWeightG !== null && targetWeightKg
        ? round2(((observedWeightG / 1000 - targetWeightKg) / targetWeightKg) * 100)
        : null;
      const cycleProgress = cycleDays && ageKnown ? clamp(ageDays / cycleDays, 0, 1) : null;
      const pricePerKgLive = input.marketPrices?.meatKgCopBySpecies?.[species] ?? 0;
      addMissingMasterPriceAlert(flock.id, species, flock.name, [
        ...(pricePerKgLive > 0 ? [] : ["precio maestro por kg en canal"]),
        ...(Number(flock.acquisitionCost || 0) > 0 || defaultChickUnit > 0 ? [] : ["costo inicial por animal"]),
      ]);
      const chickUnit = flock.initialCount > 0 ? investedBaseCop / flock.initialCount : (input.marketPrices?.initialUnitCostCopBySpecies?.[species] ?? 0);
      const bioUnit = cycleProgress === null || avgWeightKg === null || pricePerKgLive <= 0
        ? chickUnit : chickUnit * (1 - cycleProgress) + avgWeightKg * pricePerKgLive;
      const biologicalValueCop = round2(flock.currentCount * bioUnit);
      const targetHarvestKg = configuredWeight ?? estimateCalibratedWeightKg(
        species, flock.breed, cycleWeeks, cycleWeeks, null, cal.factor, operationalSettings,
      );
      const projectedHarvestValueCop = round2(flock.currentCount * (targetHarvestKg ?? 0) * pricePerKgLive);
      const { stage: valuationStage, label: valuationStageLabel } = meatStage(cycleProgress, operationalSettings);

      units.push({
        id: flock.id,
        source: "flock",
        name: flock.name,
        species,
        purpose,
        animalCount: flock.currentCount,
        ageDays,
        ageWeeks,
        valuationStage,
        valuationStageLabel,
        investedBaseCop: round2(investedBaseCop),
        biologicalValueCop,
        unrealizedBiologicalGainCop: round2(biologicalValueCop - investedBaseCop),
        projectedHarvestValueCop,
        environmentFactor: cal.factor,
        environmentNotes: cal.notes,
        avgWeightKg: avgWeightKg === null ? null : round2(avgWeightKg),
        targetWeightKg: targetWeightKg === null ? null : round2(targetWeightKg),
        weightDeviationPct,
      });

      alerts.push(
        ...evaluateMeatAlerts({
          id: flock.id,
          species,
          name: flock.name,
          daysAlive: ageDays,
          actualWeightKg: observedWeightG === null ? null : observedWeightG / 1000,
          weightDeviationPct,
          cvPct: flock.latestCvPct ?? null,
          observedFcr: flock.observedFcr ?? null,
          envNotes: cal.notes,
          settings: operationalSettings,
        }),
      );
    }
  }

  const activeSanitaryPauseLocations = (input.locations || [])
    .filter((l) => Boolean(l.sanitaryEmptyUntil && l.sanitaryEmptyUntil >= referenceDate))
    .map((l) => ({
      id: l.id,
      name: l.name,
      sanitaryEmptyUntil: l.sanitaryEmptyUntil!,
    }));

  const totalAliveAnimals = units.reduce((acc, u) => acc + u.animalCount, 0);
  const totalBiologicalValueCop = round2(units.reduce((acc, u) => acc + u.biologicalValueCop, 0));
  const totalInvestedBaseCop = round2(units.reduce((acc, u) => acc + u.investedBaseCop, 0));
  const projectedHarvestValueCop = round2(units.reduce((acc, u) => acc + u.projectedHarvestValueCop, 0));
  const meatBiologicalValueCop = round2(
    units
      .filter((u) => u.purpose === "engorde_carne" || u.purpose === "doble_proposito")
      .reduce((acc, u) => acc + u.biologicalValueCop, 0),
  );
  const layerCapitalValueCop = round2(
    units.filter((u) => u.purpose === "postura_huevo").reduce((acc, u) => acc + u.biologicalValueCop, 0),
  );
  const breederCapitalValueCop = round2(
    units.filter((u) => u.purpose === "pie_cria").reduce((acc, u) => acc + u.biologicalValueCop, 0),
  );

  let lifecycleMode: FarmLifecycleMode = "produccion_plena";
  let lifecycleLabel = "Producción Activa";
  let lifecycleDescription = "La granja tiene lotes en producción comercial o postura generando valor operativo.";

  if (totalAliveAnimals === 0 && activeSanitaryPauseLocations.length > 0) {
    lifecycleMode = "pausa_sanitaria";
    lifecycleLabel = "Vacío Sanitario (Bioseguridad ICA)";
    lifecycleDescription =
      "Las alertas de déficit productivo están en pausa mientras completas limpieza, desinfección y descanso del galpón.";
  } else if (totalAliveAnimals === 0) {
    lifecycleMode = "sin_poblacion";
    lifecycleLabel = "Sin Lotes Activos";
    lifecycleDescription = "Registra un nuevo lote de aves o ciclo de engorde para activar curvas biológicas y valoración en pie.";
  } else {
    const allPreProduction = units.every(
      (u) => u.valuationStage === "levante_prepostura" || u.valuationStage === "crecimiento_inicial",
    );
    const hasMixedStages =
      units.some((u) => u.valuationStage === "levante_prepostura" || u.valuationStage === "crecimiento_inicial") &&
      units.some((u) => u.valuationStage === "postura_activa" || u.valuationStage === "desarrollo_comercial" || u.valuationStage === "listo_beneficio");

    if (units.some((unit) => unit.valuationStage === "pendiente_configuracion")) {
      lifecycleLabel = "Valoración biológica pendiente";
      lifecycleDescription = "Hay unidades con supuestos o datos de edad pendientes. Se conserva el costo comprobado de esas unidades.";
    } else if (allPreProduction) {
      lifecycleMode = "cria_levante";
      lifecycleLabel = "Fase de Cría / Levante";
      lifecycleDescription =
        "Tus animales están en formación biológica. El costo invertido construye capital vivo antes de la primera venta.";
    } else if (hasMixedStages || new Set(units.map((u) => u.species)).size > 1) {
      lifecycleMode = "mixto";
      lifecycleLabel = "Operación Multi-Etapa";
      lifecycleDescription =
        "Combinas lotes en crecimiento con unidades en producción comercial; los KPIs separan levante de postura/cosecha.";
    }
  }

  const bySpecies: BiologicalPortfolioSummary["bySpecies"] = {};
  for (const unit of units) {
    const cur = bySpecies[unit.species] ?? {
      species: unit.species,
      animalCount: 0,
      biologicalValueCop: 0,
      investedBaseCop: 0,
      unrealizedGainCop: 0,
    };
    cur.animalCount += unit.animalCount;
    cur.biologicalValueCop = round2(cur.biologicalValueCop + unit.biologicalValueCop);
    cur.investedBaseCop = round2(cur.investedBaseCop + unit.investedBaseCop);
    cur.unrealizedGainCop = round2(cur.unrealizedGainCop + unit.unrealizedBiologicalGainCop);
    bySpecies[unit.species] = cur;
  }

  return {
    totalAliveAnimals,
    totalBiologicalValueCop,
    totalInvestedBaseCop,
    unrealizedBiologicalGainCop: round2(totalBiologicalValueCop - totalInvestedBaseCop),
    projectedHarvestValueCop,
    meatBiologicalValueCop,
    layerCapitalValueCop,
    breederCapitalValueCop,
    lifecycleMode,
    lifecycleLabel,
    lifecycleDescription,
    activeSanitaryPauseLocations,
    units,
    alerts,
    bySpecies,
  };
}

/**
 * Separates farm finances into 3 honest layers:
 * 1) Liquidez / Caja bruta (what left/entered the wallet)
 * 2) Resultado Operativo Devengado (fair operating P&L: excludes raw CapEx & unconsumed feed stock, adds CapEx depreciation)
 * 3) Patrimonio Productivo (warehouse feed + depreciated equipment NBV + live biological capital)
 */
export async function computeThreeLayerFinancials(input: {
  transactions: TransactionLike[];
  accruedFeedConsumedCostCop: number;
  hasFeedConsumptionRecords: boolean;
  accruedSupplyConsumedCostCop?: number;
  hasSupplyConsumptionRecords?: boolean;
  imputedOwnerLaborCop?: number;
  warehouseSupplyAssetCop?: number;
  assetsSummary: AssetsDepreciationSummary;
  warehouseSummary: FeedWarehouseSummary;
  biologicalSummary: BiologicalPortfolioSummary;
  /** Fuente de egresos (maestro + LOC de BD) ya cargada; sin ella se carga bajo demanda. */
  expenseSource?: ExpenseCatalogSource;
}): Promise<ThreeLayerFinancialSummary> {
  let cashInflowsCop = 0;
  let cashOutflowsCop = 0;
  let capexCashOutflowCop = 0;
  let feedPurchaseCashOutflowCop = 0;
  let supplyPurchaseCashOutflowCop = 0;
  let biologicalPurchaseCashOutflowCop = 0;
  let directOperatingCashOutflowCop = 0;
  let nonOperatingCashOutflowCop = 0;

  let expenseCatalog: ExpenseCatalogSource | null = input.expenseSource ?? null;

  for (const tx of input.transactions) {
    const amount = Math.max(0, Number(tx.amount || 0));
    const nature = classifyTransactionNature(tx);
    if (nature === "operating_income") {
      cashInflowsCop += amount;
      continue;
    }
    cashOutflowsCop += amount;
    if (nature === "capex") capexCashOutflowCop += amount;
    else if (nature === "feed_inventory_purchase") feedPurchaseCashOutflowCop += amount;
    else if (nature === "supply_inventory_purchase") supplyPurchaseCashOutflowCop += amount;
    else if (nature === "biological_stock_acquisition") biologicalPurchaseCashOutflowCop += amount;
    else {
      if (!expenseCatalog) expenseCatalog = await loadExpenseCatalog(undefined, { includeInactive: true });
      if (await isNonOperatingCatalogueExpense(tx, expenseCatalog)) nonOperatingCashOutflowCop += amount;
      else directOperatingCashOutflowCop += amount;
    }
  }

  // If the farm tracks daily consumption via feedMovements, charge consumed feed rather than upfront bulk bag purchases.
  // Otherwise fall back to feed purchases in transactions so small farms that haven't logged movements keep consistent numbers.
  const usedFeedConsumptionBasis =
    input.hasFeedConsumptionRecords || input.accruedFeedConsumedCostCop > 0;
  const accruedFeedCostCop = usedFeedConsumptionBasis
    ? input.accruedFeedConsumedCostCop
    : feedPurchaseCashOutflowCop;

  const supplyConsumed = Math.max(0, Number(input.accruedSupplyConsumedCostCop || 0));
  const usedSupplyConsumptionBasis =
    Boolean(input.hasSupplyConsumptionRecords) || supplyConsumed > 0;
  const accruedSupplyCostCop = usedSupplyConsumptionBasis
    ? supplyConsumed
    : supplyPurchaseCashOutflowCop;

  const imputedOwnerLaborCop = Math.max(0, Number(input.imputedOwnerLaborCop || 0));
  const warehouseSupplyAssetCop = Math.max(0, Number(input.warehouseSupplyAssetCop || 0));

  const accruedOperatingExpenseCop =
    directOperatingCashOutflowCop +
    accruedFeedCostCop +
    accruedSupplyCostCop +
    imputedOwnerLaborCop +
    input.assetsSummary.periodDepreciationCop;

  const operatingNetProfitCop = cashInflowsCop - accruedOperatingExpenseCop;
  const operatingMarginPct =
    cashInflowsCop > 0 ? round2((operatingNetProfitCop / cashInflowsCop) * 100) : 0;

  const totalProductiveWealthCop =
    input.warehouseSummary.totalValueCop +
    warehouseSupplyAssetCop +
    input.assetsSummary.netBookValueCop +
    input.biologicalSummary.totalBiologicalValueCop;

  const cashNetFlowCop = cashInflowsCop - cashOutflowsCop;
  const wealthChangeAfterCashCop = totalProductiveWealthCop + cashNetFlowCop;

  return {
    cashInflowsCop: round2(cashInflowsCop),
    cashOutflowsCop: round2(cashOutflowsCop),
    cashNetFlowCop: round2(cashNetFlowCop),
    capexCashOutflowCop: round2(capexCashOutflowCop),
    feedPurchaseCashOutflowCop: round2(feedPurchaseCashOutflowCop),
    supplyPurchaseCashOutflowCop: round2(supplyPurchaseCashOutflowCop),
    biologicalPurchaseCashOutflowCop: round2(biologicalPurchaseCashOutflowCop),
    directOperatingCashOutflowCop: round2(directOperatingCashOutflowCop),
    nonOperatingCashOutflowCop: round2(nonOperatingCashOutflowCop),
    operatingIncomeCop: round2(cashInflowsCop),
    accruedFeedCostCop: round2(accruedFeedCostCop),
    accruedSupplyCostCop: round2(accruedSupplyCostCop),
    imputedOwnerLaborCop: round2(imputedOwnerLaborCop),
    periodDepreciationCop: round2(input.assetsSummary.periodDepreciationCop),
    accruedOperatingExpenseCop: round2(accruedOperatingExpenseCop),
    operatingNetProfitCop: round2(operatingNetProfitCop),
    operatingMarginPct,
    warehouseFeedAssetCop: round2(input.warehouseSummary.totalValueCop),
    warehouseSupplyAssetCop: round2(warehouseSupplyAssetCop),
    netEquipmentBookValueCop: round2(input.assetsSummary.netBookValueCop),
    biologicalPortfolioValueCop: round2(input.biologicalSummary.totalBiologicalValueCop),
    totalProductiveWealthCop: round2(totalProductiveWealthCop),
    wealthChangeAfterCashCop: round2(wealthChangeAfterCashCop),
    usedFeedConsumptionBasis,
    usedSupplyConsumptionBasis,
  };
}
