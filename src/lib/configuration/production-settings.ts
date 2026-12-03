import type { SettingDef } from "@/lib/settings";

export const INCUBATION_SETTING_KEYS = {
  gallina: { days: "incubation.days", temp: "incubation.hen_temp_c", humidity: "incubation.hen_humidity_pct" },
  codorniz: { days: "incubation.quail_days", temp: "incubation.quail_temp_c", humidity: "incubation.quail_humidity_pct" },
  pato: { days: "incubation.duck_days", temp: "incubation.duck_temp_c", humidity: "incubation.duck_humidity_pct" },
} as const;
export type IncubationSpecies = keyof typeof INCUBATION_SETTING_KEYS;
export const INCUBATION_HATCH_TARGET_KEY = "incubation.hatch_target_pct";
export const INCUBATION_TURN_STOP_KEY = "incubation.turn_stop_days_before";

export const REPRODUCTION_SETTING_KEYS = {
  conejo: {
    gestation: "reproduction.rabbit_gestation_days",
    palpation: "reproduction.rabbit_palpation_day",
    nestbox: "reproduction.rabbit_nestbox_day",
    weaning: "reproduction.rabbit_weaning_days",
    parities: "reproduction.rabbit_max_parities",
  },
  cuy: {
    gestation: "reproduction.guinea_pig_gestation_days",
    palpation: "reproduction.guinea_pig_palpation_day",
    nestbox: "reproduction.guinea_pig_nestbox_day",
    weaning: "reproduction.guinea_pig_weaning_days",
    parities: "reproduction.guinea_pig_max_parities",
  },
} as const;
export const COMPOST_CUSTOM_CARBON_KEY = "compost.custom_carbon_pct";
export const ELITE_DAM_GAIN_KEY = "reproduction.elite_dam_gain_g_day";

const incubation = (Object.keys(INCUBATION_SETTING_KEYS) as IncubationSpecies[]).flatMap((species) => [
  { key: INCUBATION_SETTING_KEYS[species].temp, label: `Temperatura de incubación · ${species}`, unit: "°C", min: 0, max: 60, type: "number" as const },
  { key: INCUBATION_SETTING_KEYS[species].humidity, label: `Humedad relativa de incubación · ${species}`, unit: "%", min: 0, max: 100, type: "number" as const },
]).map((def) => ({ ...def, group: "Incubación", description: "Valor objetivo por especie para nuevas incubaciones." }));

const reproduction = Object.entries(REPRODUCTION_SETTING_KEYS).flatMap(([species, keys]) => [
  { key: keys.gestation, label: "Duración de la gestación", unit: "días", max: 365 },
  { key: keys.palpation, label: "Día de palpación", unit: "días", max: 365 },
  { key: keys.nestbox, label: "Día de instalación de nidal", unit: "días", max: 365 },
  { key: keys.weaning, label: "Edad de destete de referencia", unit: "días", max: 365 },
  { key: keys.parities, label: "Umbral de revisión por partos", unit: "partos", max: 50 },
].map((def) => ({ ...def, label: `${def.label} · ${species}` }))).map((def) => ({
  ...def, min: 1, type: "integer" as const, group: "Reproducción", description: "Referencia por especie para la agenda y las alertas reproductivas.",
}));

export const PRODUCTION_SETTING_DEFS: SettingDef[] = [
  ...incubation,
  { key: INCUBATION_HATCH_TARGET_KEY, label: "Meta de eclosión sobre huevos fértiles", description: "Meta para evaluar el porcentaje de eclosión cuando se ha medido la fertilidad.", group: "Incubación", unit: "%", min: 0, max: 100, type: "number" },
  ...reproduction,
  { key: COMPOST_CUSTOM_CARBON_KEY, label: "Proporción de material carbonoso para mezcla personalizada", description: "Porcentaje sobre el peso total de gallinaza y mortalidad cuando se selecciona Otra formulación y falta el peso medido de carbono.", group: "Compostaje", unit: "%", min: 0, max: 100, type: "number" },
  { key: ELITE_DAM_GAIN_KEY, label: "Umbral de ganancia diaria para madre élite", description: "Ganancia diaria de la camada en lactancia o destete.", group: "Reproducción", unit: "g/día", min: 1, max: 10000, type: "number" },
];
