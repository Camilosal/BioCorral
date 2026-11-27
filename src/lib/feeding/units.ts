/** Conversion shared by the browser, inventory and feed program.
 * "lb" retains the application's historical Colombian 0.5 kg convention.
 * Legacy "bulto"/"saco" means 40 kg; bulto_50kg specifies another size.
 */
export interface NormalizedMassResult {
  quantityKg: number | null;
  conversionFactor: number | null;
  canonicalUnit: "kg";
  isConvertible: boolean;
  source: "unit" | "configured_presentation" | "legacy_presentation" | "unavailable";
}

const factors: Readonly<Record<string, number>> = {
  kg: 1, kilogramo: 1, kilogramos: 1, kilo: 1, kilos: 1,
  g: 0.001, gr: 0.001, gramo: 0.001, gramos: 0.001,
  lb: 0.5, lbs: 0.5, libra: 0.5, libras: 0.5,
  ton: 1000, tonelada: 1000, toneladas: 1000,
};

export function normalizeFeedQuantityToKg(
  quantity: number | string,
  unit: string | null | undefined,
  presentationKg?: number | null,
): NormalizedMassResult {
  const normalized = String(unit ?? "").trim().toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const num = typeof quantity === "string" && quantity.trim() === "" ? NaN : Number(quantity);
  const presentation = /^(?:bulto|bultos|saco|sacos)(?:[_ -](\d+(?:[.,]\d+)?)\s*kg)?$/.exec(normalized);
  let factor: number | null = Object.hasOwn(factors, normalized) ? factors[normalized] : null;
  let source: NormalizedMassResult["source"] = factor === null ? "unavailable" : "unit";
  if (presentation) {
    const explicit = presentation[1] ? Number(presentation[1].replace(",", ".")) : presentationKg;
    if (explicit !== undefined && explicit !== null) {
      factor = Number.isFinite(explicit) && explicit > 0 ? explicit : null;
      source = factor === null ? "unavailable" : "configured_presentation";
    } else {
      factor = 40;
      source = "legacy_presentation";
    }
  }
  if (factor === null || !Number.isFinite(num)) {
    return { quantityKg: null, conversionFactor: factor, canonicalUnit: "kg", isConvertible: false, source };
  }
  return {
    quantityKg: Math.round(num * factor * 1e9) / 1e9,
    conversionFactor: factor, canonicalUnit: "kg", isConvertible: true, source,
  };
}
