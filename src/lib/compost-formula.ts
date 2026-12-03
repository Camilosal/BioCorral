export function suggestCarbonKg(
  formulaRatio: string,
  manureKg: number,
  mortalityKg: number,
  customCarbonPct: number | null = null,
): number | null {
  const m = Math.max(0, Number(manureKg) || 0);
  const mort = Math.max(0, Number(mortalityKg) || 0);
  if (formulaRatio === "3:1:1") {
    // 3 partes cama/gallinaza : 1 mortalidad : 1 material carbonoso
    return Number((m > 0 ? m / 3 : mort).toFixed(2));
  }
  if (formulaRatio === "7:2:2") {
    // 7 partes cama/gallinaza : 2 mortalidad : 2 material carbonoso
    return Number((m > 0 ? (m * 2) / 7 : mort).toFixed(2));
  }
  return customCarbonPct === null ? null : Number(((m + mort) * customCarbonPct / 100).toFixed(2));
}
