export interface SensorAlertEvaluation {
  triggered: boolean;
  reason: string | null;
}

export function computeIth(tempC: number, humidityPct: number): number {
  const hr = Math.max(0, Math.min(100, humidityPct));
  const ith = 1.8 * tempC + 32 - (0.55 - 0.0055 * hr) * (1.8 * tempC - 26);
  return Number(ith.toFixed(2));
}

export const SENSOR_ALERT_SETTING_KEYS = [
  "sensors.ith_warning", "sensors.ith_critical", "sensors.ammonia_critical_ppm",
  "sensors.temperature_min_c", "sensors.temperature_max_c",
  "sensors.humidity_min_pct", "sensors.humidity_max_pct",
] as const;

export function evaluateSensorAlert(
  metricType: string,
  value: number,
  ithIndex: number | null,
  thresholds: Record<typeof SENSOR_ALERT_SETTING_KEYS[number], number | null>,
): SensorAlertEvaluation {
  const ith = ithIndex ?? (metricType === "ith" ? value : null);
  const ithWarning = thresholds["sensors.ith_warning"];
  const ithCritical = thresholds["sensors.ith_critical"];
  if (ith !== null && ithCritical !== null && ith >= ithCritical) {
    return { triggered: true, reason: `Estrés calórico severo (ITH ${ith} ≥ ${ithCritical})` };
  }
  if (ith !== null && ithWarning !== null && ith >= ithWarning) {
    return { triggered: true, reason: `Alerta estrés calórico moderado (ITH ${ith} ≥ ${ithWarning})` };
  }
  const ammonia = thresholds["sensors.ammonia_critical_ppm"];
  if (metricType === "amoniaco_ppm" && ammonia !== null && value >= ammonia) {
    return { triggered: true, reason: `Nivel crítico de amoníaco (${value} ppm ≥ ${ammonia} ppm)` };
  }
  if (metricType === "temperatura" || metricType === "humedad") {
    const unit = metricType === "temperatura" ? "°C" : "%";
    const [min, max] = metricType === "temperatura"
      ? [thresholds["sensors.temperature_min_c"], thresholds["sensors.temperature_max_c"]]
      : [thresholds["sensors.humidity_min_pct"], thresholds["sensors.humidity_max_pct"]];
    if ((min !== null && value < min) || (max !== null && value > max)) {
      return { triggered: true, reason: `Lectura de ${metricType} fuera de rango (${value} ${unit})` };
    }
  }
  return { triggered: false, reason: null };
}
