import { ApiHttpError } from "@/lib/api-handler";

export function parseOptionalMeasuredWeight(value: unknown, label: string, grams = false) {
  if (value === undefined) return undefined;
  if (value === null || value === "") return null;
  const numeric = Number(value);
  const precision = grams ? 2 : 3;
  const minimum = 10 ** -precision;
  const maximum = grams ? 99999.99 : 999999999.999;
  if ((typeof value !== "number" && typeof value !== "string") ||
      !Number.isFinite(numeric) || numeric < minimum || numeric > maximum) {
    throw new ApiHttpError(400, `${label} debe ser un peso positivo válido`);
  }
  return numeric.toFixed(precision);
}
