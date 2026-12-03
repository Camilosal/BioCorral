import eggCalibers from "@/lib/configuration/egg-calibers.json";

// Clasificación oficial de huevo comercial en Colombia (NTC 1240),
// generación de código de lote PEPS y control de almacenamiento.

export interface Ntc1240CaliberSpec {
  code: "Jumbo" | "AAA" | "AA" | "A" | "B" | "C";
  label: string;
  rangeHint: string;
  minWeightG: number | null;
  maxWeightG: number | null;
  legacyAliases: string[];
}

export const NTC1240_GRADES = eggCalibers as Array<Ntc1240CaliberSpec & { exclusiveMinimumG?: number }>;

export function classifyWeightNtc1240(weightGrams: number): Ntc1240CaliberSpec {
  if (!Number.isFinite(weightGrams) || weightGrams <= 0) {
    return NTC1240_GRADES.find((grade) => grade.code === "AA")!;
  }
  return NTC1240_GRADES.find((grade) =>
    grade.exclusiveMinimumG !== undefined ? weightGrams > grade.exclusiveMinimumG
      : grade.minWeightG === null || weightGrams >= grade.minWeightG,
  )!;
}

export function getNtc1240Hint(sizeName: string | null | undefined): string | null {
  const s = String(sizeName || "").trim().toLowerCase();
  if (!s) return null;
  for (const grade of NTC1240_GRADES) {
    if (grade.code.toLowerCase() === s || grade.legacyAliases.includes(s)) {
      return `${grade.code} (${grade.rangeHint})`;
    }
  }
  return null;
}

export function generateEggLotCode(dateIso: string, species: string, uniqueHint?: string): string {
  const compactDate = String(dateIso || "").replace(/-/g, "").slice(0, 8) || "00000000";
  const prefix = String(species || "gallina").slice(0, 3).toUpperCase();
  const suffix = (uniqueHint || Math.random().toString(36).slice(2, 6)).replace(/[^a-zA-Z0-9]/g, "").slice(0, 4).toUpperCase().padStart(4, "0");
  return `H-${compactDate}-${prefix}-${suffix}`;
}

export interface EggStorageThresholds {
  minTempC?: number | null;
  maxTempC?: number | null;
  minHumidityPct?: number | null;
  maxHumidityPct?: number | null;
}

export function checkEggStorageTelemetry(
  tempC: number | string | null | undefined,
  humidityPct: number | string | null | undefined,
  thresholds: EggStorageThresholds = {},
): string[] {
  const minTemp = thresholds.minTempC;
  const maxTemp = thresholds.maxTempC;
  const minHum = thresholds.minHumidityPct;
  const maxHum = thresholds.maxHumidityPct;
  const warnings: string[] = [];
  if (tempC !== null && tempC !== undefined && tempC !== "") {
    const t = Number(tempC);
    if (Number.isFinite(t)) {
      if (minTemp != null && t < minTemp) warnings.push(`Temperatura bodega (${t}°C) por debajo del mínimo (${minTemp} °C)`);
      else if (maxTemp != null && t > maxTemp) warnings.push(`Temperatura bodega (${t}°C) sobre el máximo (${maxTemp} °C)`);
    }
  }
  if (humidityPct !== null && humidityPct !== undefined && humidityPct !== "") {
    const h = Number(humidityPct);
    if (Number.isFinite(h)) {
      if (minHum != null && h < minHum) warnings.push(`Humedad relativa (${h}%) por debajo del mínimo (${minHum} %)`);
      else if (maxHum != null && h > maxHum) warnings.push(`Humedad relativa (${h}%) sobre el máximo (${maxHum} %)`);
    }
  }
  return warnings;
}
