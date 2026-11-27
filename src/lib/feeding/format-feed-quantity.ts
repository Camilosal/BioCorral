const feedQuantityFormatter = new Intl.NumberFormat("es-CO", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 5,
});

export function formatFeedQuantity(value: number | string | null | undefined): string {
  const quantity = Number(value);
  return feedQuantityFormatter.format(Number.isFinite(quantity) ? quantity : 0);
}
