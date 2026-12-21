import { addDaysIso } from "@/lib/date-validation";

/** Redondea a 5 decimales (precisión de inventario) eliminando ruido de coma flotante. */
function roundTo5Decimals(value: number): number {
  return Math.round(value * 1e5) / 1e5;
}

/** Total consumido por alimento a partir de los movimientos planificados (unidades de la ficha). */
export function computeConsumptionTotals(
  movements: ReadonlyArray<{ feedId: string; quantity: string }>,
): Record<string, number> {
  const totals: Record<string, number> = {};
  for (const movement of movements) {
    const quantity = Number(movement.quantity);
    if (!Number.isFinite(quantity) || quantity <= 0) continue;
    totals[movement.feedId] = roundTo5Decimals((totals[movement.feedId] ?? 0) + quantity);
  }
  return totals;
}

/** Descuenta el consumo del stock sin piso: el resultado puede quedar negativo (deuda de alimento). */
export function deductStockWithoutFloor(currentStock: number, consumed: number): string {
  return (currentStock - consumed).toFixed(5);
}

/** Primer día pendiente del catchup: el día posterior al último procesado, o la fecha de referencia si no hay histórico. */
export function nextCatchupStart(lastProcessedDate: string | null, asOfStr: string): string {
  return lastProcessedDate ? addDaysIso(lastProcessedDate, 1) : asOfStr;
}