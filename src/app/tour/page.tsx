import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, BookOpen, CircleSlash2, ListChecks } from "lucide-react";
import { PublicPageShell } from "@/components/LegalPage";
import { guides } from "@/lib/guide-data";
import { TOUR_LIMITS, TOUR_STEPS } from "@/lib/product-tour";
import { buildPageMetadata } from "@/lib/seo";

const TITLE = "Tour del producto: tu primera semana en BioCorral";
const DESCRIPTION =
  "Seis pantallas reales de BioCorral en el orden de trabajo de la primera semana: Inicio, escala, rutina del día, huevos, alimentación y cierre auditable.";

export const metadata: Metadata = buildPageMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: "/tour",
  ogImage: "/images/guia/tour-inicio.webp",
  ogImageAlt: "Inicio de BioCorral con el resumen del día, la lista Requiere atención y los accesos directos del trabajo diario",
});

export default function TourPage() {
  return (
    <PublicPageShell
      title="Tour del producto"
      intro="Este recorrido sigue el mismo hilo que la app te propone en tu primera semana —«Arranque, rutina diaria y cierre»—: seis pantallas en el orden en que se usan, cada una con su captura real, lo que muestra y lo que haces ahí."
      path="/tour"
      description={DESCRIPTION}
      headerAction={{ href: "/registro", label: "Crear cuenta gratis" }}
    >
      <div className="space-y-10">
        {TOUR_STEPS.map((step, index) => {
          const guide = guides.find((item) => item.slug === step.guiaSlug);
          return (
            <section key={step.slug} aria-labelledby={`tour-${step.slug}`}>
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--iw-semantic-bg-feature)] font-mono text-xs font-bold text-[var(--iw-semantic-text-primary)]">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <p className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--iw-semantic-action-primary)]">
                  {step.momento} · {step.pantalla}
                </p>
              </div>
              <h2 id={`tour-${step.slug}`} className="mt-1 font-display text-2xl font-bold text-[var(--iw-semantic-text-primary)]">
                {step.pantalla} <span className="font-mono text-sm font-medium text-[var(--iw-semantic-text-secondary)]">{step.ruta}</span>
              </h2>

              <figure className="mt-3 overflow-hidden rounded-xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)]">
                <Image
                  src={step.captura.src}
                  alt={step.captura.alt}
                  width={step.captura.dims.width}
                  height={step.captura.dims.height}
                  sizes="(max-width: 767px) 100vw, 1160px"
                  className="w-full"
                />
              </figure>

              <div className="mt-4 grid gap-4 md:grid-cols-2">
                <div className="rounded-xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] p-4">
                  <h3 className="font-bold text-[var(--iw-semantic-text-primary)]">Lo que muestra la pantalla</h3>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--iw-semantic-text-secondary)]">{step.muestra}</p>
                </div>
                <div className="rounded-xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] p-4">
                  <h3 className="font-bold text-[var(--iw-semantic-text-primary)]">Lo que haces ahí</h3>
                  <ul className="mt-2 grid gap-2">
                    {step.acciones.map((accion) => (
                      <li key={accion} className="flex items-start gap-2 text-sm leading-relaxed text-[var(--iw-semantic-text-secondary)]">
                        <ListChecks className="mt-1 h-4 w-4 shrink-0 text-[var(--iw-semantic-action-primary)]" aria-hidden="true" />
                        {accion}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              {guide ? (
                <Link
                  href={`/guia/${guide.slug}`}
                  className="mt-3 inline-flex min-h-12 items-center gap-2 rounded-xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] px-4 text-sm font-semibold text-[var(--iw-semantic-action-primary)] underline underline-offset-4"
                >
                  <BookOpen size={16} aria-hidden="true" /> Guía de esta pantalla: {guide.title}
                </Link>
              ) : null}
            </section>
          );
        })}

        <section aria-labelledby="tour-limites" className="rounded-2xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-feature)] p-5 sm:p-7">
          <div className="flex items-start gap-3">
            <CircleSlash2 className="mt-1 h-5 w-5 shrink-0 text-[var(--iw-semantic-action-primary)]" aria-hidden="true" />
            <div>
              <p className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--iw-semantic-action-primary)]">Los límites, dichos de frente</p>
              <h2 id="tour-limites" className="mt-1 font-display text-2xl font-bold text-[var(--iw-semantic-text-primary)]">Lo que este tour no cubre</h2>
              <ul className="mt-3 grid gap-2">
                {TOUR_LIMITS.map((limite) => (
                  <li key={limite} className="flex items-start gap-2 leading-relaxed text-[var(--iw-semantic-text-secondary)]">
                    <ListChecks className="mt-1 h-4 w-4 shrink-0 text-[var(--iw-semantic-action-primary)]" aria-hidden="true" />
                    {limite}
                  </li>
                ))}
              </ul>
              <div className="mt-4 flex flex-wrap gap-3">
                <Link href="/demo" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[var(--iw-semantic-action-primary)] underline underline-offset-4">
                  Probar la demo con datos de ejemplo <ArrowRight size={16} aria-hidden="true" />
                </Link>
                <Link href="/funcionalidades" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[var(--iw-semantic-action-primary)] underline underline-offset-4">
                  Ver todos los módulos <ArrowRight size={16} aria-hidden="true" />
                </Link>
                <Link href="/guia" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[var(--iw-semantic-action-primary)] underline underline-offset-4">
                  Ir a la guía de uso <ArrowRight size={16} aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        </section>
      </div>
    </PublicPageShell>
  );
}
