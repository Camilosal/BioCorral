import type { AdoptionPurposeProgress } from "./adoption-progress";
import type { FarmPurposeKey } from "./onboarding";
import type { QuickCaptureMode } from "./quick-capture-events";

type Route = { label: string } & ({ href: string; capture?: never } | { capture: QuickCaptureMode; href?: never });

const actions: Record<FarmPurposeKey, Route> = {
  hogar: { label: "Registrar huevos y su destino", capture: "huevos" },
  ingresos: { label: "Registrar una venta", capture: "venta" },
  aprendizaje: { label: "Registrar una revisión", href: "/sanidad/control" },
  diversificacion: { label: "Registrar el inicio de una línea", href: "/produccion/adquisiciones" },
  sanidad_bienestar: { label: "Registrar una revisión de salud", href: "/sanidad/control" },
  sostenibilidad: { label: "Registrar alimento servido", capture: "alimentacion" },
  proyecto: { label: "Revisar el trabajo de hoy", href: "/operaciones/cierre" },
};

const outcomes: Record<FarmPurposeKey, Route> = {
  hogar: { label: "Ver el aporte al hogar", href: "/soberania" },
  ingresos: { label: "Revisar ingresos y gastos", href: "/finanzas" },
  aprendizaje: { label: "Ver mis revisiones", href: "/sanidad/control" },
  diversificacion: { label: "Revisar mis líneas productivas", href: "/animales" },
  sanidad_bienestar: { label: "Ver el historial de salud", href: "/sanidad/control" },
  sostenibilidad: { label: "Revisar existencias", href: "/almacen" },
  proyecto: { label: "Ver jornadas cerradas", href: "/operaciones/cierre" },
};

const dailyActions: Partial<Record<FarmPurposeKey, string>> = {
  hogar: "Registrar la recolección de hoy",
  sostenibilidad: "Registrar la ración de hoy",
};

export function resolveFarmJourneyNextStep({
  purposes, primaryPurpose, species, entries, today,
}: {
  purposes: readonly FarmPurposeKey[];
  primaryPurpose?: FarmPurposeKey | null;
  species: readonly string[];
  entries: readonly AdoptionPurposeProgress[];
  today: string;
}) {
  const primary = primaryPurpose && purposes.includes(primaryPurpose) ? primaryPurpose : purposes[0];
  if (!primary) return null;

  const progressByPurpose = new Map(entries.map((entry) => [entry.purpose, entry]));
  const primaryProgress = progressByPurpose.get(primary);
  const nextPurpose = primaryProgress?.status === "activated" && !primaryProgress.pendingEggs
    ? purposes.find((purpose) => purpose !== primary && progressByPurpose.get(purpose)?.status !== "activated")
    : undefined;
  const purpose = nextPurpose ?? primary;
  const progress = progressByPurpose.get(purpose);
  const date = progress?.lastActivityDate ?? "";
  const step = (phase: string, route: Route, description: string) => ({
    ...route, purpose, description, key: [purpose, phase, date, progress?.confirmedPeriods ?? 0].join(":"),
  });

  if (purpose === "hogar" && progress?.pendingEggs) {
    return step("destino", { label: "Revisar la recolección", href: "/produccion?tab=huevos" },
      progress.pendingEggs === 1
        ? "En tu última recolección quedó un huevo sin destino. Decide si va al hogar o a la venta."
        : `En tu última recolección quedaron ${progress.pendingEggs} huevos sin destino. Decide cuántos van al hogar y cuántos a la venta.`);
  }

  const canCollectEggs = species.some((item) => item === "gallina" || item === "codorniz");
  const action = purpose === "hogar" && !canCollectEggs
    ? { label: "Registrar consumo del hogar", href: "/soberania?nuevo=consumo" }
    : actions[purpose];
  const dailyLabel = purpose === "hogar" && !canCollectEggs ? undefined : dailyActions[purpose];
  if (!progress || progress.status === "waiting") {
    return step("inicio", action, nextPurpose
      ? "Tu propósito principal ya tiene actividad repetida. Empieza a registrar este otro propósito."
      : "Haz un primer registro para empezar a ver el avance de este propósito.");
  }
  if (dailyLabel && date && date < today) {
    return step("retomar", { ...action, label: dailyLabel },
      "Ya tienes actividad confirmada. Si hiciste esta tarea hoy, registra lo que ocurrió en esta jornada.");
  }
  if (progress.status === "first_value") {
    return step("primer-resultado", outcomes[purpose],
      "Tu primer registro ya está confirmado. Revisa qué aportó a tu propósito.");
  }
  return step("avance", outcomes[purpose], `Tienes actividad confirmada en ${progress.confirmedPeriods} jornadas o ciclos. Revisa el avance en tus registros.`);
}
