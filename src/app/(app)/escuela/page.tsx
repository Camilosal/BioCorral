import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Clock,
  Compass,
  ExternalLink,
  GraduationCap,
  Sprout,
} from "lucide-react";
import { runWithFarmContext } from "@/db/tenant-context";
import { getSessionUser } from "@/lib/auth";
import { FARM_PURPOSE_CATALOG, type FarmPurposeKey } from "@/lib/onboarding";
import { getProgressiveOnboardingState } from "@/lib/onboarding-server";
import { getSchoolCatalog } from "@/lib/school-catalog-repository";
import {
  FORMACION_FLAGSHIP_PROGRAM_SLUG,
  getRecommendedRouteIdsForPurposes,
  type SchoolAccessLevel,
  type SchoolCouplingMode,
  type SchoolCurriculumRoute,
  type SchoolMicroLesson,
} from "@/lib/school-curriculum";

export const dynamic = "force-dynamic";

const LEVEL_LABELS: Record<SchoolAccessLevel, string> = {
  L0_esencial: "Esencial · Gratis",
  L1_capsula: "Cápsula breve",
  L2_intro_gratis: "Inicio · Gratis",
  L3_microleccion: "Práctica rápida",
  L4_ruta: "Ruta guiada",
  L5_cohorte: "Acompañamiento",
};

const COUPLING_LABELS: Record<SchoolCouplingMode, string> = {
  app_native: "Se practica directo en BioCorral",
  hybrid: "Campo + registro en BioCorral",
  formacion_hub: "Se desarrolla en Formación y territorio",
};

const ROUTE_PATH_LABELS: Record<string, string> = {
  "/inicio": "Panel de inicio",
  "/planeacion/proyectos/p1": "Formulador de proyecto",
  "/ubicaciones": "Lugares y galpones",
  "/animales": "Animales y lotes",
  "/escanear": "Escáner de campo",
  "/configuracion/kit-campo": "Kit de campo",
  "/operaciones/activos": "Activos y equipos",
  "/operaciones/mantenimiento": "Mantenimiento",
  "/produccion/alimentacion": "Alimentación",
  "/inventarios/alimentacion": "Inventario de alimento",
  "/inventarios/insumos": "Insumos",
  "/almacen": "Bodega",
  "/sanidad/bioseguridad": "Bioseguridad",
  "/sanidad/alertas": "Alertas sanitarias",
  "/sanidad/calendario": "Calendario sanitario",
  "/produccion/mortalidad": "Mortalidad y bajas",
  "/produccion/huevos": "Producción de huevos",
  "/produccion/peso": "Control de peso",
  "/inventarios/huevos": "Inventario de huevos",
  "/inventarios/balance": "Balance general",
  "/produccion/incubacion": "Incubación",
  "/produccion/plan-parvada": "Plan de parvada",
  "/produccion/adquisiciones": "Adquisiciones",
  "/planeacion/calendario": "Calendario de granja",
  "/soberania": "Autoconsumo y hogar",
  "/finanzas": "Finanzas",
  "/finanzas/egresos": "Egresos",
  "/finanzas/presupuestos": "Presupuestos",
  "/analisis/reportes": "Reportes económicos",
  "/finanzas/ventas": "Ventas",
  "/finanzas/cuentas": "Cuentas por cobrar",
  "/contactos": "Clientes y red",
  "/operaciones/compostaje": "Compostaje",
  "/operaciones/gallinaza": "Manejo de gallinaza",
  "/inventarios/gallinaza": "Inventario de abono",
  "/analisis/kpis": "Indicadores de la granja",
  "/configuracion/usuarios": "Equipo y roles",
  "/exportar": "Respaldos y exportes",
  "/analisis/adopcion": "Seguimiento de adopción",
};

function renderRouteCard(
  route: SchoolCurriculumRoute,
  lessonsForRoute: SchoolMicroLesson[],
  isRecommended: boolean,
) {
  const primaryLesson =
    lessonsForRoute.find((l) => l.canonicalKey === route.inauguralLessonId || l.id === route.inauguralLessonId) ??
    lessonsForRoute[0];
  if (!primaryLesson) return null;

  const localHref = `/escuela/${route.id}/${primaryLesson.canonicalKey}`;
  const hubSsoHref = `/api/escuela/sso?lessonKey=${encodeURIComponent(primaryLesson.canonicalKey)}`;

  return (
    <article
      key={route.id}
      className={`rounded-2xl border bg-white p-5 flex flex-col justify-between gap-4 shadow-2xs transition-colors ${
        isRecommended
          ? "border-emerald-300 ring-1 ring-emerald-200/70"
          : "border-slate-200 hover:border-emerald-300"
      }`}
    >
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 font-bold text-emerald-800">
            <Sprout className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{route.title}</span>
          </span>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 font-medium text-slate-700">
              <Clock className="h-3 w-3" aria-hidden="true" />
              {primaryLesson.durationMinutes} min
            </span>
            <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 font-medium text-emerald-900">
              {LEVEL_LABELS[primaryLesson.level] || "Práctica guiada"}
            </span>
          </div>
        </div>

        <div>
          <h3 className="text-base font-bold text-slate-900">{primaryLesson.title}</h3>
          <p className="mt-1 text-xs text-slate-600">{route.objective}</p>
        </div>

        <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs">
          <p className="font-semibold text-slate-500">Pregunta de campo:</p>
          <p className="mt-0.5 font-medium text-slate-800">{primaryLesson.block1FieldQuestion}</p>
        </div>

        {lessonsForRoute.length > 1 && (
          <div className="space-y-1 text-xs">
            <p className="font-semibold text-slate-500">Prácticas rápidas en este módulo:</p>
            <ul className="space-y-1">
              {lessonsForRoute.map((lec) => (
                <li key={lec.canonicalKey}>
                  <Link
                    href={`/escuela/${route.id}/${lec.canonicalKey}`}
                    className="inline-flex items-center gap-1 text-emerald-800 hover:underline font-medium"
                  >
                    <ArrowRight className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>{lec.title}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
          <span className="rounded-md bg-amber-50 border border-amber-200/80 px-2 py-0.5 font-medium text-amber-900">
            {COUPLING_LABELS[route.couplingMode]}
          </span>
          {route.connectedModules.slice(0, 3).map((modHref) => (
            <Link
              key={modHref}
              href={modHref}
              className="rounded-md bg-slate-100 px-2 py-0.5 text-slate-700 hover:bg-emerald-50 hover:text-emerald-900"
            >
              {ROUTE_PATH_LABELS[modHref] || "Pantalla de la granja"}
            </Link>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
        <Link
          href={localHref}
          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 transition"
        >
          <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Ver práctica en contexto</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>

        <a
          href={hubSsoHref}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <span>Ampliar y certificar en Formación</span>
          <ExternalLink className="h-3 w-3" aria-hidden="true" />
        </a>
      </div>
    </article>
  );
}

export default async function EscuelaPage() {
  const [catalog, user] = await Promise.all([
    getSchoolCatalog(),
    getSessionUser().catch(() => null),
  ]);

  let userPurposes: FarmPurposeKey[] = [];
  let primaryPurpose: FarmPurposeKey | null = null;
  if (user?.farmId) {
    const onboarding = await runWithFarmContext(user.farmId, () =>
      getProgressiveOnboardingState({ evaluateTriggers: false, userId: user.id }),
    ).catch(() => null);
    userPurposes = onboarding?.config.purposes ?? [];
    primaryPurpose = onboarding?.config.primaryPurpose ?? null;
  }

  const recommendedIds = getRecommendedRouteIdsForPurposes(userPurposes, primaryPurpose);
  const recommendedSet = new Set(recommendedIds);
  const purposeLabelMap = new Map(FARM_PURPOSE_CATALOG.map((p) => [p.key, p.label]));

  const lessonsByRouteId = new Map<string, SchoolMicroLesson[]>();
  for (const lec of catalog.lessons) {
    const list = lessonsByRouteId.get(lec.routeId) ?? [];
    list.push(lec);
    lessonsByRouteId.set(lec.routeId, list);
  }

  const routesById = new Map(catalog.routes.map((r) => [r.id, r]));
  const recommendedRoutes = recommendedIds
    .map((id) => routesById.get(id))
    .filter((r): r is SchoolCurriculumRoute => Boolean(r));

  const flagshipLessonSlug =
    catalog.lessons[0]?.formacionLessonSlug || catalog.lessons[0]?.canonicalKey || "que-me-gustaria-que-funcionara-mejor";

  return (
    <div className="space-y-8">
      <header className="rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50 via-white to-amber-50/40 p-6 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-2 max-w-3xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-white px-3 py-1 text-xs font-semibold text-emerald-900">
              <GraduationCap className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
              <span>Escuela BioCorral · Ruta Maestra de Campo</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">
              Aprende a operar tu granja apoyándote en la app
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              Las microlecciones rápidas te guían justo donde operas sin duplicar registros; cuando quieras profundizar
              en criterios, simulaciones o certificar tu avance, puedes abrir la lección completa en Formación. Para
              dudas sobre botones o pantallas, consulta la{" "}
              <Link href="/guia" className="font-semibold text-emerald-800 underline hover:text-emerald-950">
                Guía de uso de la app
              </Link>
              .
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <a
              href={`/api/escuela/sso?redirect=${encodeURIComponent(`/aula/${FORMACION_FLAGSHIP_PROGRAM_SLUG}/${flagshipLessonSlug}`)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--iw-color-forest-dark)] px-4 py-2.5 text-xs font-semibold text-white shadow-xs hover:opacity-95 transition"
            >
              <span>Abrir mi Aula y Certificados en Formación</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>
        </div>
      </header>

      {recommendedRoutes.length > 0 && (
        <section className="space-y-4" aria-label="Tu ruta recomendada">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="inline-flex items-center gap-2 text-lg font-bold text-slate-900">
                <Compass className="h-5 w-5 text-emerald-700" aria-hidden="true" />
                <span>Tu ruta recomendada según tu propósito</span>
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Ordenada para:{" "}
                <strong className="text-emerald-900">
                  {userPurposes.map((k) => purposeLabelMap.get(k) || k).join(" · ")}
                </strong>
              </p>
            </div>
            <Link
              href="/configuracion/modulos"
              className="text-xs font-semibold text-emerald-800 hover:underline"
            >
              Ajustar mis objetivos
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {recommendedRoutes.map((route) =>
              renderRouteCard(route, lessonsByRouteId.get(route.id) ?? [], true),
            )}
          </div>
        </section>
      )}

      {catalog.stages.map((stage) => {
        const stageRoutes = catalog.routes.filter((r) => r.stageKey === stage.key);
        if (stageRoutes.length === 0) return null;

        return (
          <section key={stage.key} className="space-y-4" aria-label={stage.title}>
            <div className="border-b border-slate-200 pb-2">
              <h2 className="text-lg font-bold text-slate-900">
                {stage.order}. {stage.title}
              </h2>
              <p className="text-xs text-slate-600">{stage.description}</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {stageRoutes.map((route) =>
                renderRouteCard(
                  route,
                  lessonsByRouteId.get(route.id) ?? [],
                  recommendedSet.has(route.id),
                ),
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}
