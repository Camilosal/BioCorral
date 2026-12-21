/** Punto de equilibrio unitario (fórmula FIN-05/FIN-06). Única fuente para la app y la calculadora pública. */
export type PoolComponentKey =
  | "directExpenses"
  | "accruedFeedCost"
  | "accruedSupplyCost"
  | "proratedSharedCost"
  | "imputedOwnerLabor"
  | "depreciationCost";

export interface UnitBreakEvenInputs {
  directExpenses: number;
  accruedFeedCost: number;
  accruedSupplyCost: number;
  proratedSharedCost: number;
  imputedOwnerLabor: number;
  depreciationCost: number;
  usefulUnits: number;
  soldUnits?: number;
  soldRevenue?: number;
}

export interface PoolBreakdownEntry {
  key: PoolComponentKey;
  amount: number;
  sharePct: number;
}

export interface UnitBreakEvenResult {
  poolCost: number;
  costPerUnit: number | null;
  costPerTray30: number | null;
  breakEvenPrice: number | null;
  avgSalePrice: number | null;
  unitMargin: number | null;
  marginPerTray30: number | null;
  belowBreakEven: boolean | null;
  poolBreakdown: PoolBreakdownEntry[];
}

const round2 = (n: number) => Number((Number.isFinite(n) ? n : 0).toFixed(2));
const finite = (n: number) => (Number.isFinite(n) ? n : 0);

const COMPONENT_KEYS: PoolComponentKey[] = [
  "directExpenses",
  "accruedFeedCost",
  "accruedSupplyCost",
  "proratedSharedCost",
  "imputedOwnerLabor",
  "depreciationCost",
];

export function computeUnitBreakEven(input: UnitBreakEvenInputs): UnitBreakEvenResult {
  const parts = COMPONENT_KEYS.map((key) => ({ key, amount: finite(input[key]) }));
  const poolRaw = parts.reduce((sum, p) => sum + p.amount, 0);
  const poolCost = round2(poolRaw);
  const usefulUnits = finite(input.usefulUnits);
  const costPerUnit = usefulUnits > 0 && poolRaw > 0 ? round2(poolRaw / usefulUnits) : null;
  const costPerTray30 = costPerUnit === null ? null : round2(costPerUnit * 30);
  const soldUnits = finite(input.soldUnits ?? 0);
  const soldRevenue = finite(input.soldRevenue ?? 0);
  const unitMargin =
    costPerUnit !== null && soldUnits > 0 ? round2(soldRevenue / soldUnits - costPerUnit) : null;
  return {
    poolCost,
    costPerUnit,
    costPerTray30,
    breakEvenPrice: costPerUnit,
    avgSalePrice: soldUnits > 0 ? round2(soldRevenue / soldUnits) : null,
    unitMargin,
    marginPerTray30: unitMargin === null ? null : round2(unitMargin * 30),
    belowBreakEven: unitMargin === null ? null : unitMargin < 0,
    poolBreakdown: parts.map((p) => ({
      key: p.key,
      amount: round2(p.amount),
      sharePct: poolRaw > 0 ? round2((p.amount / poolRaw) * 100) : 0,
    })),
  };
}
