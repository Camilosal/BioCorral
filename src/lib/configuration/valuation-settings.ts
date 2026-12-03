import type { SettingDef } from "@/lib/settings";

export const VALUATION_CYCLE_KEYS = {
  pollo: "valuation.cycle_days_pollo",
  gallina: "valuation.cycle_days_gallina",
  codorniz: "valuation.cycle_days_codorniz",
  pato: "valuation.cycle_days_pato",
  conejo: "valuation.cycle_days_conejo",
  cuy: "valuation.cycle_days_cuy",
} as const;

export const LAYING_AGE_KEYS = {
  gallina: ["valuation.lay_start_weeks_gallina", "valuation.lay_end_weeks_gallina"],
  codorniz: ["valuation.lay_start_weeks_codorniz", "valuation.lay_end_weeks_codorniz"],
  pato: ["valuation.lay_start_weeks_pato", "valuation.lay_end_weeks_pato"],
} as const;

const valuationNumbers = [
  [VALUATION_CYCLE_KEYS.pollo, "Ciclo de valoración de pollo", "días", 1, 3650],
  [VALUATION_CYCLE_KEYS.gallina, "Ciclo de valoración de gallina de carne", "días", 1, 3650],
  [VALUATION_CYCLE_KEYS.codorniz, "Ciclo de valoración de codorniz de carne", "días", 1, 3650],
  [VALUATION_CYCLE_KEYS.pato, "Ciclo de valoración de pato", "días", 1, 3650],
  [VALUATION_CYCLE_KEYS.conejo, "Ciclo de valoración de conejo", "días", 1, 3650],
  [VALUATION_CYCLE_KEYS.cuy, "Ciclo de valoración de cuy", "días", 1, 3650],
  [LAYING_AGE_KEYS.gallina[0], "Inicio de postura de gallina", "semanas", 1, 300],
  [LAYING_AGE_KEYS.gallina[1], "Fin de horizonte económico de gallina", "semanas", 1, 300],
  [LAYING_AGE_KEYS.codorniz[0], "Inicio de postura de codorniz", "semanas", 1, 300],
  [LAYING_AGE_KEYS.codorniz[1], "Fin de horizonte económico de codorniz", "semanas", 1, 300],
  [LAYING_AGE_KEYS.pato[0], "Inicio de postura de pato", "semanas", 1, 300],
  [LAYING_AGE_KEYS.pato[1], "Fin de horizonte económico de pato", "semanas", 1, 300],
  ["valuation.commercial_stage_pct", "Inicio de la etapa comercial de engorde", "% del ciclo", 0, 100],
  ["valuation.harvest_stage_pct", "Inicio de la etapa lista para beneficio", "% del ciclo", 0, 100],
  ["valuation.prelay_notice_weeks", "Anticipación de aviso de prepostura", "semanas", 0, 30],
  ["valuation.lay_min_horizon_weeks", "Horizonte económico mínimo de postura", "semanas", 1, 300],
  ["valuation.lay_min_remaining_pct", "Proporción restante mínima durante la postura", "%", 0, 100],
  ["valuation.lay_salvage_pct", "Proporción residual al valorar ponedoras", "%", 0, 100],
  ["valuation.early_curve_min_weight_g", "Peso mínimo al extrapolar antes del primer punto de curva", "g", 0, 5000],
  ["valuation.early_curve_min_pct", "Proporción mínima al extrapolar antes del primer punto de curva", "%", 0, 100],
  ["valuation.linear_growth_min_pct", "Proporción mínima para crecimiento lineal sin curva", "%", 0, 100],
  ["valuation.asset_cycle_days", "Duración del ciclo para depreciar por ciclos", "días", 1, 3650],
  ["valuation.asset_default_life_cycles", "Vida útil de referencia para activos sin ciclos registrados", "ciclos", 1, 1000],
  ["valuation.asset_default_life_months", "Vida útil de referencia para activos sin meses registrados", "meses", 1, 1000],
] as const;

export const VALUATION_SETTINGS = valuationNumbers.map(([key]) => key);
export const VALUATION_SETTING_DEFS: SettingDef[] = valuationNumbers.map(([key, label, unit, min, max]) => ({
  key,
  label,
  unit,
  min,
  max,
  description: "Referencia de la granja para proyecciones, valoración patrimonial o depreciación.",
  group: "Valoración biológica y activos",
  type: "number",
}));
