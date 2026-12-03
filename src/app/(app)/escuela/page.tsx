import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Clock,
  ExternalLink,
  GraduationCap,
  Sprout,
} from "lucide-react";
import {
  FORMACION_FLAGSHIP_PROGRAM_SLUG,
  SCHOOL_CURRICULUM_ROUTES,
  SCHOOL_MICROLESSONS,
  type SchoolAccessLevel,
} from "@/lib/school-curriculum";

const LEVEL_LABELS: Record<SchoolAccessLevel, string> = {
  L0_esencial: "Esencial · Gratis",
  L1_capsula: "Cápsula contextual",
  L2_intro_gratis: "Intro · Gratis",
  L3_microleccion: "Microlección",
  L4_ruta: "Ruta guiada",
  L5_cohorte: "Cohorte",
};

export default function EscuelaPage() {
  const lessonsById = new Map(SCHOOL_MICROLESSONS.map((l) => [l.id, l]));

  return (
    <div className="space-y-6">
      <header className="rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50 via-white to-amber-50/40 p-6 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-2 max-w-3xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-white px-3 py-1 text-xs font-semibold text-emerald-900">
              <GraduationCap className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
              <span>Escuela BioCorral · Formación aplicada de campo</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">
              Aprende a operar tu granja apoyándote en la app
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              8 rutas prácticas con fichas de 10 bloques sobre manejo animal, nutrición, sanidad, calidad, costos,
              comercialización, operación offline y compostaje. Para ver pantallas y botones del software, visita la{" "}
              <Link href="/guia" className="font-semibold text-emerald-800 underline hover:text-emerald-950">
                Guía de uso de la app
              </Link>
              .
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <a
              href={`/api/escuela/sso?redirect=${encodeURIComponent(`/aula/${FORMACION_FLAGSHIP_PROGRAM_SLUG}/esc-manejo-espacio-v1`)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--iw-color-forest-dark)] px-4 py-2.5 text-xs font-semibold text-white shadow-xs hover:opacity-95 transition"
            >
              <span>Abrir mi Aula y Certificados en Formación Hub</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>
        </div>
      </header>

      <section className="grid grid-cols-1 md:grid-cols-2 gap-5" aria-label="Rutas curriculares de la Escuela">
        {SCHOOL_CURRICULUM_ROUTES.map((route, idx) => {
          const lesson = lessonsById.get(route.inauguralLessonId) ?? SCHOOL_MICROLESSONS[0];
          const localHref = `/escuela/${route.id}/${lesson.id}`;
          const hubSsoHref = `/api/escuela/sso?lessonId=${encodeURIComponent(lesson.id)}`;

          return (
            <article
              key={route.id}
              className="rounded-2xl border border-slate-200 bg-white p-5 flex flex-col justify-between gap-4 shadow-2xs hover:border-emerald-300 transition-colors"
            >
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-bold uppercase tracking-wider text-emerald-800">
                    <Sprout className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Ruta {idx + 1} · {route.title}</span>
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 font-medium text-slate-700">
                      <Clock className="h-3 w-3" aria-hidden="true" />
                      {lesson.durationMinutes} min
                    </span>
                    <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 font-medium text-emerald-900">
                      {LEVEL_LABELS[lesson.level] || lesson.level}
                    </span>
                  </div>
                </div>

                <div>
                  <h2 className="text-base font-bold text-slate-900">{lesson.title}</h2>
                  <p className="mt-1 text-xs text-slate-600">{route.objective}</p>
                </div>

                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs">
                  <p className="font-semibold text-slate-500">Pregunta de campo:</p>
                  <p className="mt-0.5 font-medium text-slate-800">{lesson.block1FieldQuestion}</p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                  <span className="font-medium">Módulos conectados:</span>
                  {route.connectedModules.map((modHref) => (
                    <Link
                      key={modHref}
                      href={modHref}
                      className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-slate-700 hover:bg-emerald-50 hover:text-emerald-900"
                    >
                      {modHref}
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
                  <span>Abrir ficha de 10 bloques</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>

                <a
                  href={hubSsoHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <span>Practicar y certificar en Hub</span>
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              </div>
            </article>
          );
        })}
      </section>
    </div>
  );
}
