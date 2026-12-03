import type { StandardCurvePoint } from "@/lib/standard-curves";

export interface UniformityStats {
  sampleCount: number;
  meanG: number;
  stdDevG: number;
  cvPercent: number;
  uniformityPct: number | null;
  withinBandCount: number | null;
}

export function parseIndividualWeightsInput(raw: unknown): number[] {
  if (Array.isArray(raw)) {
    return raw.map((x) => Number(x)).filter((n) => Number.isFinite(n) && n > 0);
  }
  if (typeof raw === "string") {
    return raw
      .split(/[\s,;]+/)
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n) && n > 0);
  }
  return [];
}

export function computeUniformityStats(weightsG: number[], tolerancePct: number | null = null): UniformityStats | null {
  const valid = weightsG.filter((w) => Number.isFinite(w) && w > 0);
  if (valid.length === 0) return null;
  const n = valid.length;
  const meanG = valid.reduce((s, w) => s + w, 0) / n;
  const variance = n > 1 ? valid.reduce((s, w) => s + (w - meanG) ** 2, 0) / (n - 1) : 0;
  const stdDevG = Math.sqrt(variance);
  const cvPercent = meanG > 0 ? (stdDevG / meanG) * 100 : 0;
  const withinBandCount = tolerancePct === null ? null : valid.filter(
    (weight) => Math.abs(weight - meanG) <= meanG * tolerancePct / 100,
  ).length;
  const uniformityPct = withinBandCount === null ? null : (withinBandCount / n) * 100;
  return {
    sampleCount: n,
    meanG: Number(meanG.toFixed(1)),
    stdDevG: Number(stdDevG.toFixed(1)),
    cvPercent: Number(cvPercent.toFixed(2)),
    uniformityPct: uniformityPct === null ? null : Number(uniformityPct.toFixed(2)),
    withinBandCount,
  };
}

export function computeDailyGainG(previousWeightG: number, currentWeightG: number, daysElapsed: number): number | null {
  if (!Number.isFinite(previousWeightG) || !Number.isFinite(currentWeightG) || !Number.isFinite(daysElapsed) || daysElapsed <= 0) {
    return null;
  }
  return Number(((currentWeightG - previousWeightG) / daysElapsed).toFixed(2));
}

export function computeEpef(params: { livabilityPct: number; bodyWeightKg: number; ageDays: number; fcr: number }): number | null {
  const { livabilityPct, bodyWeightKg, ageDays, fcr } = params;
  if (ageDays <= 0 || fcr <= 0 || livabilityPct <= 0 || bodyWeightKg <= 0) return null;
  return Number((((livabilityPct * bodyWeightKg) / (ageDays * fcr)) * 100).toFixed(1));
}

export interface EnvironmentCalibration {
  factor: number;
  altitudeMeters: number | null;
  floorType: string | null;
  notes: string[];
}

export const ENVIRONMENT_CURVE_SETTING_KEYS = [
  "curve.high_altitude_m", "curve.medium_altitude_m",
  "curve.high_altitude_factor", "curve.medium_altitude_factor",
  "curve.pasture_factor", "curve.confined_factor",
] as const;

export function calibrateTargetForEnvironment(
  species: string,
  altitudeMeters: number | null,
  floorType: string | null,
  settings: Partial<Record<typeof ENVIRONMENT_CURVE_SETTING_KEYS[number], number | null>>,
): EnvironmentCalibration {
  let factor = 1;
  const notes: string[] = [];
  const alt = altitudeMeters != null && Number.isFinite(altitudeMeters) ? altitudeMeters : null;
  const floor = floorType ? floorType.toLowerCase().trim() : null;

  if (alt !== null && ["pollo", "pato"].includes(species)) {
    const high = settings["curve.high_altitude_m"];
    const medium = settings["curve.medium_altitude_m"];
    const adjustment = high != null && alt >= high ? settings["curve.high_altitude_factor"]
      : medium != null && alt >= medium ? settings["curve.medium_altitude_factor"] : null;
    if (adjustment != null) {
      factor *= adjustment;
      notes.push(`Altitud ${alt} msnm · factor de peso ${adjustment}`);
    }
  }

  const housingFactor = floor === "pastoreo" ? settings["curve.pasture_factor"]
    : floor && ["jaula", "baterias", "pozas"].includes(floor) ? settings["curve.confined_factor"] : null;
  if (housingFactor != null) {
    factor *= housingFactor;
    notes.push(`Alojamiento ${floor} · factor de peso ${housingFactor}`);
  }

  return {
    factor: Number(factor.toFixed(4)),
    altitudeMeters: alt,
    floorType: floor,
    notes,
  };
}

export interface CurveCalibrationObservation {
  week: number;
  actualValue: number;
  sampleSize?: number | null;
  ageDaysFromNow?: number | null;
}

export interface EmpiricalCurveCalibration {
  empiricalFactor: number;
  environmentFactor: number;
  combinedFactor: number;
  observationCount: number;
  confidencePct: number;
  meanObservedRatio: number | null;
  status: "sin_historial" | "en_aprendizaje" | "calibrada";
  calibratedPoints: StandardCurvePoint[];
  explanation: string;
}

function interpolateCurvePoints(points: StandardCurvePoint[], week: number): StandardCurvePoint | null {
  if (!Number.isFinite(week) || points.length === 0) return null;
  if (week < points[0].week || week > points[points.length - 1].week) return null;
  const exact = points.find((pt) => pt.week === week);
  if (exact) return exact;
  const upperIdx = points.findIndex((pt) => pt.week > week);
  if (upperIdx <= 0) return null;
  const lower = points[upperIdx - 1];
  const upper = points[upperIdx];
  const ratio = (week - lower.week) / (upper.week - lower.week);
  return {
    week,
    target: lower.target + (upper.target - lower.target) * ratio,
    min: lower.min + (upper.min - lower.min) * ratio,
    max: lower.max + (upper.max - lower.max) * ratio,
  };
}

export const EMPIRICAL_CURVE_SETTING_KEYS = [
  "curve.empirical_prior_strength",
  "curve.empirical_min_factor",
  "curve.empirical_max_factor",
  "curve.empirical_min_ratio",
  "curve.empirical_max_ratio",
  "curve.empirical_recency_decay",
  "curve.empirical_stable_count",
] as const;

/**
 * Autocalibración empírica por finca (Capacidad 1) usando encogimiento Bayesiano:
 * combina mediciones reales válidas de la finca ponderadas por tamaño de muestra y recencia
 * contra pseudoconteos de la curva estándar (K = priorStrength).
 */
export function computeEmpiricalCurveCalibration(params: {
  points: StandardCurvePoint[];
  observations: CurveCalibrationObservation[];
  environmentFactor?: number;
  settings?: Partial<Record<typeof EMPIRICAL_CURVE_SETTING_KEYS[number], number | null>>;
}): EmpiricalCurveCalibration {
  const environmentFactor =
    params.environmentFactor != null && Number.isFinite(params.environmentFactor) && params.environmentFactor > 0
      ? Number(params.environmentFactor.toFixed(4))
      : 1;
  const policy = params.settings ?? {};
  const priorStrength = policy["curve.empirical_prior_strength"];
  const minFactor = policy["curve.empirical_min_factor"];
  const maxFactor = policy["curve.empirical_max_factor"];
  const minRatio = policy["curve.empirical_min_ratio"];
  const maxRatio = policy["curve.empirical_max_ratio"];
  const decay = policy["curve.empirical_recency_decay"];
  const stableCount = policy["curve.empirical_stable_count"];
  const uncalibrated = (explanation: string): EmpiricalCurveCalibration => ({
    empiricalFactor: 1,
    environmentFactor,
    combinedFactor: environmentFactor,
    observationCount: 0,
    confidencePct: 0,
    meanObservedRatio: null,
    status: "sin_historial",
    calibratedPoints: params.points.map((point) => ({ ...point })),
    explanation,
  });

  if (priorStrength == null || minFactor == null || maxFactor == null || minRatio == null ||
      maxRatio == null || decay == null || stableCount == null) {
    return uncalibrated("Confirma los parámetros de calibración en Catálogos para usar las mediciones de la granja.");
  }

  let weightedRatioSum = 0;
  let weightSum = 0;
  let validCount = 0;

  for (const obs of params.observations) {
    if (!Number.isFinite(obs.week) || obs.week < 0 || !Number.isFinite(obs.actualValue) || obs.actualValue <= 0) {
      continue;
    }
    const expected = interpolateCurvePoints(params.points, obs.week);
    if (!expected || expected.target <= 0) continue;

    const ratio = obs.actualValue / expected.target;
    if (ratio < minRatio || ratio > maxRatio) continue;

    const sampleN = Math.max(1, Number(obs.sampleSize ?? 1));
    const ageDays = Math.max(0, Number(obs.ageDaysFromNow ?? 0));
    const weight = Math.log1p(sampleN) * Math.exp(-decay * ageDays);

    weightedRatioSum += ratio * weight;
    weightSum += weight;
    validCount += 1;
  }

  if (validCount === 0 || weightSum <= 0) {
    return uncalibrated("Sin suficientes mediciones históricas válidas; se conserva la referencia estándar.");
  }

  const meanObservedRatio = weightedRatioSum / weightSum;
  const shrinkageWeight = validCount / (validCount + priorStrength);
  const rawEmp = 1 + shrinkageWeight * (meanObservedRatio - 1);
  const empiricalFactor = Number(Math.min(maxFactor, Math.max(minFactor, rawEmp)).toFixed(4));
  const combinedFactor = Number((environmentFactor * empiricalFactor).toFixed(4));
  const confidencePct = Math.round(shrinkageWeight * 100);
  const status: EmpiricalCurveCalibration["status"] =
    validCount >= stableCount ? "calibrada" : "en_aprendizaje";

  const calibratedPoints = params.points.map((pt) => ({
    week: pt.week,
    target: Number((pt.target * empiricalFactor).toFixed(1)),
    min: Number((pt.min * empiricalFactor).toFixed(1)),
    max: Number((pt.max * empiricalFactor).toFixed(1)),
  }));

  const deltaPct = Math.round((empiricalFactor - 1) * 1000) / 10;
  const sign = deltaPct >= 0 ? `+${deltaPct}%` : `${deltaPct}%`;
  const explanation =
    status === "calibrada"
      ? `Curva autocalibrada con ${validCount} mediciones reales (${sign}, confianza ${confidencePct}%).`
      : `En aprendizaje con ${validCount} mediciones reales (${sign} parcial, confianza ${confidencePct}%; alcanza ${stableCount}+ muestras para calibración estable).`;

  return {
    empiricalFactor,
    environmentFactor,
    combinedFactor,
    observationCount: validCount,
    confidencePct,
    meanObservedRatio: Number(meanObservedRatio.toFixed(4)),
    status,
    calibratedPoints,
    explanation,
  };
}
