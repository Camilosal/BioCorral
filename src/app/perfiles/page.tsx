import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Sprout, Target } from "lucide-react";
import { PublicPageShell } from "@/components/LegalPage";
import { buildPageMetadata } from "@/lib/seo";
import { BUYER_PROFILES } from "@/lib/buyer-profiles";
import { FARM_PURPOSE_CATALOG } from "@/lib/onboarding";

const TITLE = "Perfiles de granja: qué hace BioCorral según tu propósito";
const DESCRIPTION =
  "Autoconsumo, ventas, nueva línea, sanidad, aprendizaje o trabajo colectivo: cada propósito del onboarding tiene su pantalla, su flujo y sus límites.";

export const metadata: Metadata = buildPageMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: "/perfiles",
  ogImage: "/images/guia/perfil-ingresos.webp",
  ogImageAlt: "Pantalla Ventas de BioCorral con ingresos por línea de producto e inventario disponible por calibre",
});

export default function PerfilesPage() {
  return (
    <PublicPageShell
      title="Perfiles de granja"
      intro="BioCorral pregunta para qué tienes la granja apenas creas la cuenta. Cada una de esas respuestas tiene una pantalla donde se ve el trabajo: qué registra, en qué orden y hasta dónde llega."
      path="/perfiles"
      description={DESCRIPTION}
      headerAction={{ href: "/registro", label: "Crear cuenta gratis" }}
    >
      <div className="space-y-8">
        <section aria-labelledby="perfiles-lista">
          <div className="flex items-start gap-3">
            <Target className="mt-1 h-5 w-5 shrink-0 text-[var(--iw-semantic-action-primary)]" aria-hidden="true" />
            <div>
              <p className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--iw-semantic-action-primary)]">
                Los propósitos que pregunta el onboarding
              </p>
              <h2 id="perfiles-lista" className="mt-1 font-display text-2xl font-bold text-[var(--iw-semantic-text-primary)]">
                Elige lo que quieres resolver
              </h2>
              <p className="mt-1 max-w-3xl text-sm leading-relaxed text-[var(--iw-semantic-text-secondary)]">
                Las etiquetas de cada tarjeta son las mismas opciones que la app muestra al arrancar; la página enlaza la pantalla real, su flujo de tres pasos y las calculadoras que le corresponden.
              </p>
            </div>
          </div>

          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {BUYER_PROFILES.map((profile) => {
              const purpose = FARM_PURPOSE_CATALOG.find((item) => item.key === profile.purposeKey);
              return (
                <article
                  key={profile.slug}
                  className="flex flex-col rounded-2xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] p-4 sm:p-5"
                >
                  <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--iw-semantic-action-primary)]">
                    {purpose?.shortLabel ?? profile.purposeKey}
                  </p>
                  <h3 className="mt-1 font-bold text-[var(--iw-semantic-text-primary)]">{profile.title}</h3>
                  <p className="mt-3 flex-1 text-sm leading-relaxed text-[var(--iw-semantic-text-secondary)]">{profile.summary}</p>
                  <Link
                    href={`/perfiles/${profile.slug}`}
                    className="mt-4 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[var(--iw-semantic-action-primary)] underline underline-offset-4"
                  >
                    Ver cómo se hace <ArrowRight size={16} aria-hidden="true" />
                  </Link>
                </article>
              );
            })}
          </div>
        </section>

        <section aria-labelledby="perfiles-circulo" className="rounded-2xl bg-[var(--iw-semantic-bg-feature)] p-5 sm:p-7">
          <div className="flex items-start gap-3">
            <Sprout className="mt-1 h-5 w-5 shrink-0 text-[var(--iw-semantic-action-primary)]" aria-hidden="true" />
            <div>
              <h2 id="perfiles-circulo" className="font-display text-2xl font-bold text-[var(--iw-semantic-text-primary)]">
                Aprovechar recursos y reducir pérdidas
              </h2>
              <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[var(--iw-semantic-text-secondary)]">
                El séptimo propósito del catálogo —aprovechar residuos y cortar pérdidas de alimento y agua— se documenta en la página del módulo de compostaje y gallinaza, porque su pantalla es la misma para toda la granja.
              </p>
              <div className="mt-4 flex flex-wrap gap-3">
                <Link href="/funcionalidades/compostaje-y-gallinaza" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[var(--iw-semantic-action-primary)] underline underline-offset-4">
                  Ver compostaje y gallinaza <ArrowRight size={16} aria-hidden="true" />
                </Link>
                <Link href="/especies" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[var(--iw-semantic-action-primary)] underline underline-offset-4">
                  Ver las seis especies <ArrowRight size={16} aria-hidden="true" />
                </Link>
                <Link href="/funcionalidades" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[var(--iw-semantic-action-primary)] underline underline-offset-4">
                  Ver todos los módulos <ArrowRight size={16} aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        </section>
      </div>
    </PublicPageShell>
  );
}
