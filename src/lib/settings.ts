import { NUTRITION_BOUNDS, NUTRITION_SETTINGS } from "@/lib/configuration/nutrition-master";
import { INCUBATION_SETTING_KEYS, INCUBATION_TURN_STOP_KEY, PRODUCTION_SETTING_DEFS, REPRODUCTION_SETTING_KEYS } from "@/lib/configuration/production-settings";
import { LAYING_AGE_KEYS, VALUATION_SETTING_DEFS } from "@/lib/configuration/valuation-settings";
import { db } from "@/db";
import { getCurrentFarmId } from "@/db/tenant-context";
import { appSettings } from "@/db/schema";
import { eq, sql } from "drizzle-orm";
import { KPI_WIDGET_CATALOG, KPI_TARGET_FIELDS, kpiTargetKey } from "@/lib/kpi-dashboard";
import { getReferenceValues } from "@/lib/configuration/reference-settings-repository";
import {
  DEFAULT_OWNER_LABOR_SPECIES_RULES,
  ownerLaborSpeciesSettingKeys,
} from "@/lib/analytics/owner-labor-estimator";

/**
 * Parámetros globales de cálculo, editables desde Catálogos y Datos Maestros.
 * Las referencias iniciales se consultan por separado de los valores operativos.
 */

export type SettingType = "number" | "integer" | "boolean" | "string";

export interface SettingDef {
  key: string;
  label: string;
  description: string;
  group: string;
  type: SettingType;
  unit?: string;
  min?: number;
  max?: number;
  step?: number;
  optional?: boolean;
  inputType?: "text" | "date" | "email" | "tel";
  multiline?: boolean;
  setupRequired?: boolean;
  hidden?: boolean;
  /** La def existe como vocabulario del tablero; solo se ofrece si la referencia tiene la clave. */
  requiresReference?: boolean;
  sourceLabel?: string;
  sourceUrl?: string;
  effectiveFrom?: string;
  reviewRequired?: boolean;
}

const OWNER_LABOR_ESTIMATOR_SETTING_DEFS: SettingDef[] = [
  {
    key: "payroll.owner_labor.minutes_per_installation_per_care_day",
    label: "Minutos por instalación atendida",
    description: "Minutos de rutina por cada lugar productivo atendido en un día. Es un supuesto editable para estimar dedicación, no un estándar técnico o laboral.",
    group: "Costos laborales y nómina",
    type: "number",
    unit: "minutos/día",
    min: 0,
    max: 1440,
    step: 1,
  },
  {
    key: "payroll.owner_labor.cleaning_minutes_per_installation_per_week",
    label: "Minutos de limpieza por instalación",
    description: "Tiempo semanal de limpieza y revisión por lugar productivo. Ajusta según sistema, manejo y distribución del trabajo.",
    group: "Costos laborales y nómina",
    type: "number",
    unit: "minutos/semana",
    min: 0,
    max: 10080,
    step: 1,
  },
  {
    key: "payroll.owner_labor.coordination_minutes_per_week",
    label: "Minutos semanales de registro y coordinación",
    description: "Tiempo para registrar producción, compras, ventas y coordinar apoyos. Se suma una vez por semana, no por animal.",
    group: "Costos laborales y nómina",
    type: "number",
    unit: "minutos/semana",
    min: 0,
    max: 10080,
    step: 1,
  },
  ...DEFAULT_OWNER_LABOR_SPECIES_RULES.flatMap((rule) => {
    const keys = ownerLaborSpeciesSettingKeys(rule.species);
    return [
      {
        key: keys.animalsPerGroup,
        label: `${rule.label}: individuos por grupo de manejo`,
        description: "Tamaño del grupo usado para aproximar el tiempo de rutina. No representa capacidad de alojamiento ni recomendación sanitaria.",
        group: "Costos laborales y nómina",
        type: "integer" as const,
        unit: "individuos",
        min: 1,
        max: 100000,
        step: 1,
      },
      {
        key: keys.minutesPerGroupPerCareDay,
        label: `${rule.label}: minutos de rutina por grupo`,
        description: "Minutos por grupo en cada día de cuidado. Es un punto de partida editable que debe ajustarse con el tiempo observado en la granja.",
        group: "Costos laborales y nómina",
        type: "number" as const,
        unit: "minutos/grupo/día",
        min: 0,
        max: 1440,
        step: 0.5,
      },
    ];
  }),
];

const KPI_TARGET_LABELS = {
  defaultTarget: "Meta",
  warningThreshold: "Umbral de aviso",
  criticalThreshold: "Umbral crítico",
} as const;

// 16 widgets × 3 campos = 48 defs de vocabulario del tablero; la referencia de BD solo
// tiene 33 de esas claves (chart_laying_curve, chart_mortality_causes, chart_cost_breakdown,
// biological_value y patrimony_wealth no tienen metas), así que las 15 restantes quedan fuera
// de `getSettingsForApi` por `requiresReference` (el predicado es `isVisibleSetting`) y nunca se siembran.
const kpiTargetSettings: SettingDef[] = Object.values(KPI_WIDGET_CATALOG).flatMap((widget) =>
  KPI_TARGET_FIELDS.map((field) => ({
    key: kpiTargetKey(widget.id, field),
    label: `${widget.title} · ${KPI_TARGET_LABELS[field]}`,
    description: "Referencia de la granja para clasificar el resultado del tablero de indicadores.",
    group: "Metas y umbrales de indicadores",
    unit: widget.unit,
    type: "number" as const,
    requiresReference: true,
  })),
);

export const SETTING_DEFS: SettingDef[] = [
  ...VALUATION_SETTING_DEFS,
  ...PRODUCTION_SETTING_DEFS,
  ...NUTRITION_SETTINGS.map(({ definition }) => definition),
  {
    key: "feeding.heat_severe_temp_c",
    label: "Temperatura de estrés térmico severo",
    description: "Referencia para alertas y cálculos operativos de la granja.",
    group: "Alimentación",
    type: "number",
    unit: "°C",
    min: -20,
    max: 70,
  },
  {
    key: "feeding.heat_warning_temp_c",
    label: "Temperatura de estrés térmico moderado",
    description: "Referencia para alertas y cálculos operativos de la granja.",
    group: "Alimentación",
    type: "number",
    unit: "°C",
    min: -20,
    max: 70,
  },
  {
    key: "feeding.cold_warning_temp_c",
    label: "Temperatura de aviso por frío",
    description: "Referencia para alertas y cálculos operativos de la granja.",
    group: "Alimentación",
    type: "number",
    unit: "°C",
    min: -25,
    max: 40,
  },
  {
    key: "feeding.heat_severe_intake_pct",
    label: "Ración estimada ante calor severo",
    description: "Referencia para alertas y cálculos operativos de la granja.",
    group: "Alimentación",
    type: "number",
    unit: "%",
    min: 1,
    max: 200,
  },
  {
    key: "feeding.heat_warning_intake_pct",
    label: "Ración estimada ante calor moderado",
    description: "Referencia para alertas y cálculos operativos de la granja.",
    group: "Alimentación",
    type: "number",
    unit: "%",
    min: 1,
    max: 200,
  },
  {
    key: "feeding.cold_intake_pct",
    label: "Ración estimada ante frío",
    description: "Referencia para alertas y cálculos operativos de la granja.",
    group: "Alimentación",
    type: "number",
    unit: "%",
    min: 1,
    max: 200,
  },
  {
    key: "eggs.aging_first_max_days",
    label: "Fin del primer tramo de antigüedad",
    description: "Referencia para alertas y cálculos operativos de la granja.",
    group: "Almacenamiento de huevos",
    type: "integer",
    unit: "días",
    min: 0,
    max: 365,
  },
  {
    key: "eggs.aging_second_max_days",
    label: "Fin del segundo tramo de antigüedad",
    description: "Referencia para alertas y cálculos operativos de la granja.",
    group: "Almacenamiento de huevos",
    type: "integer",
    unit: "días",
    min: 1,
    max: 365,
  },
  {
    key: "eggs.aging_warning_max_days",
    label: "Fin del tramo previo a advertencia",
    description: "Referencia para alertas y cálculos operativos de la granja.",
    group: "Almacenamiento de huevos",
    type: "integer",
    unit: "días",
    min: 2,
    max: 365,
  },
  {
    key: "eggs.aging_critical_max_days",
    label: "Fin del tramo de advertencia por antigüedad",
    description: "Referencia para alertas y cálculos operativos de la granja.",
    group: "Almacenamiento de huevos",
    type: "integer",
    unit: "días",
    min: 3,
    max: 365,
  },
  {
    key: "curve.empirical_prior_strength",
    label: "Peso de la referencia en la calibración",
    description: "Referencia para la calibración de curvas con mediciones de la granja.",
    group: "Curvas de peso",
    type: "number",
    min: 1,
    max: 1000,
  },
  {
    key: "curve.empirical_min_factor",
    label: "Factor mínimo de ajuste empírico",
    description: "Referencia para la calibración de curvas con mediciones de la granja.",
    group: "Curvas de peso",
    type: "number",
    min: 0.01,
    max: 5,
  },
  {
    key: "curve.empirical_max_factor",
    label: "Factor máximo de ajuste empírico",
    description: "Referencia para la calibración de curvas con mediciones de la granja.",
    group: "Curvas de peso",
    type: "number",
    min: 0.01,
    max: 5,
  },
  {
    key: "curve.empirical_min_ratio",
    label: "Relación mínima válida entre medición y referencia",
    description: "Referencia para la calibración de curvas con mediciones de la granja.",
    group: "Curvas de peso",
    type: "number",
    min: 0.01,
    max: 5,
  },
  {
    key: "curve.empirical_max_ratio",
    label: "Relación máxima válida entre medición y referencia",
    description: "Referencia para la calibración de curvas con mediciones de la granja.",
    group: "Curvas de peso",
    type: "number",
    min: 0.01,
    max: 5,
  },
  {
    key: "curve.empirical_recency_decay",
    label: "Reducción del peso de las observaciones por día",
    description: "Referencia para la calibración de curvas con mediciones de la granja.",
    group: "Curvas de peso",
    type: "number",
    min: 0,
    max: 10,
  },
  {
    key: "curve.empirical_stable_count",
    label: "Mediciones mínimas para calibración estable",
    description: "Referencia para la calibración de curvas con mediciones de la granja.",
    group: "Curvas de peso",
    type: "integer",
    min: 1,
    max: 10000,
  },
  {
    key: "feeding.comparison_variance_warning_pct",
    label: "Aviso por diferencia entre ración y consumo",
    description: "Porcentaje de diferencia usado para destacar el consumo medido frente al plan.",
    group: "Alimentación",
    type: "number",
    unit: "%",
    min: 0,
    max: 100,
  },
  {
    key: "feeding.stock_critical_days",
    label: "Días de cobertura para alerta crítica de alimento",
    description: "Referencia para los cálculos operativos de la granja.",
    group: "Alimentación",
    type: "integer",
    unit: "días",
    min: 1,
    max: 365,
  },
  {
    key: "finance.shared_layer_fallback_pct",
    label: "Participación de huevos en costos compartidos sin base biológica",
    description: "Referencia para los cálculos operativos de la granja.",
    group: "Costos y precios",
    type: "number",
    unit: "%",
    min: 0,
    max: 100,
  },
  {
    key: "finance.biomass_hen_reference_kg",
    label: "Peso de referencia por gallina para prorratear por biomasa",
    description: "Referencia para los cálculos operativos de la granja.",
    group: "Costos y precios",
    type: "number",
    unit: "kg",
    min: 0.01,
    max: 150,
  },
  {
    key: "finance.biomass_rooster_reference_kg",
    label: "Peso de referencia por gallo para prorratear por biomasa",
    description: "Referencia para los cálculos operativos de la granja.",
    group: "Costos y precios",
    type: "number",
    unit: "kg",
    min: 0.01,
    max: 150,
  },
  {
    key: "finance.biomass_batch_reference_kg",
    label: "Peso unitario de referencia para lotes sin pesaje ni meta",
    description: "Referencia para los cálculos operativos de la granja.",
    group: "Costos y precios",
    type: "number",
    unit: "kg",
    min: 0.01,
    max: 150,
  },
  {
    key: "alerts.production_drop_critical_pct",
    label: "Umbral crítico de caída de postura",
    description: "Porcentaje de caída de postura a partir del que se emite alerta crítica.",
    group: "Sanidad y alertas",
    type: "number",
    min: 0,
    max: 100,
  },
  {
    key: "alerts.weight_deviation_critical_pct",
    label: "Umbral crítico de desviación de peso",
    description: "Porcentaje de desviación de peso a partir del que se emite alerta crítica.",
    group: "Sanidad y alertas",
    type: "number",
    min: 0,
    max: 100,
  },
  {
    key: "sensors.ith_forecast_warning",
    label: "Umbral de aviso ITH pronosticado",
    description: "Índice máximo diario pronosticado a partir del que se emite aviso.",
    group: "Sanidad y alertas",
    type: "integer",
    min: 1,
    max: 150,
  },
  {
    key: "alerts.chicken_overdue_days",
    label: "Edad crítica de salida en pollos",
    description: "Edad límite para avisar sobre sobre-estadía del lote.",
    group: "Sanidad y alertas",
    type: "integer",
    min: 1,
    max: 3650,
  },
  {
    key: "alerts.quail_overdue_days",
    label: "Edad crítica de salida en codornices",
    description: "Edad límite para avisar sobre sobre-estadía del lote.",
    group: "Sanidad y alertas",
    type: "integer",
    min: 1,
    max: 3650,
  },
  {
    key: "alerts.duck_fcr_warning",
    label: "Conversión de aviso en patos",
    description: "Umbral para las alertas operativas de lotes en análisis biológico.",
    group: "Ventanas de cosecha por especie",
    type: "number",
    min: 0.01,
    max: 100,
  },
  {
    key: "alerts.duck_fcr_critical",
    label: "Conversión crítica en patos",
    description: "Umbral para las alertas operativas de lotes en análisis biológico.",
    group: "Ventanas de cosecha por especie",
    type: "number",
    min: 0.01,
    max: 100,
  },
  {
    key: "alerts.duck_overdue_days",
    label: "Edad crítica de salida en patos",
    description: "Umbral para las alertas operativas de lotes en análisis biológico.",
    group: "Ventanas de cosecha por especie",
    type: "integer",
    min: 1,
    max: 3650,
  },
  {
    key: "alerts.cuy_overdue_days",
    label: "Edad crítica de salida en cuyes",
    description: "Umbral para las alertas operativas de lotes en análisis biológico.",
    group: "Ventanas de cosecha por especie",
    type: "integer",
    min: 1,
    max: 3650,
  },
  {
    key: "alerts.cuy_window_weight_kg",
    label: "Peso de aviso para salida de cuyes",
    description: "Umbral para las alertas operativas de lotes en análisis biológico.",
    group: "Ventanas de cosecha por especie",
    type: "number",
    min: 0.01,
    max: 100,
  },
  {
    key: "alerts.rabbit_overdue_days",
    label: "Edad crítica de salida en conejos",
    description: "Umbral para las alertas operativas de lotes en análisis biológico.",
    group: "Ventanas de cosecha por especie",
    type: "integer",
    min: 1,
    max: 3650,
  },
  {
    key: "alerts.biological_weight_warning_pct",
    label: "Desviación de peso de aviso",
    description: "Umbral para las alertas operativas de lotes en análisis biológico.",
    group: "Ventanas de cosecha por especie",
    type: "number",
    min: 0,
    max: 100,
  },
  {
    key: "alerts.biological_cv_warning_pct",
    label: "CV de aviso por uniformidad",
    description: "Umbral para las alertas operativas de lotes en análisis biológico.",
    group: "Ventanas de cosecha por especie",
    type: "number",
    min: 0,
    max: 100,
  },
  ...kpiTargetSettings,
  {
    key: "kpi.default_period_days",
    label: "Periodo inicial de indicadores",
    description: "Número de días usado al abrir el tablero de indicadores sin elegir otro periodo.",
    group: "Indicadores operativos",
    type: "integer",
    min: 1,
    max: 3650,
    unit: "días",
  },
  {
    key: "curve.high_altitude_m",
    label: "Altitud alta para ajuste del peso",
    description: "Altitud desde la que se aplica el ajuste mayor en pollo y pato.",
    group: "Curvas de peso",
    type: "number",
    min: 0,
    max: 5500,
  },
  {
    key: "curve.medium_altitude_m",
    label: "Altitud media para ajuste del peso",
    description: "Altitud desde la que se aplica el primer ajuste en pollo y pato.",
    group: "Curvas de peso",
    type: "number",
    min: 0,
    max: 5500,
  },
  {
    key: "curve.high_altitude_factor",
    label: "Factor de peso en altitud alta",
    description: "Multiplicador sobre la curva objetivo.",
    group: "Curvas de peso",
    type: "number",
    min: 0.01,
    max: 3,
  },
  {
    key: "curve.medium_altitude_factor",
    label: "Factor de peso en altitud media",
    description: "Multiplicador sobre la curva objetivo.",
    group: "Curvas de peso",
    type: "number",
    min: 0.01,
    max: 3,
  },
  {
    key: "curve.pasture_factor",
    label: "Factor de peso en pastoreo",
    description: "Multiplicador sobre la curva objetivo para alojamiento en pastoreo.",
    group: "Curvas de peso",
    type: "number",
    min: 0.01,
    max: 3,
  },
  {
    key: "curve.confined_factor",
    label: "Factor de peso en jaula o poza",
    description: "Multiplicador sobre la curva objetivo para jaulas, baterías y pozas.",
    group: "Curvas de peso",
    type: "number",
    min: 0.01,
    max: 3,
  },
  {
    key: "kpi.annualization_days",
    label: "Días de anualización",
    description: "Días usados para anualizar el retorno de la inversión.",
    group: "Indicadores operativos",
    type: "number",
    min: 1,
    max: 366,
  },
  {
    key: "kpi.monthly_projection_days",
    label: "Días de proyección mensual",
    description: "Días usados para proyectar el plazo de recuperación de una inversión.",
    group: "Indicadores operativos",
    type: "number",
    min: 1,
    max: 31,
  },
  {
    key: "kpi.custom_target_lower_multiplier",
    label: "Banda inferior para meta personalizada",
    description: "Factor de aviso si el indicador debe subir.",
    group: "Indicadores operativos",
    type: "number",
    min: 0,
    max: 1,
  },
  {
    key: "kpi.custom_target_upper_multiplier",
    label: "Banda superior para meta personalizada",
    description: "Factor de aviso si el indicador debe bajar.",
    group: "Indicadores operativos",
    type: "number",
    min: 1,
    max: 10,
  },
  {
    key: "compost.turns_to_mature",
    label: "Volteos hasta maduración",
    description: "Total de volteos para pasar a maduración.",
    group: "Compostaje",
    type: "number",
    min: 1,
    max: 100,
  },
  {
    key: "kpi.harvest_warning_days",
    label: "Ventana previa a la edad objetivo",
    description: "Días previos a la meta de edad en que se avisa sobre la ventana de beneficio.",
    group: "Indicadores operativos",
    type: "integer",
    min: 0,
    max: 60,
    unit: "días",
  },
  {
    key: "kpi.harvest_overdue_days",
    label: "Tolerancia tras la edad objetivo",
    description: "Días tras la meta de edad para advertir sobre sobre-estadía.",
    group: "Indicadores operativos",
    type: "integer",
    min: 0,
    max: 60,
    unit: "días",
  },
  {
    key: "kpi.harvest_weight_pct",
    label: "Umbral de peso para ventana de beneficio",
    description: "Porcentaje del peso objetivo del lote para avisar sobre la ventana de beneficio.",
    group: "Indicadores operativos",
    type: "integer",
    min: 1,
    max: 100,
    unit: "%",
  },
  {
    key: "kpi.laying_decline_warning_pct",
    label: "Aviso por caída frente al pico de postura",
    description: "Caída porcentual a partir de la cual se muestra una alerta de postura.",
    group: "Indicadores operativos",
    type: "number",
    unit: "%",
    min: 0,
    max: 100,
  },
  {
    key: "kpi.peak_lookback_days",
    label: "Ventana de búsqueda del pico de postura",
    description: "Periodo que se inspecciona al buscar el pico histórico de postura.",
    group: "Indicadores operativos",
    type: "integer",
    min: 7,
    max: 3650,
    unit: "días",
  },
  {
    key: "kpi.recent_weight_limit",
    label: "Muestra máxima de registros de peso",
    description: "Número máximo de registros incluidos en el promedio de pesajes del periodo.",
    group: "Indicadores operativos",
    type: "integer",
    min: 1,
    max: 10000,
    unit: "registros",
  },
  {
    key: "sensors.ith_warning",
    label: "Umbral moderado de ITH",
    description: "Índice desde el cual se reporta estrés calórico moderado.",
    group: "Sensores y ambiente",
    type: "integer",
    min: 1,
    max: 150,
    unit: "ITH",
  },
  {
    key: "sensors.ith_critical",
    label: "Umbral severo de ITH",
    description: "Índice desde el cual se reporta estrés calórico severo.",
    group: "Sensores y ambiente",
    type: "integer",
    min: 1,
    max: 150,
    unit: "ITH",
  },
  {
    key: "sensors.ammonia_critical_ppm",
    label: "Umbral de amoníaco",
    description: "Concentración desde la que se advierte por amoníaco.",
    group: "Sensores y ambiente",
    type: "integer",
    min: 1,
    max: 1000,
    unit: "ppm",
  },
  {
    key: "sensors.temperature_min_c",
    label: "Temperatura mínima de alerta",
    description: "Temperatura mínima del intervalo de alerta de sensores.",
    group: "Sensores y ambiente",
    type: "integer",
    min: -100,
    max: 100,
    unit: "°C",
  },
  {
    key: "sensors.temperature_max_c",
    label: "Temperatura máxima de alerta",
    description: "Temperatura máxima del intervalo de alerta de sensores.",
    group: "Sensores y ambiente",
    type: "integer",
    min: -100,
    max: 100,
    unit: "°C",
  },
  {
    key: "sensors.humidity_min_pct",
    label: "Humedad mínima de alerta",
    description: "Humedad relativa mínima del intervalo de alerta de sensores.",
    group: "Sensores y ambiente",
    type: "integer",
    min: 0,
    max: 100,
    unit: "%",
  },
  {
    key: "sensors.humidity_max_pct",
    label: "Humedad máxima de alerta",
    description: "Humedad relativa máxima del intervalo de alerta de sensores.",
    group: "Sensores y ambiente",
    type: "integer",
    min: 0,
    max: 100,
    unit: "%",
  },
  {
    key: "compost.harvest_days",
    label: "Días previstos hasta la cosecha",
    description: "Duración prevista del ciclo de compostaje.",
    group: "Compostaje",
    type: "integer",
    min: 1,
    max: 365,
    unit: "días",
  },
  {
    key: "compost.turn_interval_days",
    label: "Intervalo de volteo",
    description: "Días previstos entre volteos en el ciclo de compostaje.",
    group: "Compostaje",
    type: "integer",
    min: 1,
    max: 365,
    unit: "días",
  },
  {
    key: "compost.max_temp_c",
    label: "Temperatura máxima del compost",
    description: "Temperatura sobre la cual se alerta por sobrecalentamiento.",
    group: "Compostaje",
    type: "integer",
    min: 1,
    max: 120,
    unit: "°C",
  },
  {
    key: "compost.max_mature_moisture_pct",
    label: "Humedad máxima para cosecha",
    description: "Humedad por encima de la que se alerta en compost maduro o cosechado.",
    group: "Compostaje",
    type: "integer",
    min: 0,
    max: 100,
    unit: "%",
  },

  {
    key: "farm.name",
    label: "Nombre de la granja",
    description: "Nombre con el que identificas tu granja o unidad productiva. Completa este dato para cerrar la configuración inicial.",
    group: "Datos generales de la granja",
    type: "string",
    optional: true,
    setupRequired: true,
  },
  {
    key: "farm.production_focus",
    label: "Actividad principal",
    description: "Ej.: producción de huevos, carne, doble propósito o crianza de pequeños animales.",
    group: "Datos generales de la granja",
    type: "string",
    optional: true,
  },
  {
    key: "farm.description",
    label: "Descripción general",
    description: "Describe brevemente el sistema productivo, sus objetivos y características importantes.",
    group: "Datos generales de la granja",
    type: "string",
    optional: true,
    multiline: true,
  },
  {
    key: "farm.country",
    label: "País",
    description: "País donde se ubica la granja.",
    group: "Ubicación general",
    type: "string",
    optional: true,
  },
  {
    key: "farm.department",
    label: "Departamento / provincia",
    description: "División territorial donde está ubicada.",
    group: "Ubicación general",
    type: "string",
    optional: true,
  },
  {
    key: "farm.city",
    label: "Ciudad o municipio",
    description: "Municipio donde se ubica la granja. Completa este dato para cerrar la configuración inicial.",
    group: "Ubicación general",
    type: "string",
    optional: true,
    setupRequired: true,
  },
  {
    key: "farm.altitude_meters",
    label: "Altitud del predio (msnm)",
    description: "Metros sobre el nivel del mar de la finca para ajustar curvas térmicas y densidad fisiológica.",
    group: "Ubicación general",
    type: "integer",
    unit: "msnm",
    min: 0,
    max: 5500,
    step: 10,
    optional: true,
  },
  {
    key: "farm.general_location",
    label: "Localización o dirección general",
    description: "Vereda, sector, dirección o indicaciones generales para localizar el predio.",
    group: "Ubicación general",
    type: "string",
    optional: true,
  },
  {
    key: "farm.latitude",
    label: "Latitud general",
    description: "Coordenada aproximada del predio; las ubicaciones internas pueden tener coordenadas propias.",
    group: "Ubicación general",
    type: "number",
    optional: true,
    min: -90,
    max: 90,
    step: 0.000001,
  },
  {
    key: "farm.longitude",
    label: "Longitud general",
    description: "Coordenada aproximada del predio; las ubicaciones internas pueden tener coordenadas propias.",
    group: "Ubicación general",
    type: "number",
    optional: true,
    min: -180,
    max: 180,
    step: 0.000001,
  },
  {
    key: "farm.operation_start_date",
    label: "Inicio de operaciones",
    description: "Fecha desde la que funciona esta unidad productiva.",
    group: "Fechas clave",
    type: "string",
    optional: true,
    inputType: "date",
  },
  {
    key: "farm.registration_date",
    label: "Fecha de registro o constitución",
    description: "Fecha de constitución o registro, si aplica.",
    group: "Fechas clave",
    type: "string",
    optional: true,
    inputType: "date",
  },
  {
    key: "farm.admin_name",
    label: "Administrador o responsable",
    description: "Persona responsable del manejo de la granja. Completa este dato para cerrar la configuración inicial.",
    group: "Datos del administrador",
    type: "string",
    optional: true,
    setupRequired: true,
  },
  {
    key: "farm.admin_phone",
    label: "Teléfono de contacto",
    description: "Teléfono del administrador o responsable.",
    group: "Datos del administrador",
    type: "string",
    optional: true,
    inputType: "tel",
  },
  {
    key: "farm.admin_email",
    label: "Correo electrónico",
    description: "Correo de contacto del administrador o responsable.",
    group: "Datos del administrador",
    type: "string",
    optional: true,
    inputType: "email",
  },
  {
    key: "lifecycle.fin_postura_weeks",
    label: "Fin de postura (semanas)",
    description: "Edad a partir de la cual una gallina se recomienda para sacrificio por haber terminado su ciclo de postura.",
    group: "Ciclo de vida",
    type: "integer",
    unit: "semanas",
    min: 1,
    max: 300,
    step: 1,
  },
  {
    key: "lifecycle.peso_venta_kg",
    label: "Peso de venta (kg)",
    description: "Peso vivo a partir del cual un ave se considera apta para venta o sacrificio.",
    group: "Ciclo de vida",
    type: "number",
    unit: "kg",
    min: 0.01,
    max: 100,
    step: 0.01,
  },
  {
    key: "flock.hens_per_rooster",
    label: "Gallinas por gallo",
    description: "Número de gallinas que cubre cada gallo reproductor. Se usa para calcular el déficit de gallos.",
    group: "Parvada",
    type: "integer",
    unit: "gallinas/gallo",
    min: 1,
    max: 100,
    step: 1,
  },
  {
    key: "inventory.bird_price_per_kg",
    label: "Precio de ave viva ($/kg)",
    description: "Precio de referencia para valorar animales vivos cuando la especie no tiene precio propio en Parámetros por especie.",
    group: "Costos y precios",
    type: "number",
    unit: "COP/kg",
    min: 0,
    step: 100,
  },
  {
    key: "inventory.manure_price_per_kg",
    label: "Precio de gallinaza ($/kg)",
    description: "Precio de referencia para valorar el inventario de gallinaza.",
    group: "Costos y precios",
    type: "number",
    unit: "COP/kg",
    min: 0,
    step: 10,
  },
  {
    key: "eggs.validation_threshold",
    label: "Tolerancia de producción de huevos",
    description: "Factor sobre la producción esperada que se acepta al registrar huevos. Ej.: 1.5 permite hasta 150% de lo esperado.",
    group: "Producción y validaciones",
    type: "number",
    unit: "factor",
    min: 1,
    max: 10,
    step: 0.1,
  },
  {
    key: "eggs.storage_temp_min_c",
    label: "Temperatura mínima bodega de huevo",
    description: "Límite inferior recomendado (NTC 1240) para almacenar huevos antes de emitir alerta térmica.",
    group: "Producción y validaciones",
    type: "number",
    unit: "°C",
    min: -5,
    max: 35,
    step: 0.5,
  },
  {
    key: "eggs.storage_temp_max_c",
    label: "Temperatura máxima bodega de huevo",
    description: "Límite superior recomendado (NTC 1240) para almacenar huevos antes de emitir alerta térmica.",
    group: "Producción y validaciones",
    type: "number",
    unit: "°C",
    min: 0,
    max: 45,
    step: 0.5,
  },
  {
    key: "eggs.storage_humidity_min_pct",
    label: "Humedad relativa mínima bodega",
    description: "Humedad mínima recomendada para almacenamiento de huevo comercial.",
    group: "Producción y validaciones",
    type: "integer",
    unit: "%",
    min: 20,
    max: 100,
    step: 1,
  },
  {
    key: "eggs.storage_humidity_max_pct",
    label: "Humedad relativa máxima bodega",
    description: "Humedad máxima recomendada para almacenamiento de huevo comercial.",
    group: "Producción y validaciones",
    type: "integer",
    unit: "%",
    min: 20,
    max: 100,
    step: 1,
  },
  {
    key: "feeding.prediction_horizon_days",
    label: "Horizonte de proyección de alimento",
    description: "Días por defecto para proyectar cobertura de inventario de concentrado/forraje y stock mínimo recomendado.",
    group: "Producción y validaciones",
    type: "integer",
    unit: "días",
    min: 1,
    max: 180,
    step: 1,
  },
  {
    key: "incubation.days",
    label: "Días de incubación (gallina)",
    description: "Días que tarda la eclosión de gallina para calcular la fecha esperada de nacimiento.",
    group: "Incubación y eclosión",
    type: "integer",
    unit: "días",
    min: 1,
    max: 60,
    step: 1,
  },
  {
    key: "incubation.quail_days",
    label: "Días de incubación (codorniz)",
    description: "Días de incubación para huevos de codorniz.",
    group: "Incubación y eclosión",
    type: "integer",
    unit: "días",
    min: 10,
    max: 35,
    step: 1,
  },
  {
    key: "incubation.duck_days",
    label: "Días de incubación (pato)",
    description: "Días de incubación para huevos de pato.",
    group: "Incubación y eclosión",
    type: "integer",
    unit: "días",
    min: 15,
    max: 45,
    step: 1,
  },
  {
    key: "incubation.turn_stop_days_before",
    label: "Días antes para suspender volteo",
    description: "Días previos a la fecha esperada de eclosión en que se detiene el volteo (nacedora).",
    group: "Incubación y eclosión",
    type: "integer",
    unit: "días",
    min: 1,
    max: 10,
    step: 1,
  },
  {
    key: "sanitary.empty_days",
    label: "Días de vacío sanitario entre lotes",
    description: "Días de descanso sanitario obligatorio (protocolo ICA) al activar el bloqueo de ingreso en un galpón o corral.",
    group: "Sanidad y alertas",
    type: "integer",
    unit: "días",
    min: 1,
    max: 90,
    step: 1,
  },
  {
    key: "alerts.production_drop_pct",
    label: "Umbral alerta caída de postura",
    description: "Porcentaje mínimo de caída semanal en postura para emitir alerta operativa.",
    group: "Sanidad y alertas",
    type: "integer",
    unit: "%",
    min: 5,
    max: 80,
    step: 1,
  },
  {
    key: "alerts.weight_deviation_pct",
    label: "Umbral alerta desviación de peso",
    description: "Porcentaje de desviación respecto a la curva de peso estándar para generar alerta biológica.",
    group: "Sanidad y alertas",
    type: "integer",
    unit: "%",
    min: 5,
    max: 80,
    step: 1,
  },
  {
    key: "alerts.uniformity_tolerance_pct",
    label: "Banda de tolerancia de uniformidad",
    description: "Porcentaje ± sobre la media en muestreos individuales para calcular % de uniformidad del lote.",
    group: "Sanidad y alertas",
    type: "integer",
    unit: "%",
    min: 5,
    max: 25,
    step: 1,
  },
  {
    key: "harvest.days_pollo",
    label: "Edad óptima cosecha pollo (días)",
    description: "Edad objetivo para programar beneficio/venta en pollos de engorde antes del deterioro de FCR.",
    group: "Ventanas de cosecha por especie",
    type: "integer",
    unit: "días",
    min: 21,
    max: 180,
    step: 1,
  },
  {
    key: "harvest.days_pato",
    label: "Edad óptima cosecha pato (días)",
    description: "Edad objetivo para cosecha de patos de engorde.",
    group: "Ventanas de cosecha por especie",
    type: "integer",
    unit: "días",
    min: 28,
    max: 180,
    step: 1,
  },
  {
    key: "harvest.days_codorniz",
    label: "Edad óptima cosecha codorniz (días)",
    description: "Edad objetivo para cosecha o inicio productivo en lotes de codorniz.",
    group: "Ventanas de cosecha por especie",
    type: "integer",
    unit: "días",
    min: 21,
    max: 120,
    step: 1,
  },
  {
    key: "harvest.days_conejo",
    label: "Edad óptima cosecha conejo (días)",
    description: "Edad objetivo de beneficio para conejos de engorde.",
    group: "Ventanas de cosecha por especie",
    type: "integer",
    unit: "días",
    min: 40,
    max: 180,
    step: 1,
  },
  {
    key: "harvest.days_cuy",
    label: "Edad óptima cosecha cuy (días)",
    description: "Edad objetivo para cosecha de cuyes de engorde antes de la inflexión FCR.",
    group: "Ventanas de cosecha por especie",
    type: "integer",
    unit: "días",
    min: 45,
    max: 180,
    step: 1,
  },
  {
    key: "farm.dane_municipality_code",
    label: "Código DANE del municipio (DIVIPOLA)",
    description: "Código DANE de 5 dígitos para ubicar la granja en DIVIPOLA y contextualizar clima y referencias de mercado por territorio.",
    group: "Fuentes externas y contexto oficial",
    type: "string",
    optional: true,
  },
  {
    key: "external.sync_enabled",
    label: "Sincronización externa activa",
    description: "Habilita el refresco de DIVIPOLA, clima Open-Meteo, referencias DANE SIPSA-P, TRM de la SFC, series seleccionadas del Banco, alertas IDEAM y calendario no oficial de festivos. Datos normativos y laborales se revisan en Catálogos.",
    group: "Fuentes externas y contexto oficial",
    type: "boolean",
  },
  {
    key: "external.banrep_series_json",
    label: "Series seleccionadas del Banco de la República",
    description: "Identificadores SDMX permitidos para consulta y análisis; no cambia valores de Datos Maestros.",
    group: "Macroeconomía y financiación",
    type: "string",
    optional: true,
    hidden: true,
  },
  {
    key: "external.sipsa_i_product_mappings_json",
    label: "Equivalencias locales de productos SIPSA-I",
    description: "Vincula productos DANE SIPSA-I con productos de compra de esta granja, sin actualizar costos automáticamente.",
    group: "Fuentes externas y contexto oficial",
    type: "string",
    optional: true,
    hidden: true,
  },
  {
    key: "external.weather_ttl_hours",
    label: "Vigencia caché clima / ITH",
    description: "Horas antes de renovar automáticamente la lectura meteorológica de Open-Meteo.",
    group: "Fuentes externas y contexto oficial",
    type: "integer",
    unit: "horas",
    min: 1,
    max: 72,
    step: 1,
  },
  {
    key: "external.market_ttl_hours",
    label: "Vigencia caché precios SIPSA / TRM",
    description: "Horas antes de renovar las referencias de precios mayoristas DANE SIPSA-P y la TRM publicada por la SFC.",
    group: "Fuentes externas y contexto oficial",
    type: "integer",
    unit: "horas",
    min: 1,
    max: 168,
    step: 1,
  },
  {
    key: "external.auto_adjust_feed_by_weather",
    label: "Ajustar predicción de alimento por clima/ITH",
    description: "Aplica el factor térmico ambiental (frío o estrés calórico) sobre la proyección de consumo diario de alimento.",
    group: "Fuentes externas y contexto oficial",
    type: "boolean",
  },
  {
    key: "external.tax_uvt_cop",
    label: "Valor UVT DIAN vigente",
    description: "Valor oficial DIAN para 2026. Revisa el acto antes de aprobar cambios; las operaciones ya registradas conservan los valores tributarios aplicados.",
    group: "Impuestos y retenciones",
    type: "integer",
    unit: "COP",
    min: 30000,
    max: 200000,
    step: 1,
    sourceLabel: "Resolución DIAN 000238 de 2025",
    sourceUrl: "https://www.dian.gov.co/normatividad/Normatividad/Resoluci%C3%B3n%20000238%20de%2015-12-2025.Pdf",
    effectiveFrom: "2026-01-01",
    reviewRequired: true,
  },
  {
    key: "external.finagro_ibr_ea_pct",
    label: "Tasa de referencia agropecuaria IBR / Finagro",
    description: "Tasa anual efectiva de referencia para comparar el ROI de activos CAPEX frente al costo financiero agropecuario.",
    group: "Macroeconomía y financiación",
    type: "number",
    unit: "% E.A.",
    min: 1,
    max: 45,
    step: 0.1,
  },
  {
    key: "tax.iva_default_pct",
    label: "IVA por defecto en compras/ventas gravadas",
    description: "Tarifa (%) sugerida cuando registras impuestos en una factura gravada (huevos y animales vivos suelen estar en 0%).",
    group: "Impuestos y retenciones",
    type: "number",
    unit: "%",
    min: 0,
    max: 25,
    step: 0.5,
  },
  {
    key: "tax.retefuente_agro_pct",
    label: "ReteFuente agropecuaria por defecto",
    description: "Tarifa (%) de retención en la fuente para productos agropecuarios sin procesar al superar el umbral UVT configurado.",
    group: "Impuestos y retenciones",
    type: "number",
    unit: "%",
    min: 0,
    max: 20,
    step: 0.1,
  },
  {
    key: "tax.iva_agro_pct",
    label: "IVA para productos agropecuarios",
    description: "Tarifa (%) maestra para operaciones de productos agropecuarios. Se guarda con cada operación nueva.",
    group: "Impuestos y retenciones",
    type: "number",
    unit: "%",
    min: 0,
    max: 30,
    step: 0.1,
  },
  {
    key: "tax.retefuente_compras_pct",
    label: "ReteFuente compras generales",
    description: "Tarifa (%) referencial para compras generales o insumos al superar el umbral UVT configurado.",
    group: "Impuestos y retenciones",
    type: "number",
    unit: "%",
    min: 0,
    max: 20,
    step: 0.1,
  },
  {
    key: "tax.retefuente_servicios_pct",
    label: "ReteFuente servicios / honorarios",
    description: "Tarifa (%) sugerida para servicios técnicos, veterinarios o mantenimiento.",
    group: "Impuestos y retenciones",
    type: "number",
    unit: "%",
    min: 0,
    max: 20,
    step: 0.1,
  },
  {
    key: "tax.ica_default_pct",
    label: "ICA municipal sugerido",
    description: "Tarifa (%) de Industria y Comercio (ej. 0.4 corresponde a 4 por mil).",
    group: "Impuestos y retenciones",
    type: "number",
    unit: "%",
    min: 0,
    max: 5,
    step: 0.05,
  },
  {
    key: "tax.gmf_4x1000_enabled",
    label: "Estimar GMF sobre salidas bancarias",
    description: "Incluye la tasa GMF configurada sobre egresos en el resumen tributario y deducciones.",
    group: "Impuestos y retenciones",
    type: "boolean",
  },
  {
    key: "tax.gmf_rate_pct",
    label: "Tarifa GMF",
    description: "Porcentaje maestro aplicado al estimado de salidas bancarias.",
    group: "Impuestos y retenciones",
    type: "number",
    unit: "%",
    min: 0,
    max: 5,
    step: 0.01,
  },
  {
    key: "tax.retefuente_compras_threshold_uvt",
    label: "Umbral de retención en compras",
    description: "Monto mínimo en UVT para sugerir ReteFuente de compras generales. Se convierte con la UVT vigente configurada.",
    group: "Impuestos y retenciones",
    type: "number",
    unit: "UVT",
    min: 0,
    max: 10000,
    step: 1,
  },
  {
    key: "tax.retefuente_agro_threshold_uvt",
    label: "Umbral de retención agropecuaria",
    description: "Monto mínimo en UVT para sugerir ReteFuente a productos agropecuarios sin procesar.",
    group: "Impuestos y retenciones",
    type: "number",
    unit: "UVT",
    min: 0,
    max: 10000,
    step: 1,
  },
  {
    key: "payroll.smlmv_cop",
    label: "Salario Mínimo Legal Vigente (SMLMV)",
    description: "Valor nacional fijado para 2026. Revisa la norma antes de aprobar cambios; úsalo como referencia laboral y conserva las tarifas particulares por trabajador.",
    group: "Costos laborales y nómina",
    type: "integer",
    unit: "COP/mes",
    min: 500000,
    max: 10000000,
    step: 1000,
    sourceLabel: "Decreto 1469 de 2025 · Función Pública",
    sourceUrl: "https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=276596",
    effectiveFrom: "2026-01-01",
    reviewRequired: true,
  },
  {
    key: "payroll.transport_allowance_cop",
    label: "Auxilio de transporte vigente",
    description: "Valor nacional fijado para 2026. Revisa la norma y las condiciones de elegibilidad antes de aprobar cambios.",
    group: "Costos laborales y nómina",
    type: "integer",
    unit: "COP/mes",
    min: 0,
    max: 2000000,
    step: 1000,
    sourceLabel: "Decreto 1470 de 2025 · Función Pública",
    sourceUrl: "https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=274217",
    effectiveFrom: "2026-01-01",
    reviewRequired: true,
  },
  {
    key: "payroll.transport_allowance_max_smlmv",
    label: "Tope de auxilio de transporte",
    description: "Ingreso mensual máximo expresado en SMLMV para aplicar el auxilio configurado a una persona elegible.",
    group: "Costos laborales y nómina",
    type: "number",
    unit: "SMLMV",
    min: 0,
    max: 10,
    step: 0.1,
    sourceLabel: "Decreto 1470 de 2025 · Función Pública",
    sourceUrl: "https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=274217",
    effectiveFrom: "2026-01-01",
    reviewRequired: true,
  },
  {
    key: "payroll.days_per_month",
    label: "Días base por mes para nómina",
    description: "Base configurable para prorratear tarifas y auxilios entre mes, quincena, semana, día y hora.",
    group: "Costos laborales y nómina",
    type: "integer",
    unit: "días",
    min: 1,
    max: 31,
    step: 1,
  },
  {
    key: "payroll.hours_per_day",
    label: "Horas por jornada diaria",
    description: "Base configurable para prorratear tarifas y auxilios registrados por hora.",
    group: "Costos laborales y nómina",
    type: "number",
    unit: "horas",
    min: 1,
    max: 24,
    step: 0.25,
  },
  {
    key: "payroll.ordinary_hours_per_month",
    label: "Horas ordinarias mensuales de referencia",
    description: "Se usa para convertir el costo mensual de un empleo al SMLMV en tarifa horaria. La referencia vigente es 210 horas al mes para una jornada máxima de 42 horas semanales distribuida en seis días; puedes ajustar este parámetro.",
    group: "Costos laborales y nómina",
    type: "integer",
    unit: "horas/mes",
    min: 1,
    max: 400,
    step: 1,
    sourceLabel: "Ley 2101 de 2021 · jornada máxima de 42 horas desde el 15 de julio de 2026",
    sourceUrl: "https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=166506",
    effectiveFrom: "2026-07-15",
    reviewRequired: true,
  },
  {
    key: "payroll.weeks_per_month",
    label: "Semanas base por mes para nómina",
    description: "Factor configurable para convertir tarifas mensuales y semanales.",
    group: "Costos laborales y nómina",
    type: "number",
    unit: "semanas",
    min: 1,
    max: 5,
    step: 0.01,
  },
  {
    key: "payroll.quincenas_per_month",
    label: "Quincenas base por mes para nómina",
    description: "Factor configurable para convertir tarifas mensuales y quincenales.",
    group: "Costos laborales y nómina",
    type: "integer",
    unit: "quincenas",
    min: 1,
    max: 3,
    step: 1,
  },
  {
    key: "payroll.employer_burden_pct",
    label: "Factor prestacional y seguridad social empleador",
    description: "Porcentaje adicional asumido por la granja en contratos formales (pensión, ARL, caja, prima, cesantías, vacaciones).",
    group: "Costos laborales y nómina",
    type: "number",
    unit: "%",
    min: 0,
    max: 100,
    step: 0.1,
  },
  {
    key: "payroll.worker_deduction_pct",
    label: "Deducción seguridad social trabajador",
    description: "Porcentaje descontado al trabajador en nómina formal (salud 4% + pensión 4% = 8%).",
    group: "Costos laborales y nómina",
    type: "number",
    unit: "%",
    min: 0,
    max: 50,
    step: 0.1,
  },
  {
    key: "payroll.include_imputed_owner_labor",
    label: "Incluir trabajo propio no retirado en punto de equilibrio",
    description: "Cuando está activo, las liquidaciones de trabajo propio guardadas como costo económico se incluyen en el punto de equilibrio. El estimador solo prepara una propuesta: requiere revisión y confirmación, y no genera una salida de caja.",
    group: "Costos laborales y nómina",
    type: "boolean",
  },
  ...OWNER_LABOR_ESTIMATOR_SETTING_DEFS,
  {
    key: "normative.custom_items_json",
    label: "Normas y guías personalizadas",
    description: "Catálogo JSON de normas, estándares o guías locales registradas por la granja.",
    group: "Sistema interno",
    type: "string",
    optional: true,
    hidden: true,
  },
  {
    key: "assistant.delegation_policy.v1",
    label: "Política de delegación del asistente",
    description: "JSON { [herramienta]: \"auto\" | \"confirm\" } con las escrituras delegables. El piso duro de confirmación humana no es configurable y siempre prevalece.",
    group: "Sistema interno",
    type: "string",
    optional: true,
    hidden: true,
  },
  {
    key: "assistant.mortality_baseline_days",
    label: "Ventana histórica de mortalidad",
    description: "Días anteriores para el promedio diario de la alerta de mortalidad.",
    group: "Asistente proactivo",
    type: "integer",
    min: 1,
    max: 365,
    unit: "días",
  },
  {
    key: "assistant.mortality_min_daily_count",
    label: "Bajas mínimas para evaluar alerta de mortalidad",
    description: "Cantidad diaria mínima registrada para emitir la alerta.",
    group: "Asistente proactivo",
    type: "integer",
    min: 1,
    max: 100000,
    unit: "animales",
  },
  {
    key: "assistant.mortality_anomaly_factor",
    label: "Umbral de mortalidad anormal (agente proactivo)",
    description: "Factor sobre la media móvil de 7 días para disparar una alerta de mortalidad anormal. Ej.: 2 = alertar cuando la mortalidad de hoy supere el doble del promedio semanal.",
    group: "Sanidad y alertas",
    type: "number",
    min: 1.2,
    max: 10,
    step: 0.1,
  },
];

/**
 * Valores de referencia de los parámetros: la tabla de control
 * reference_settings (dump canónico + siembra de la migración 0056) es la fuente
 * de las 216 claves legales/económicas, y el vocabulario nutricional de
 * NUTRITION_SETTINGS aporta las 165 `nutrition.*` hasta que el Plan D les dé
 * tabla tipada. Gana BD cuando ambas cosas definan la misma clave.
 */
const NUTRITION_REFERENCES: Record<string, string> = Object.fromEntries(
  NUTRITION_SETTINGS.map(({ definition, value }) => [definition.key, value]),
);

export async function getMasterReferenceValues(): Promise<Record<string, string>> {
  return { ...NUTRITION_REFERENCES, ...(await getReferenceValues()) };
}

const CACHE_TTL_MS = 30_000;
type StoredSetting = { value: string; confirmedAt: Date | null };
type StoredSettings = Map<string, StoredSetting>;
const cacheByFarm = new Map<string, { rows: StoredSettings; loadedAt: number }>();
const settingsLoads = new Map<string, Promise<StoredSettings>>();

export const MASTER_SETTINGS_HREF = "/configuracion/catalogos?tab=parametros";

export class MissingMasterSettingsError extends Error {
  readonly statusCode = 428;
  readonly details: { missingSettings: string[]; settingsHref: string };

  constructor(keys: string[]) {
    super("Completa y confirma los parámetros requeridos en Catálogos antes de continuar.");
    this.details = { missingSettings: keys, settingsHref: MASTER_SETTINGS_HREF };
  }
}

// Los datos del perfil provienen del registro y el onboarding. El código DANE
// se excluye porque versiones anteriores sembraban uno como valor de muestra.
function isConfirmed(def: SettingDef, row: StoredSetting) {
  if (!row.value.trim()) return false;
  if (!row.confirmedAt && (!def.key.startsWith("farm.") || def.key === "farm.dane_municipality_code")) return false;
  try {
    coerceValue(def, row.value);
    return true;
  } catch {
    return false;
  }
}

async function loadStoredSettings(): Promise<StoredSettings> {
  const farmId = getCurrentFarmId();
  const entry = cacheByFarm.get(farmId);
  if (entry && Date.now() - entry.loadedAt < CACHE_TTL_MS) return entry.rows;

  const pending = settingsLoads.get(farmId);
  if (pending) return pending;

  const request = db.select().from(appSettings).where(eq(appSettings.farmId, farmId))
    .then((rows): StoredSettings => new Map(rows.map((row) => [row.key, row])));
  settingsLoads.set(farmId, request);
  try {
    const rows = await request;
    if (settingsLoads.get(farmId) === request) {
      cacheByFarm.set(farmId, { rows, loadedAt: Date.now() });
    }
    return rows;
  } finally {
    if (settingsLoads.get(farmId) === request) settingsLoads.delete(farmId);
  }
}

function coerceValue(def: SettingDef, raw: unknown): string {
  const text = raw === null || raw === undefined ? "" : String(raw).trim();
  if (def.type === "string") {
    if (!text && def.optional) return "";
    if (!text) throw new Error(`El parámetro "${def.label}" no puede estar vacío`);
    if (def.inputType === "date") {
      const date = new Date(`${text}T12:00:00Z`);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(text) || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== text) {
        throw new Error(`El parámetro "${def.label}" debe ser una fecha válida`);
      }
    }
    if (def.inputType === "email" && text && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text)) {
      throw new Error(`El parámetro "${def.label}" debe ser un correo válido`);
    }
    return text;
  }
  if (def.type === "boolean") {
    if (text === "true" || text === "false") return text;
    throw new Error(`El parámetro "${def.label}" debe ser true o false`);
  }
  if (!text) {
    if (def.optional) return "";
    throw new Error(`El parámetro "${def.label}" requiere un valor numérico`);
  }
  const num = Number(text);
  if (!Number.isFinite(num)) throw new Error(`El parámetro "${def.label}" debe ser numérico`);
  if (def.type === "integer" && !Number.isInteger(num)) {
    throw new Error(`El parámetro "${def.label}" debe ser un número entero`);
  }
  if (def.min !== undefined && num < def.min) {
    throw new Error(`El parámetro "${def.label}" debe ser mayor o igual a ${def.min}`);
  }
  if (def.max !== undefined && num > def.max) {
    throw new Error(`El parámetro "${def.label}" debe ser menor o igual a ${def.max}`);
  }
  return String(num);
}

/** Devuelve únicamente los valores operativos confirmados. */
export async function getSettings(): Promise<Record<string, string>> {
  const rows = await loadStoredSettings();
  const values: Record<string, string> = {};
  for (const def of SETTING_DEFS) {
    const row = rows.get(def.key);
    if (row && isConfirmed(def, row)) values[def.key] = row.value;
  }
  return values;
}

export async function getSetting(key: string): Promise<string> {
  return (await getSettings())[key] ?? "";
}

export async function getConfiguredNumbers<Keys extends string>(keys: readonly Keys[]): Promise<Record<Keys, number | null>> {
  const values = await getSettings();
  return Object.fromEntries(keys.map((key) => {
    const raw = values[key];
    const value = Number(raw);
    return [key, raw?.trim() && Number.isFinite(value) ? value : null];
  })) as Record<Keys, number | null>;
}

export async function requireConfiguredNumbers<Keys extends string>(keys: readonly Keys[]): Promise<Record<Keys, number>> {
  const configured = await getConfiguredNumbers(keys);
  const missing = keys.filter((key) => configured[key] === null);
  if (missing.length) throw new MissingMasterSettingsError(missing);
  return configured as Record<Keys, number>;
}

export async function getNumberSetting(key: string): Promise<number> {
  return (await requireConfiguredNumbers([key]))[key];
}

export async function getBooleanSetting(key: string): Promise<boolean> {
  const value = await getSetting(key);
  if (value !== "true" && value !== "false") throw new MissingMasterSettingsError([key]);
  return value === "true";
}

export function invalidateSettingsCache(): void {
  const farmId = getCurrentFarmId();
  cacheByFarm.delete(farmId);
  settingsLoads.delete(farmId);
}

/** Una def es visible si no está oculta y, cuando exige referencia, si la referencia existe. */
export function isVisibleSetting(def: SettingDef, referenceValues: Record<string, string>): boolean {
  return !def.hidden && (!def.requiresReference || def.key in referenceValues);
}

export async function getSettingsForApi() {
  const [rows, referenceValues] = await Promise.all([loadStoredSettings(), getMasterReferenceValues()]);
  return SETTING_DEFS.filter((def) => isVisibleSetting(def, referenceValues))
    .map((def) => {
      const row = rows.get(def.key);
      const confirmed = !!row && isConfirmed(def, row);
      const storedProposal = def.key.startsWith("farm.") ? "" : row?.value;
      const reference = referenceValues[def.key] ?? null;
      const proposal = confirmed ? null : storedProposal || reference;
      const value = confirmed ? row.value : "";
      return { ...def, value, reference, proposal, status: confirmed ? "confirmed" : proposal ? "review" : "missing" };
    });
}

/** Actualiza uno o varios parámetros validando tipo y límites. */
export async function updateSettings(
  updates: { key: string; value: unknown }[],
  userId?: string | null,
): Promise<Record<string, string>> {
  if (!Array.isArray(updates) || updates.length === 0) {
    throw new Error("No se enviaron parámetros para actualizar");
  }

  const defsByKey = new Map(SETTING_DEFS.map((def) => [def.key, def]));
  const normalized = new Map<string, string>();
  for (const update of updates) {
    const def = defsByKey.get(update.key);
    if (!def) throw new Error(`Parámetro desconocido: ${update.key}`);
    normalized.set(def.key, coerceValue(def, update.value));
  }

  const strictBounds = [
    ...Object.values(REPRODUCTION_SETTING_KEYS).map(({ palpation, gestation }) => [palpation, gestation]),
    ...Object.values(REPRODUCTION_SETTING_KEYS).map(({ nestbox, gestation }) => [nestbox, gestation]),
    ...Object.values(INCUBATION_SETTING_KEYS).map(({ days }) => [INCUBATION_TURN_STOP_KEY, days]),
    ...Object.values(LAYING_AGE_KEYS),
    ["eggs.aging_first_max_days", "eggs.aging_second_max_days"],
    ["eggs.aging_second_max_days", "eggs.aging_warning_max_days"],
    ["eggs.aging_warning_max_days", "eggs.aging_critical_max_days"],
  ];
  const bounds = [
    ...NUTRITION_BOUNDS,
    ...strictBounds,
    ["valuation.commercial_stage_pct", "valuation.harvest_stage_pct"],
    ["feeding.cold_warning_temp_c", "feeding.heat_warning_temp_c"],
    ["feeding.heat_warning_temp_c", "feeding.heat_severe_temp_c"],
    ["curve.empirical_min_factor", "curve.empirical_max_factor"],
    ["curve.empirical_min_ratio", "curve.empirical_max_ratio"],
    ["sensors.ith_warning", "sensors.ith_critical"],
    ["sensors.temperature_min_c", "sensors.temperature_max_c"],
    ["sensors.humidity_min_pct", "sensors.humidity_max_pct"],
    ["eggs.storage_temp_min_c", "eggs.storage_temp_max_c"],
    ["eggs.storage_humidity_min_pct", "eggs.storage_humidity_max_pct"],
    ["curve.medium_altitude_m", "curve.high_altitude_m"],
  ];
  const affectedBounds = bounds.filter(([min, max]) => normalized.has(min) || normalized.has(max));
  const validUserId =
    typeof userId === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(userId)
      ? userId
      : null;
  const farmId = getCurrentFarmId();
  await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${farmId}, 0))`);
    if (affectedBounds.length) {
      const stored = await tx.select().from(appSettings).where(eq(appSettings.farmId, farmId));
      const current = new Map(stored.filter((row) => {
        const def = defsByKey.get(row.key);
        return def && isConfirmed(def, row);
      }).map((row) => [row.key, row.value]));
      for (const [min, max] of affectedBounds) {
        const lower = Number(normalized.get(min) ?? current.get(min));
        const upper = Number(normalized.get(max) ?? current.get(max));
        const strict = strictBounds.some(([lowerKey, upperKey]) => lowerKey === min && upperKey === max);
        if (lower > upper || (strict && lower === upper)) {
          throw new Error(`"${defsByKey.get(min)?.label}" debe ser ${strict ? "menor que" : "menor o igual a"} "${defsByKey.get(max)?.label}".`);
        }
      }
    }

    const timestamp = new Date();
    await tx.insert(appSettings).values(
      Array.from(normalized, ([key, value]) => ({
        farmId, key, value, updatedBy: validUserId, confirmedAt: validUserId && value !== "" ? timestamp : null,
      })),
    ).onConflictDoUpdate({
      target: [appSettings.farmId, appSettings.key],
      set: {
        value: sql`excluded.value`,
        updatedBy: sql`excluded.updated_by`,
        confirmedAt: sql`excluded.confirmed_at`,
        updatedAt: timestamp,
      },
    });
  });

  invalidateSettingsCache();
  return getSettings();
}

export async function getLifecycleRules() {
  return {
    finPosturaWeeks: await getNumberSetting("lifecycle.fin_postura_weeks"),
    pesoVentaKg: await getNumberSetting("lifecycle.peso_venta_kg"),
  };
}

export async function getFlockRules() {
  return {
    hensPerRooster: await getNumberSetting("flock.hens_per_rooster"),
  };
}

export async function getInventoryPrices() {
  return {
    birdPricePerKg: await getNumberSetting("inventory.bird_price_per_kg"),
    manurePricePerKg: await getNumberSetting("inventory.manure_price_per_kg"),
  };
}

export async function getEggValidationThreshold(): Promise<number> {
  return getNumberSetting("eggs.validation_threshold");
}

export async function getIncubationDays(): Promise<number> {
  return getNumberSetting("incubation.days");
}

export async function getIncubationRulesForSpecies(species: string): Promise<{ days: number; turnStopDaysBefore: number }> {
  const sp = (species || "gallina").trim().toLowerCase();
  const key = sp === "codorniz" ? "incubation.quail_days" : sp === "pato" ? "incubation.duck_days" : "incubation.days";
  const [days, turnStopDaysBefore] = await Promise.all([
    getNumberSetting(key),
    getNumberSetting("incubation.turn_stop_days_before"),
  ]);
  return { days, turnStopDaysBefore };
}

export async function getEggStorageThresholds() {
  const values = await getConfiguredNumbers([
    "eggs.storage_temp_min_c", "eggs.storage_temp_max_c",
    "eggs.storage_humidity_min_pct", "eggs.storage_humidity_max_pct",
  ]);
  return {
    minTempC: values["eggs.storage_temp_min_c"],
    maxTempC: values["eggs.storage_temp_max_c"],
    minHumidityPct: values["eggs.storage_humidity_min_pct"],
    maxHumidityPct: values["eggs.storage_humidity_max_pct"],
  };
}

export async function getSanitaryEmptyDays(): Promise<number> {
  return getNumberSetting("sanitary.empty_days");
}

export async function getFeedingHorizonDays(): Promise<number> {
  return getNumberSetting("feeding.prediction_horizon_days");
}

export async function getAlertThresholds() {
  const [productionDropPct, weightDeviationPct, uniformityTolerancePct] = await Promise.all([
    getNumberSetting("alerts.production_drop_pct"),
    getNumberSetting("alerts.weight_deviation_pct"),
    getNumberSetting("alerts.uniformity_tolerance_pct"),
  ]);
  return { productionDropPct, weightDeviationPct, uniformityTolerancePct };
}

export async function getHarvestDaysBySpecies(): Promise<Record<string, number>> {
  const [pollo, pato, codorniz, conejo, cuy] = await Promise.all([
    getNumberSetting("harvest.days_pollo"),
    getNumberSetting("harvest.days_pato"),
    getNumberSetting("harvest.days_codorniz"),
    getNumberSetting("harvest.days_conejo"),
    getNumberSetting("harvest.days_cuy"),
  ]);
  return { pollo, pato, codorniz, conejo, cuy };
}

export async function getExternalSyncConfig() {
  const values = await getSettings();
  const numberOrNull = (key: string) => values[key] ? Number(values[key]) : null;
  return {
    syncEnabled: values["external.sync_enabled"] === "true",
    weatherTtlHours: numberOrNull("external.weather_ttl_hours"),
    marketTtlHours: numberOrNull("external.market_ttl_hours"),
    autoAdjustFeedByWeather: values["external.auto_adjust_feed_by_weather"] === "true",
    daneMunicipalityCode: values["farm.dane_municipality_code"] ?? "",
  };
}

export async function getTaxAndFinanceDefaults() {
  const [uvtCop, finagroIbrEaPct, reteComprasThresholdUvt, reteAgroThresholdUvt] = await Promise.all([
    getNumberSetting("external.tax_uvt_cop"),
    getNumberSetting("external.finagro_ibr_ea_pct"),
    getNumberSetting("tax.retefuente_compras_threshold_uvt"),
    getNumberSetting("tax.retefuente_agro_threshold_uvt"),
  ]);
  return { uvtCop, finagroIbrEaPct, reteComprasThresholdUvt, reteAgroThresholdUvt };
}

export async function getTaxAndPayrollConfig() {
  const [
    uvtCop,
    ivaDefaultPct,
    ivaAgroPct,
    reteAgroPct,
    reteComprasPct,
    reteServiciosPct,
    icaDefaultPct,
    gmf4x1000Enabled,
    gmfRatePct,
    reteComprasThresholdUvt,
    reteAgroThresholdUvt,
    smlmvCop,
    transportAllowanceCop,
    transportAllowanceMaxSmlmv,
    daysPerMonth,
    hoursPerDay,
    weeksPerMonth,
    quincenasPerMonth,
    employerBurdenPct,
    workerDeductionPct,
    includeImputedOwnerLabor,
    ordinaryHoursPerMonth,
    ownerLaborMinutesPerInstallationPerCareDay,
    ownerLaborCleaningMinutesPerInstallationPerWeek,
    ownerLaborCoordinationMinutesPerWeek,
    ownerLaborSpeciesRuleValues,
  ] = await Promise.all([
    getNumberSetting("external.tax_uvt_cop"),
    getNumberSetting("tax.iva_default_pct"),
    getNumberSetting("tax.iva_agro_pct"),
    getNumberSetting("tax.retefuente_agro_pct"),
    getNumberSetting("tax.retefuente_compras_pct"),
    getNumberSetting("tax.retefuente_servicios_pct"),
    getNumberSetting("tax.ica_default_pct"),
    getBooleanSetting("tax.gmf_4x1000_enabled"),
    getNumberSetting("tax.gmf_rate_pct"),
    getNumberSetting("tax.retefuente_compras_threshold_uvt"),
    getNumberSetting("tax.retefuente_agro_threshold_uvt"),
    getNumberSetting("payroll.smlmv_cop"),
    getNumberSetting("payroll.transport_allowance_cop"),
    getNumberSetting("payroll.transport_allowance_max_smlmv"),
    getNumberSetting("payroll.days_per_month"),
    getNumberSetting("payroll.hours_per_day"),
    getNumberSetting("payroll.weeks_per_month"),
    getNumberSetting("payroll.quincenas_per_month"),
    getNumberSetting("payroll.employer_burden_pct"),
    getNumberSetting("payroll.worker_deduction_pct"),
    getBooleanSetting("payroll.include_imputed_owner_labor"),
    getNumberSetting("payroll.ordinary_hours_per_month"),
    getNumberSetting("payroll.owner_labor.minutes_per_installation_per_care_day"),
    getNumberSetting("payroll.owner_labor.cleaning_minutes_per_installation_per_week"),
    getNumberSetting("payroll.owner_labor.coordination_minutes_per_week"),
    Promise.all(
      DEFAULT_OWNER_LABOR_SPECIES_RULES.flatMap((rule) => {
        const keys = ownerLaborSpeciesSettingKeys(rule.species);
        return [
          getNumberSetting(keys.animalsPerGroup),
          getNumberSetting(keys.minutesPerGroupPerCareDay),
        ];
      }),
    ),
  ]);

  const ownerLaborSpeciesRules = DEFAULT_OWNER_LABOR_SPECIES_RULES.map((rule, index) => ({
    ...rule,
    animalsPerGroup: ownerLaborSpeciesRuleValues[index * 2],
    minutesPerGroupPerCareDay: ownerLaborSpeciesRuleValues[index * 2 + 1],
  }));

  const safeOrdinaryHoursPerMonth = Math.max(1, ordinaryHoursPerMonth);
  const ownerReferenceHourlyRateCop = Math.round(
    (
      smlmvCop * (1 + employerBurdenPct / 100)
      + transportAllowanceCop
    ) / safeOrdinaryHoursPerMonth,
  );

  return {
    uvtCop,
    ivaDefaultPct,
    ivaAgroPct,
    reteAgroPct,
    reteComprasPct,
    reteServiciosPct,
    icaDefaultPct,
    gmf4x1000Enabled,
    gmfRatePct,
    reteComprasThresholdUvt,
    reteAgroThresholdUvt,
    smlmvCop,
    dailySmlmvCop: Math.round(smlmvCop / Math.max(1, daysPerMonth)),
    transportAllowanceCop,
    transportAllowanceMaxSmlmv,
    daysPerMonth,
    hoursPerDay,
    weeksPerMonth,
    quincenasPerMonth,
    employerBurdenPct,
    workerDeductionPct,
    includeImputedOwnerLabor,
    ordinaryHoursPerMonth: safeOrdinaryHoursPerMonth,
    ownerReferenceHourlyRateCop,
    ownerLabor: {
      minutesPerInstallationPerCareDay: ownerLaborMinutesPerInstallationPerCareDay,
      cleaningMinutesPerInstallationPerWeek: ownerLaborCleaningMinutesPerInstallationPerWeek,
      coordinationMinutesPerWeek: ownerLaborCoordinationMinutesPerWeek,
      weeksPerMonth,
      speciesRules: ownerLaborSpeciesRules,
    },
  };
}

/** Helper para pruebas: permite inyectar valores sin tocar la DB. Parte de la referencia curada. */
export async function __setSettingsCacheForTests(values: Record<string, string> | null): Promise<void> {
  const farmId = getCurrentFarmId();
  if (!values) {
    cacheByFarm.delete(farmId);
    return;
  }
  const rows: StoredSettings = new Map(
    Object.entries({ ...(await getMasterReferenceValues()), ...values }).map(([key, value]) => [
      key,
      { value, confirmedAt: new Date() },
    ]),
  );
  cacheByFarm.set(farmId, { rows, loadedAt: Date.now() });
}
