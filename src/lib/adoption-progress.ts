import type { FarmPurposeKey } from "./onboarding";

export const ADOPTION_ACTIONS = {
  "/api/produccion/huevos": ["hogar"],
  "/api/soberania": ["hogar"],
  "/api/finanzas/finanzas": ["ingresos"],
  "/api/finanzas/finanzas/ventas": ["ingresos"],
  "/api/finanzas/finanzas/ventas-aves": ["ingresos"],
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
  for (const purpose of purposes.length ? purposes : ["neutral" as const]) periods.set(purpose, new Set());

  for (const action of actions) {
    if (!Object.hasOwn(ADOPTION_ACTIONS, action.path)) continue;
    if (action.path === "/api/produccion/alimentacion/movimientos" &&
      (action.response.isEntry !== false || !["consumo_manual", "consumo_programa", "uso_interno", "merma"].includes(String(action.response.movementType)))) continue;
    const key = action.path + ":" + action.recordId;
    if (firstByRecord.has(key)) continue;
    firstByRecord.add(key);
    periods.get("neutral")?.add(action.date);

    for (const purpose of ADOPTION_ACTIONS[action.path as ActionPath]) {
      if (purpose === "hogar" && action.path === "/api/produccion/huevos" &&
        !(Number(action.response.quantityAutoconsumo ?? 0) > 0)) continue;
      if (purpose === "sanidad_bienestar" && (action.path === "/api/produccion/reproduccion" || action.path === "/api/produccion/incubacion")) {
        const cycle = action.path === "/api/produccion/incubacion" || action.response.eventType === "empadre"
          ? action.recordId : action.response.parentEventId;
        if (typeof cycle === "string") periods.get(purpose)?.add(cycle);
        continue;
      }
      periods.get(purpose)?.add(action.date);
    }
  }

  return [...periods].map(([purpose, values]) => ({
    purpose,
    confirmedPeriods: values.size,
    status: values.size > 1 ? "activated" : values.size === 1 ? "first_value" : "waiting",
  }));
}
