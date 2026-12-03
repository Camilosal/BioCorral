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
import {
  resolveFormacionStationQrUrl,
} from "@/lib/formacion-practice-bridge";
import {
  SCHOOL_CURRICULUM_ROUTES,
  SCHOOL_MICROLESSONS,
  getSchoolMicroLessonById,
  getSchoolRouteById,
  resolveFormacionRouteSlug,
} from "@/lib/school-curriculum";

export default async function EscuelaLeccionPage({
  params,
}: {
  params: Promise<{ routeId: string; lessonId: string }>;
}) {
  const { routeId, lessonId } = await params;
  const route = getSchoolRouteById(routeId);
  const lesson = getSchoolMicroLessonById(lessonId);

  if (!route || !lesson || lesson.routeId !== route.id) {
    notFound();
  }

  const routeIdx = SCHOOL_CURRICULUM_ROUTES.findIndex((r) => r.id === route.id);
  const prevRoute = routeIdx > 0 ? SCHOOL_CURRICULUM_ROUTES[routeIdx - 1] : null;
  const nextRoute =
    routeIdx >= 0 && routeIdx < SCHOOL_CURRICULUM_ROUTES.length - 1
      ? SCHOOL_CURRICULUM_ROUTES[routeIdx + 1]
      : null;

  const ssoLessonHref = `/api/escuela/sso?lessonId=${encodeURIComponent(lesson.id)}`;
  const formacionRouteSlug = resolveFormacionRouteSlug(route.id);
  const stationQrHref = resolveFormacionStationQrUrl({
    recursoSlug: formacionRouteSlug,
    estacion: `granja_${route.id}`,
  });

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/escuela"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-emerald-800"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Volver a las 8 rutas de la Escuela</span>
        </Link>

        <a
          href={ssoLessonHref}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--iw-color-forest-dark)] px-4 py-2 text-xs font-semibold text-white hover:opacity-95"
        >
          <span>Guardar avance y certificar en Formación Hub</span>
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
        </a>
      </div>

      <article className="rounded-2xl border border-slate-200 bg-white p-6 space-y-6 shadow-xs">
        <header className="space-y-2 border-b border-slate-100 pb-5">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-0.5 font-semibold text-emerald-900">
              <GraduationCap className="h-3.5 w-3.5" aria-hidden="true" />
              Ruta {routeIdx + 1}: {route.title}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-slate-700 font-medium">
              <Clock className="h-3 w-3" aria-hidden="true" />
              {lesson.durationMinutes} min
            </span>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-slate-600 font-mono">
              {lesson.id}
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
              6–7. Práctica: Hazlo en tu granja
            </p>
            <p className="mt-1 text-sm leading-relaxed">{lesson.block6PracticeTask}</p>
          </div>
          <Link
            href={lesson.block7PracticeModuleHref}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2.5 text-xs font-bold text-slate-900 hover:bg-amber-300 shrink-0"
          >
            <span>Ir al módulo ({lesson.block7PracticeModuleHref})</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </section>

        {/* Bloques 8, 9 y 10 */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <section className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <p className="font-bold uppercase tracking-wider text-slate-500">8. Seguimiento automático</p>
            <p className="mt-1.5 text-slate-800">
              Familia de tarjeta de pulso:{" "}
              <span className="font-mono font-semibold">{lesson.block8FollowUpInsightFamily}</span>
            </p>
          </section>

          <section className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <p className="font-bold uppercase tracking-wider text-slate-500">9. Red territorial</p>
            <p className="mt-1.5 text-slate-800">
              Categoría en Mi Red:{" "}
              <span className="font-mono font-semibold">{lesson.block9NetworkCategory}</span>
            </p>
          </section>

          <section className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-1.5">
            <p className="font-bold uppercase tracking-wider text-slate-500">10. Trazabilidad y manual</p>
            <p className="text-slate-700">
              Versión <span className="font-mono">{lesson.block10EditorialMeta.version}</span> ·{" "}
              {lesson.block10EditorialMeta.reviewedBy}
            </p>
            <p className="text-slate-600">{lesson.block10EditorialMeta.sources.join(" · ")}</p>
            <div className="flex flex-wrap gap-3 pt-1">
              <Link
                href={`/guia/${lesson.block10EditorialMeta.appGuideSlug}`}
                className="inline-flex items-center gap-1 font-semibold text-emerald-800 hover:underline"
              >
                <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Manual de uso (/guia/{lesson.block10EditorialMeta.appGuideSlug})</span>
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
                Ficha QR estación ↗
              </a>
            </div>
          </section>
        </div>
      </article>

      <nav className="flex flex-wrap items-center justify-between gap-3 pt-2" aria-label="Navegación entre rutas">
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
