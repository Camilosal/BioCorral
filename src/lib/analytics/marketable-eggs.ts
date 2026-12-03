export function marketableCollectedEggs(row: {
  totalCollected: number;
  broken: number;
  discarded: number;
  forIncubation: number;
  quantityAutoconsumo: number;
}) {
  return Math.max(0, row.totalCollected - row.broken - row.discarded - row.forIncubation - row.quantityAutoconsumo);
}
