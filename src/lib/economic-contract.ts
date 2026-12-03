/** Economic values describe the inputs used, rather than implying a complete profit. */
export type EconomicQuality = "complete" | "partial" | "estimated" | "unavailable";

export interface EggEconomicContract {
  unit: "COP";
  period: string;
  productionUnit: "huevos";
  destinations: { useful: number; household: number; saleable: number; pending: number };
  price: { amount: number | null; unit: "COP/huevo"; source: "referencia" | "sin_precio" };
  values: { saleable: number | null; householdSubstitution: number | null };
  feedCost: { amount: number | null; source: FeedCostContract["source"]; quality: EconomicQuality };
  partialFeedMargin: number | null;
}

export function buildEggEconomicContract(input: {
  date: string;
  useful: number;
  household: number;
  saleable: number;
  referencePrice: number | null;
  feedCost: number | null;
  feedCostQuality?: EconomicQuality;
  feedCostSource?: FeedCostContract["source"];
}): EggEconomicContract {
  const useful = Math.max(0, Math.floor(input.useful));
  const household = Math.min(useful, Math.max(0, Math.floor(input.household)));
  const saleable = Math.min(useful - household, Math.max(0, Math.floor(input.saleable)));
  const pending = useful - household - saleable;
  const price = input.referencePrice !== null && Number.isFinite(input.referencePrice) && input.referencePrice > 0
    ? input.referencePrice : null;
  const cost = input.feedCost !== null && Number.isFinite(input.feedCost) && input.feedCost >= 0
    ? input.feedCost : null;
  const saleableValue = price === null ? null : Math.round(saleable * price);
  return {
    unit: "COP",
    period: input.date,
    productionUnit: "huevos",
    destinations: { useful, household, saleable, pending },
    price: { amount: price, unit: "COP/huevo", source: price === null ? "sin_precio" : "referencia" },
    values: {
      saleable: saleableValue,
      householdSubstitution: price === null ? null : Math.round(household * price),
    },
    feedCost: {
      amount: cost,
      source: cost === null ? "sin_datos" : input.feedCostSource ?? "kardex",
      quality: cost === null ? "unavailable" : input.feedCostQuality ?? "partial",
    },
    partialFeedMargin: cost === null || saleableValue === null ? null : Math.round(saleableValue - cost),
  };
}

export interface FeedCostContract {
  unit: "COP";
  scope: "alimentacion";
  period: { from: string; through: string };
  source: "kardex" | "kardex_y_precio_actual" | "modelo" | "sin_datos";
  quality: EconomicQuality;
  recordedMovements: number;
  historicalPricedMovements: number;
  currentPricedMovements: number;
  unpricedMovements: number;
  amount: number | null;
  perEgg: number | null;
  perEggUnit: "COP/huevo";
  perEggBasis: "huevos_utiles";
  limitations: string[];
  unattributedMovements: number;
  unconvertedMovements: number;
  coverageLimited: boolean;
  reconciliation: FeedReconciliationStatus;
}

export function buildFeedCostContract(input: {
  from: string;
  through: string;
  usefulEggs: number;
  movements: Array<{ quantity: number | string; unitCost: number | string | null; fallbackCost: number | string | null }>;
  modelCost: number | null;
  reconciliation?: FeedReconciliationStatus;
  unattributedMovements?: number;
  unconvertedMovements?: number;
  coverageLimited?: boolean;
}): FeedCostContract {
  let amount = 0, historical = 0, current = 0, missing = 0;
  const unattributed = Math.max(0, Math.floor(input.unattributedMovements ?? 0));
  const unconverted = Math.max(0, Math.floor(input.unconvertedMovements ?? 0));
  const coverageLimited = Boolean(input.coverageLimited);
  for (const row of input.movements) {
    const quantity = Number(row.quantity);
    const historicPrice = row.unitCost === null ? NaN : Number(row.unitCost);
    const currentPrice = row.fallbackCost === null ? NaN : Number(row.fallbackCost);
    if (!Number.isFinite(quantity) || quantity <= 0) { missing++; continue; }
    if (row.unitCost !== null && Number.isFinite(historicPrice) && historicPrice > 0) {
      historical++; amount += quantity * historicPrice;
    } else if (row.fallbackCost !== null && Number.isFinite(currentPrice) && currentPrice > 0) {
      current++; amount += quantity * currentPrice;
    } else {
      missing++;
    }
  }
  const hasMovements = input.movements.length > 0;
  const model = input.modelCost !== null && Number.isFinite(input.modelCost) && input.modelCost > 0
    ? input.modelCost : null;
  const value = hasMovements ? (historical + current > 0 ? amount : null) : model;
  const source = !hasMovements ? (model === null ? "sin_datos" : "modelo")
    : current > 0 ? "kardex_y_precio_actual" : historical > 0 ? "kardex" : "sin_datos";
  const reconciliation = input.reconciliation ?? summarizeFeedReconciliation({
    from: input.from, through: input.through, closures: [],
  });
  const hasCoverageGaps = missing > 0 || unattributed > 0 || unconverted > 0
    || coverageLimited || reconciliation.state !== "conciliado";
  const quality: EconomicQuality = value === null ? "unavailable"
    : hasCoverageGaps && hasMovements ? "partial"
    : !hasMovements || current > 0 ? "estimated"
    : "complete";
  return {
    unit: "COP", scope: "alimentacion",
    period: { from: input.from, through: input.through }, source, quality,
    recordedMovements: input.movements.length,
    historicalPricedMovements: historical, currentPricedMovements: current, unpricedMovements: missing,
    unattributedMovements: unattributed, unconvertedMovements: unconverted, coverageLimited,
    amount: value === null ? null : Number(value.toFixed(2)),
    perEgg: value !== null && input.usefulEggs > 0 ? Number((value / input.usefulEggs).toFixed(2)) : null,
    perEggUnit: "COP/huevo",
    perEggBasis: "huevos_utiles",
    reconciliation,
    limitations: [
      "Solo incluye alimentación; no es costo total ni confirma punto de equilibrio.",
      "La cobertura se refiere a movimientos registrados, no prueba que se haya registrado todo el consumo.",
      ...(reconciliation.state === "sin_cobertura" ? ["No hay cierres diarios R4 con conciliación para el período."] : []),
      ...(reconciliation.state === "parcial" ? ["La conciliación R4 cubre solo parte de los días del período."] : []),
      ...(reconciliation.state === "diferencias" ? ["R4 registra diferencias operativas de alimentación en el período."] : []),
      ...(missing > 0 ? ["Hay movimientos sin precio."] : []),
      ...(current > 0 ? ["Algunos movimientos usan precio actual, no histórico."] : []),
      ...(unattributed > 0 ? ["Hay movimientos sin atribución al alcance consultado."] : []),
      ...(unconverted > 0 ? ["Hay unidades no convertibles a kg; no se suman al volumen másico."] : []),
      ...(coverageLimited ? ["La consulta de movimientos tiene un límite de filas y puede estar truncada."] : []),
      ...(!hasMovements && model !== null ? ["Se utilizó un modelo biológico de referencia."] : []),
    ],
  };
}

export interface FeedReconciliationStatus {
  state: "sin_cobertura" | "parcial" | "conciliado" | "diferencias";
  periodDays: number;
  closedDaysWithSnapshot: number;
  daysWithDifferences: number;
}

/** Closure snapshots describe reconciliation at the time each day was closed. */
export function summarizeFeedReconciliation(input: {
  from: string;
  through: string;
  closures: Array<{ closureDate: string; status: string; summarySnapshot: unknown }>;
}): FeedReconciliationStatus {
  const from = Date.parse(input.from + "T00:00:00Z");
  const through = Date.parse(input.through + "T00:00:00Z");
  const periodDays = Number.isFinite(from) && Number.isFinite(through) && through >= from
    ? Math.round((through - from) / 86400000) + 1 : 0;
  const seen = new Set<string>();
  let closedDaysWithSnapshot = 0, daysWithDifferences = 0;
  for (const row of input.closures) {
    if (row.status !== "cerrado" || row.closureDate < input.from || row.closureDate > input.through || seen.has(row.closureDate)) continue;
    const snapshot = row.summarySnapshot;
    if (!snapshot || typeof snapshot !== "object") continue;
    const rec = (snapshot as Record<string, unknown>).reconciliation;
    if (!rec || typeof rec !== "object") continue;
    const record = rec as Record<string, unknown>;
    const entries = record.differences;
    if (record.date !== row.closureDate || !["clean", "discrepancies"].includes(String(record.status)) || !Array.isArray(entries)) continue;
    seen.add(row.closureDate);
    closedDaysWithSnapshot++;
    if (entries.some((v) => v && typeof v === "object" && (v as Record<string, unknown>).domain === "alimentacion")) daysWithDifferences++;
  }
  return {
    state: daysWithDifferences > 0 ? "diferencias"
      : closedDaysWithSnapshot === 0 ? "sin_cobertura"
      : closedDaysWithSnapshot < periodDays ? "parcial" : "conciliado",
    periodDays, closedDaysWithSnapshot, daysWithDifferences,
  };
}

export interface SaleEconomicContract {
  unit: "COP";
  period: string;
  quantity: number;
  quantityUnit: string;
  revenue: number;
  unitCost: number;
  unitCostUnit: string;
  costSource: "informado" | "registrado_asignado" | "estimado_asignado" | "parametrico";
  quality: "partial" | "estimated";
  totalMargin: number;
  unitMargin: number;
  limitations: string[];
}

export function buildSaleEconomicContract(input: {
  date: string; quantity: number; quantityUnit: string; revenue: number;
  providedUnitCost?: number;
  providedCostSource?: "informado" | "registrado_asignado" | "estimado_asignado";
  providedQuality?: "partial" | "estimated";
  defaultUnitCost: number;
}): SaleEconomicContract {
  const provided = typeof input.providedUnitCost === "number"
    && Number.isFinite(input.providedUnitCost) && input.providedUnitCost > 0;
  const cost = provided ? input.providedUnitCost! : Math.max(0, input.defaultUnitCost);
  const unitMargin = input.quantity > 0 ? input.revenue / input.quantity - cost : 0;
  return {
    unit: "COP", period: input.date, quantity: input.quantity, quantityUnit: input.quantityUnit,
    revenue: Math.round(input.revenue), unitCost: cost, unitCostUnit: "COP/" + input.quantityUnit,
    costSource: provided ? input.providedCostSource ?? "informado" : "parametrico",
    quality: provided ? input.providedQuality ?? (input.providedCostSource === "estimado_asignado" ? "estimated" : "partial") : "estimated",
    totalMargin: Math.round(input.revenue - cost * input.quantity),
    unitMargin: Number(unitMargin.toFixed(2)),
    limitations: ["El resultado usa un costo unitario parcial o de referencia y no demuestra utilidad neta ni punto de equilibrio."],
  };
}

/** Aggregate the same egg contract used by each capture; unknown prices stay unknown. */
export function buildEggPeriodContract(input: {
  from: string;
  through: string;
  records: Array<{
    date: string; totalCollected: number; broken: number; discarded: number; forIncubation: number;
    quantityAutoconsumo: number; quantityExcedente: number; referenceUnitPrice: string | number | null;
  }>;
  feedCost: FeedCostContract;
}) {
  let useful = 0, household = 0, saleable = 0, pending = 0;
  let saleableValue = 0, householdValue = 0, unpricedSaleable = 0, unpricedHousehold = 0;
  let pricedSaleable = 0, pricedHousehold = 0;
  for (const row of input.records) {
    const contract = buildEggEconomicContract({
      date: row.date,
      useful: Math.max(0, row.totalCollected - row.broken - row.discarded - row.forIncubation),
      household: row.quantityAutoconsumo, saleable: row.quantityExcedente,
      referencePrice: row.referenceUnitPrice === null ? null : Number(row.referenceUnitPrice),
      feedCost: null,
    });
    useful += contract.destinations.useful;
    household += contract.destinations.household;
    saleable += contract.destinations.saleable;
    pending += contract.destinations.pending;
    if (contract.values.saleable === null) unpricedSaleable += contract.destinations.saleable;
    else { saleableValue += contract.values.saleable; pricedSaleable += contract.destinations.saleable; }
    if (contract.values.householdSubstitution === null) unpricedHousehold += contract.destinations.household;
    else { householdValue += contract.values.householdSubstitution; pricedHousehold += contract.destinations.household; }
  }
  const resolvedSaleable = unpricedSaleable ? null : saleableValue;
  const resolvedHousehold = unpricedHousehold ? null : householdValue;
  const scopedFeedCost: FeedCostContract = {
    ...input.feedCost,
    perEgg: input.feedCost.amount !== null && useful > 0
      ? Number((input.feedCost.amount / useful).toFixed(2)) : null,
  };
  return {
    unit: "COP" as const, period: { from: input.from, through: input.through },
    productionUnit: "huevos" as const,
    destinations: { useful, household, saleable, pending },
    priceSource: "precios_referencia_registrados" as const,
    pricing: {
      unit: "COP/huevo" as const,
      source: pricedSaleable + pricedHousehold > 0 ? "referencias_registradas" as const : "sin_precio" as const,
      quality: unpricedSaleable + unpricedHousehold > 0
        ? pricedSaleable + pricedHousehold > 0 ? "partial" as const : "unavailable" as const
        : "complete" as const,
      pricedSaleableEggs: pricedSaleable, unpricedSaleableEggs: unpricedSaleable,
      pricedHouseholdEggs: pricedHousehold, unpricedHouseholdEggs: unpricedHousehold,
    },
    values: { saleable: resolvedSaleable, householdSubstitution: resolvedHousehold,
      unpricedSaleable, unpricedHousehold },
    feedCost: scopedFeedCost,
    partialFeedMargin: resolvedSaleable === null || scopedFeedCost.amount === null
      ? null : Number((resolvedSaleable - scopedFeedCost.amount).toFixed(2)),
  };
}
