import type { Metadata } from "next";
import { EnlaceArchivoRepo } from "@/components/FuenteRepo";
import Link from "next/link";
import { ArrowRight, BookOpen } from "lucide-react";
import { PublicPageShell } from "@/components/LegalPage";
import { GLOSARIO_TERMS, type GlosarioTerm } from "@/lib/glosario";
import { buildPageMetadata } from "@/lib/seo";

const TITLE = "Glosario técnico agropecuario";
const DESCRIPTION =
  "FCR, HD%, HAA%, PEPS, NTC 1240, gallinaza, punto de equilibrio y subsidio cruzado: qué significan, su fórmula real y dónde vive cada cálculo en BioCorral.";

export const metadata: Metadata = buildPageMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: "/glosario",
});

const GRUPOS: { id: GlosarioTerm["grupo"]; intro: string }[] = [
  {
    id: "Producción y postura",
    intro: "Los indicadores con los que se lee el desempeño diario de la parvada.",
  },
  {
    id: "Inventario y trazabilidad",
    intro: "Cómo se cuenta, clasifica y rota lo que produce y consume la granja.",
  },
  {
    id: "Finanzas de la granja",
    intro: "Los conceptos con los que se cuesta de verdad cada línea de negocio.",
  },
];

export default function GlosarioPage() {
  return (
    <PublicPageShell
      title="Glosario técnico"
      intro="Las siglas del galpón y de la contabilidad, explicadas en lenguaje llano. Cada término cita el código de su ficha de cálculo en el documento de fórmulas del producto —el mismo que usa la app— para que puedas verificar de dónde sale cada número."
      path="/glosario"
      description={DESCRIPTION}
      headerAction={{ href: "/registro", label: "Crear cuenta gratis" }}
    >
      <div className="space-y-10">
        {GRUPOS.map((grupo, grupoIndex) => (
          <section key={grupo.id} aria-labelledby={`glosario-${grupoIndex}`}>
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--iw-semantic-bg-feature)] font-mono text-xs font-bold text-[var(--iw-semantic-text-primary)]">
                {String(grupoIndex + 1).padStart(2, "0")}
              </span>
              <h2 id={`glosario-${grupoIndex}`} className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--iw-semantic-action-primary)]">
                {grupo.id}
              </h2>
            </div>
            <p className="mt-2 max-w-prose text-sm leading-relaxed text-[var(--iw-semantic-text-secondary)]">{grupo.intro}</p>

            <div className="mt-4 grid gap-4">
              {GLOSARIO_TERMS.filter((term) => term.grupo === grupo.id).map((term) => (
                <article key={term.termin} className="rounded-xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] p-5">
                  <h3 className="font-display text-xl font-bold text-[var(--iw-semantic-text-primary)]">
                    {term.termin}{" "}
                    <span className="font-mono text-sm font-medium text-[var(--iw-semantic-text-secondary)]">{term.alias}</span>
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--iw-semantic-text-secondary)]">{term.definicion}</p>
                  {term.formula ? (
                    <p className="mt-3 overflow-x-auto rounded-lg border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-subtle)] px-4 py-3 font-mono text-xs leading-relaxed text-[var(--iw-semantic-text-primary)]">
                      {term.formula}
                    </p>
                  ) : null}
                  <p className="mt-3 text-xs leading-relaxed text-[var(--iw-semantic-text-secondary)]">
                    Fuente del cálculo: <span className="font-mono font-semibold text-[var(--iw-semantic-text-primary)]">{term.codigos.join(" · ")}</span>{" "}
                    (documento de fórmulas de BioCorral{term.archivo ? <> · implementado en <EnlaceArchivoRepo archivo={term.archivo} /></> : ""}).
                  </p>
                  <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2">
                    {term.enlaces.map((enlace) => (
                      <Link key={enlace.href} href={enlace.href} className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[var(--iw-semantic-action-primary)] underline underline-offset-4">
                        <BookOpen size={16} aria-hidden="true" /> {enlace.label}
                      </Link>
                    ))}
                  </div>
                </article>
              ))}
            </div>
          </section>
        ))}

        <section aria-labelledby="glosario-limites" className="rounded-2xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-feature)] p-5 sm:p-7">
          <p className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--iw-semantic-action-primary)]">Qué no es este glosario</p>
          <h2 id="glosario-limites" className="mt-1 font-display text-2xl font-bold text-[var(--iw-semantic-text-primary)]">Consulta técnica, no asesoría</h2>
          <p className="mt-3 max-w-prose leading-relaxed text-[var(--iw-semantic-text-secondary)]">
            Las definiciones describen cómo calcula BioCorral y contra qué estándar; no reemplazan la norma completa ni una asesoría veterinaria o legal. Si un número de tu granja no cuadra con lo que ves en la app, revisa primero los parámetros de Configuración › Catálogos: son la fuente de los valores de respaldo.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link href="/funcionalidades" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[var(--iw-semantic-action-primary)] underline underline-offset-4">
              Ver los módulos donde viven estos cálculos <ArrowRight size={16} aria-hidden="true" />
            </Link>
            <Link href="/ayuda" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[var(--iw-semantic-action-primary)] underline underline-offset-4">
              Ir al centro de ayuda <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
        </section>
      </div>
    </PublicPageShell>
  );
}
