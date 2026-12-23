import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, PawPrint } from "lucide-react";
import { CANONICAL_SPECIES, SpeciesIllustration } from "@/components/illustrations/SpeciesFieldIllustrations";
import { PublicPageShell } from "@/components/LegalPage";
import { buildPageMetadata } from "@/lib/seo";
import { SPECIES_PAGES } from "@/lib/species-pages";

const TITLE = "Especies que gestiona BioCorral · Gallina, pollo, codorniz, pato, conejo y cuy";
const DESCRIPTION =
  "Qué registra y qué calcula BioCorral en cada especie: ponedoras, pollos de engorde, codornices, patos, conejos y cuyes, con sus parámetros reales.";

export const metadata: Metadata = buildPageMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: "/especies",
  ogImage: "/images/guia/inicio-dashboard.webp",
  ogImageAlt: "Panel de BioCorral con la gestión de seis especies en una granja mixta",
});

const ILUSTRATION_ID: Record<string, string> = {
  "gallina-ponedora": "gallina",
  "pollo-de-engorde": "pollo",
  codorniz: "codorniz",
  pato: "pato",
  conejo: "conejo",
  cuy: "cuy",
};

export default function EspeciesPage() {
  return (
    <PublicPageShell
      title="Especies"
      intro="BioCorral maneja las seis especies canónicas en una sola granja sin mezclar sus registros. Cada página muestra los parámetros cargados en el catálogo y el trabajo diario que cubre."
      path="/especies"
      description={DESCRIPTION}
      headerAction={{ href: "/registro", label: "Crear cuenta gratis" }}
    >
      <div className="space-y-8">
        <section aria-labelledby="especies-lista">
          <div className="flex items-start gap-3">
            <PawPrint className="mt-1 h-5 w-5 shrink-0 text-[var(--iw-semantic-action-primary)]" aria-hidden="true" />
            <div>
              <p className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--iw-semantic-action-primary)]">Seis especies</p>
              <h2 id="especies-lista" className="mt-1 font-display text-2xl font-bold text-[var(--iw-semantic-text-primary)]">Elige la especie que crías hoy</h2>
              <p className="mt-1 max-w-3xl text-sm leading-relaxed text-[var(--iw-semantic-text-secondary)]">
                Los ciclos, el consumo, el rendimiento de canal y los precios salen del catálogo de tu granja; cámbialos y los cálculos se recalculan.
              </p>
            </div>
          </div>

          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {SPECIES_PAGES.map((page) => {
              const meta = CANONICAL_SPECIES.find((item) => item.id === ILUSTRATION_ID[page.slug]);
              return (
                <article
                  key={page.slug}
                  className="flex flex-col rounded-2xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] p-4 sm:p-5"
                >
                  <div className="flex items-center gap-3">
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[var(--iw-semantic-bg-feature)]">
                      <SpeciesIllustration
                        species={(meta?.id ?? page.slug) as (typeof CANONICAL_SPECIES)[number]["id"]}
                        variant="specimen"
                        className="h-9 w-9 text-[var(--iw-color-forest)]"
                      />
                    </span>
                    <div className="min-w-0">
                      {meta ? (
                        <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--iw-semantic-action-primary)]">
                          {meta.code} · {meta.detail}
                        </p>
                      ) : null}
                      <h3 className="font-bold text-[var(--iw-semantic-text-primary)]">{meta?.name ?? page.title}</h3>
                    </div>
                  </div>
                  <p className="mt-3 flex-1 text-sm leading-relaxed text-[var(--iw-semantic-text-secondary)]">{page.summary}</p>
                  <Link
                    href={`/especies/${page.slug}`}
                    className="mt-4 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[var(--iw-semantic-action-primary)] underline underline-offset-4"
                  >
                    Ver qué hace con {meta?.name ?? page.title} <ArrowRight size={16} aria-hidden="true" />
                  </Link>
                </article>
              );
            })}
          </div>
        </section>

        <section aria-labelledby="especies-mixtas" className="rounded-2xl bg-[var(--iw-semantic-bg-feature)] p-5 sm:p-7">
          <h2 id="especies-mixtas" className="font-display text-2xl font-bold text-[var(--iw-semantic-text-primary)]">Una granja mixta, costos separados</h2>
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[var(--iw-semantic-text-secondary)]">
            Cuando varias especies comparten alimento, personal o galpones, el gasto indirecto se prorratea y cada especie carga con lo suyo. Así el kilo de canal del pollo no subsidia el huevo de la codorniz.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link href="/funcionalidades/finanzas-contabilidad-analitica" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[var(--iw-semantic-action-primary)] underline underline-offset-4">
              Ver contabilidad analítica <ArrowRight size={16} aria-hidden="true" />
            </Link>
            <Link href="/funcionalidades/registros-por-especie" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[var(--iw-semantic-action-primary)] underline underline-offset-4">
              Ver registros por especie <ArrowRight size={16} aria-hidden="true" />
            </Link>
            <Link href="/perfiles" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[var(--iw-semantic-action-primary)] underline underline-offset-4">
              Ver perfiles de granja <ArrowRight size={16} aria-hidden="true" />
            </Link>
            <Link href="/planes" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[var(--iw-semantic-action-primary)] underline underline-offset-4">
              Comparar planes <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
        </section>
      </div>
    </PublicPageShell>
  );
}
