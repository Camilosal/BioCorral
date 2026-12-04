import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  ExternalLink,
  GraduationCap,
} from "lucide-react";
import { resolveFormacionStationQrUrl } from "@/lib/formacion-practice-bridge";
import { resolveRouteAndLessonFromCatalog } from "@/lib/school-catalog-repository";
import {
  FORMACION_FLAGSHIP_PROGRAM_SLUG,
  SCHOOL_STAGES,
  type SchoolInsightFamily,
  type SchoolNetworkCategory,
} from "@/lib/school-curriculum";

export const dynamic = "force-dynamic";

const INSIGHT_FAMILY_LABELS: Record<SchoolInsightFamily, string> = {
  huevos: "Recolección y postura",
  alimentacion: "Alimentación y bodega",
  mortalidad: "Bajas y alertas tempranas",
  venta: "Ventas y servicio al comprador",
  gasto: "Costos, egresos y margen",
  sanidad: "Sanidad y bioseguridad",
  reproduccion: "Bienestar, cría y lotes",
  incubacion: "Incubación y reemplazo",
  soberania: "Autoconsumo y disponibilidad familiar",
  compostaje: "Circularidad y aprovechamiento",
  registro: "Registro de campo y modo sin señal",
};

const NETWORK_CATEGORY_LABELS: Record<SchoolNetworkCategory, string> = {
  proveedores: "Proveedores de insumos",
  compradores: "Compradores y canales locales",
  tecnicos: "Acompañamiento técnico y veterinario",
  financiacion: "Gestión financiera y crédito",
  formacion: "Comunidad y tutores de Formación",
  programas: "Programas y alianzas rurales",
  comunidad_aprendices: "Intercambio entre productores",
};

export default async function EscuelaLeccionPage({
  params,
}: {
  params: Promise<{ routeId: string; lessonId: string }>;
}) {
  const { routeId, lessonId } = await params;
  const { catalog, route, lesson } = await resolveRouteAndLessonFromCatalog(routeId, lessonId);

  if (!route || !lesson || lesson.routeId !== route.id) {
    notFound();
  }

  const stage = SCHOOL_STAGES.find((s) => s.key === route.stageKey);
  const routeIdx = catalog.routes.findIndex((r) => r.id === route.id);
  const prevRoute = routeIdx > 0 ? catalog.routes[routeIdx - 1] : null;
  const nextRoute =
    routeIdx >= 0 && routeIdx < catalog.routes.length - 1
      ? catalog.routes[routeIdx + 1]
      : null;

  const siblingLessons = catalog.lessons.filter((l) => l.routeId === route.id);

  const ssoLessonHref = `/api/escuela/sso?lessonKey=${encodeURIComponent(lesson.canonicalKey)}`;
  const stationQrHref = resolveFormacionStationQrUrl({
    recursoSlug: route.formacionProgramSlug || FORMACION_FLAGSHIP_PROGRAM_SLUG,
    estacion: `granja_${route.id}`,
    modulo: route.id,
    leccion: lesson.formacionLessonSlug || lesson.canonicalKey,
  });

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/escuela"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-emerald-800"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Volver a la Ruta Maestra de la Escuela</span>
        </Link>

        <a
          href={ssoLessonHref}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--iw-color-forest-dark)] px-4 py-2 text-xs font-semibold text-white hover:opacity-95"
        >
          <span>Ampliar lección y certificar en Formación</span>
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
        </a>
      </div>

      {siblingLessons.length > 1 && (
        <nav
          aria-label="Otras microlecciones de este módulo"
          className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs"
        >
          <span className="font-semibold text-slate-600">En este módulo:</span>
          {siblingLessons.map((sib) => {
            const active = sib.canonicalKey === lesson.canonicalKey;
            return (
              <Link
                key={sib.canonicalKey}
                href={`/escuela/${route.id}/${sib.canonicalKey}`}
                className={`rounded-lg px-2.5 py-1 font-medium transition ${
                  active
                    ? "bg-emerald-700 text-white"
                    : "bg-white border border-slate-200 text-slate-700 hover:border-emerald-300"
                }`}
              >
                {sib.title}
              </Link>
            );
          })}
        </nav>
      )}

      <article className="rounded-2xl border border-slate-200 bg-white p-6 space-y-6 shadow-xs">
        <header className="space-y-2 border-b border-slate-100 pb-5">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-0.5 font-semibold text-emerald-900">
              <GraduationCap className="h-3.5 w-3.5" aria-hidden="true" />
              {stage ? `${stage.title} · ` : ""}{route.title}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-slate-700 font-medium">
              <Clock className="h-3 w-3" aria-hidden="true" />
              {lesson.durationMinutes} min
            </span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900">{lesson.title}</h1>
          <p className="text-sm text-slate-600">{route.objective}</p>
        </header>

        {/* Bloque 1 */}
        <section className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4">
          <p className="text-xs font-bold uppercase tracking-wider text-emerald-800">
            1. Pregunta de campo que resuelve
          </p>
          <p className="mt-1 text-base font-semibold text-slate-900">{lesson.block1FieldQuestion}</p>
        </section>

        {/* Bloques 2 y 4 */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <section className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
              2. Beneficio operativo
            </p>
            <p className="mt-1.5 text-sm text-slate-800 leading-relaxed">{lesson.block2LearningBenefit}</p>
          </section>

          <section className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
              4. Ejemplo por especie y etapa
            </p>
            <p className="mt-1.5 text-sm text-slate-800 leading-relaxed">{lesson.block4SpeciesStageExample}</p>
          </section>
        </div>

        {/* Bloque 3 */}
        <section className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
            3. Explicación directa de granja
          </p>
          <p className="mt-1.5 text-sm text-slate-800 leading-relaxed">{lesson.block3PlainExplanation}</p>
        </section>

        {/* Bloque 5 */}
        <section className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
            5. Comprobaciones observables en campo
          </p>
          <ul className="space-y-2">
            {lesson.block5Checklist.map((check) => (
              <li key={check} className="flex items-start gap-2.5 text-sm text-slate-700">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 mt-0.5 shrink-0" aria-hidden="true" />
                <span>{check}</span>
              </li>
            ))}
          </ul>
        </section>

        {/* Bloques 6 y 7 */}
        <section className="rounded-xl bg-emerald-900 text-white p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-emerald-200">
              Práctica: Hazlo en tu granja
            </p>
            <p className="mt-1 text-sm leading-relaxed">{lesson.block6PracticeTask}</p>
          </div>
          <Link
            href={lesson.block7PracticeModuleHref}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2.5 text-xs font-bold text-slate-900 hover:bg-amber-300 shrink-0"
          >
            <span>Ir a operar en la app</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </section>

        {/* Bloques 8, 9 y 10 */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <section className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <p className="font-bold uppercase tracking-wider text-slate-500">Seguimiento en tu operación</p>
            <p className="mt-1.5 font-semibold text-slate-800">
              {INSIGHT_FAMILY_LABELS[lesson.block8FollowUpInsightFamily] || "Pulso de la granja"}
            </p>
          </section>

          <section className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <p className="font-bold uppercase tracking-wider text-slate-500">Apoyo y red territorial</p>
            <p className="mt-1.5 font-semibold text-slate-800">
              {NETWORK_CATEGORY_LABELS[lesson.block9NetworkCategory] || "Apoyo técnico"}
            </p>
          </section>

          <section className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-1.5">
            <p className="font-bold uppercase tracking-wider text-slate-500">Manual y referencia</p>
            <p className="text-slate-700">{lesson.block10EditorialMeta.reviewedBy}</p>
            <div className="flex flex-wrap gap-3 pt-1">
              <Link
                href={`/guia/${lesson.block10EditorialMeta.appGuideSlug}`}
                className="inline-flex items-center gap-1 font-semibold text-emerald-800 hover:underline"
              >
                <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Manual paso a paso en la app</span>
              </Link>
              {lesson.block10EditorialMeta.normCode && (
                <Link href="/analisis/normas" className="font-semibold text-slate-700 hover:underline">
                  Norma: {lesson.block10EditorialMeta.normCode}
                </Link>
              )}
              <a
                href={stationQrHref}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-indigo-800 hover:underline"
              >
                Ficha QR de estación ↗
              </a>
            </div>
          </section>
        </div>
      </article>

      <nav className="flex flex-wrap items-center justify-between gap-3 pt-2" aria-label="Navegación entre módulos">
        {prevRoute ? (
          <Link
            href={`/escuela/${prevRoute.id}/${prevRoute.inauguralLessonId}`}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Anterior: {prevRoute.title}</span>
          </Link>
        ) : (
          <span />
        )}

        {nextRoute && (
          <Link
            href={`/escuela/${nextRoute.id}/${nextRoute.inauguralLessonId}`}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <span>Siguiente: {nextRoute.title}</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        )}
      </nav>
    </div>
  );
}
