import stages from "./stage-nutrition-references.json";
import type { StageNutritionRequirement } from "@/lib/feeding/nutrition-validator";
import type { SettingDef } from "@/lib/settings";

const fields = {
  dailyIntakeMinG: ["Ración mínima", "g/animal/día", 10000],
  dailyIntakeMaxG: ["Ración máxima", "g/animal/día", 10000],
  proteinDmMinPct: ["Proteína mínima", "% MS", 100],
  proteinDmMaxPct: ["Proteína máxima", "% MS", 100],
  energyKcalKgDmMin: ["Energía mínima", "kcal/kg MS", 10000],
  energyKcalKgDmMax: ["Energía máxima", "kcal/kg MS", 10000],
  calciumDmMinPct: ["Calcio mínimo", "% MS", 100],
  calciumDmMaxPct: ["Calcio máximo", "% MS", 100],
  availablePhosphorusDmMinPct: ["Fósforo disponible mínimo", "% MS", 100],
  fiberDmMinPct: ["Fibra mínima", "% MS", 100],
  fiberDmMaxPct: ["Fibra máxima", "% MS", 100],
  freshShareMaxPct: ["Proporción máxima en fresco", "%", 100],
} as const;

type Field = keyof typeof fields;
const keys = Object.keys(fields) as Field[];
export const NUTRITION_STAGES = stages as readonly StageNutritionRequirement[];
export const nutritionGroup = (stage: StageNutritionRequirement) => `Nutrición · ${stage.stageLabel}`;
const settingKey = (stage: StageNutritionRequirement, field: Field) => `nutrition.${stage.stageKey}.${field}`;

export const NUTRITION_SETTINGS = NUTRITION_STAGES.flatMap((stage) =>
  keys.flatMap((field) => {
    const value = stage[field];
    if (value === undefined) return [];
    const [label, unit, max] = fields[field];
    return [{
      definition: {
        key: settingKey(stage, field), label, unit, max, min: 0, type: "number",
        group: nutritionGroup(stage), description: `Referencia de ${stage.stageLabel}. Fuente base: ${stage.source}.`,
      } satisfies SettingDef,
      value: String(value),
    }];
  }),
);

const ranges = [
  ["dailyIntakeMinG", "dailyIntakeMaxG"], ["proteinDmMinPct", "proteinDmMaxPct"],
  ["energyKcalKgDmMin", "energyKcalKgDmMax"], ["calciumDmMinPct", "calciumDmMaxPct"],
  ["fiberDmMinPct", "fiberDmMaxPct"],
] as const;
export const NUTRITION_BOUNDS = NUTRITION_STAGES.flatMap((stage) =>
  ranges.filter(([min, max]) => stage[min] !== undefined && stage[max] !== undefined)
    .map(([min, max]) => [settingKey(stage, min), settingKey(stage, max)]),
);

export function applyConfirmedNutrition(
  stage: StageNutritionRequirement,
  values: Readonly<Record<string, string>>,
): StageNutritionRequirement | null {
  const confirmed = { ...stage };
  for (const field of keys) {
    if (stage[field] === undefined) continue;
    const raw = values[settingKey(stage, field)];
    if (!raw?.trim() || !Number.isFinite(Number(raw))) return null;
    confirmed[field] = Number(raw);
  }
  return { ...confirmed, source: "Configuración de la granja" };
}
