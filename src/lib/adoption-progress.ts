import type { FarmPurposeKey } from "./onboarding";
import { buildEggEconomicContract } from "./economic-contract";

export const ADOPTION_ACTIONS = {
  "/api/produccion/huevos": ["hogar"],
  "/api/soberania": ["hogar"],
  "/api/finanzas/finanzas": ["ingresos"],
  "/api/finanzas/finanzas/ventas": ["ingresos"],
  "/api/finanzas/finanzas/ventas-aves": ["ingresos"],
  "/api/produccion/carne/ventas": ["ingresos"],
  "/api/produccion/gallinaza/ventas": ["ingresos"],
  "/api/sanidad/control": ["aprendizaje", "sanidad_bienestar"],
  "/api/produccion/adquisiciones": ["diversificacion"],
  "/api/produccion/reproduccion": ["sanidad_bienestar"],
  "/api/produccion/incubacion": ["sanidad_bienestar"],
  "/api/produccion/alimentacion/movimientos": ["sostenibilidad"],
  "/api/operaciones/compostaje": ["sostenibilidad"],
  "/api/operaciones/cierre-diario": ["proyecto"],
} satisfies Record<string, FarmPurposeKey[]>;

type ActionPath = keyof typeof ADOPTION_ACTIONS;

interface ConfirmedAction {
  path: string;
  date: string;
  recordId: string;
  response: Record<string, unknown>;
}

export function summarizeAdoption(actions: ConfirmedAction[], purposes: FarmPurposeKey[]) {
  const firstByRecord = new Set<string>();
  const periods = new Map<FarmPurposeKey | "neutral", Set<string>>();
  const lastDates = new Map<FarmPurposeKey | "neutral", string>();
  let latestEgg: ConfirmedAction | undefined;
  for (const purpose of purposes.length ? purposes : ["neutral" as const]) periods.set(purpose, new Set());
  const confirm = (purpose: FarmPurposeKey | "neutral", period: string, date: string) => {
    const values = periods.get(purpose);
    if (!values) return;
    values.add(period);
    if (date > (lastDates.get(purpose) ?? "")) lastDates.set(purpose, date);
  };

  for (const action of actions) {
    if (!Object.hasOwn(ADOPTION_ACTIONS, action.path)) continue;
    if (action.path === "/api/produccion/alimentacion/movimientos" &&
      (action.response.isEntry !== false || !["consumo_manual", "consumo_programa", "uso_interno", "merma"].includes(String(action.response.movementType)))) continue;
    const key = action.path + ":" + action.recordId;
    if (firstByRecord.has(key)) continue;
    firstByRecord.add(key);
    confirm("neutral", action.date, action.date);
    if (action.path === "/api/produccion/huevos" && (!latestEgg || action.date > latestEgg.date)) {
      latestEgg = action;
    }

    for (const purpose of ADOPTION_ACTIONS[action.path as ActionPath]) {
      if (purpose === "hogar" && action.path === "/api/produccion/huevos" &&
        !(Number(action.response.quantityAutoconsumo ?? 0) > 0)) continue;
      if (purpose === "sanidad_bienestar" && (action.path === "/api/produccion/reproduccion" || action.path === "/api/produccion/incubacion")) {
        const cycle = action.path === "/api/produccion/incubacion" || action.response.eventType === "empadre"
          ? action.recordId : action.response.parentEventId;
        if (typeof cycle === "string") confirm(purpose, cycle, action.date);
        continue;
      }
      confirm(purpose, action.date, action.date);
    }
  }

  const egg = latestEgg?.response;
  const quantity = (value: unknown) => typeof value === "number" && Number.isFinite(value) ? Math.max(0, value) : 0;
  const pendingEggs = egg && latestEgg ? buildEggEconomicContract({
    date: latestEgg.date,
    useful: quantity(egg.totalCollected) - quantity(egg.broken) - quantity(egg.discarded) - quantity(egg.forIncubation),
    household: quantity(egg.quantityAutoconsumo),
    saleable: quantity(egg.quantityExcedente),
    referencePrice: null,
    feedCost: null,
  }).destinations.pending : 0;

  return [...periods].map(([purpose, values]) => ({
    purpose,
    confirmedPeriods: values.size,
    status: values.size > 1 ? "activated" as const : values.size === 1 ? "first_value" as const : "waiting" as const,
    lastActivityDate: lastDates.get(purpose) ?? null,
    pendingEggs: purpose === "hogar" ? pendingEggs : 0,
  }));
}

export type AdoptionPurposeProgress = ReturnType<typeof summarizeAdoption>[number];
