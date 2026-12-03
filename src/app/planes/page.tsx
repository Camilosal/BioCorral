import type { Metadata } from "next";
import { PublicPageShell } from "@/components/LegalPage";
import InteractivePricingPage from "@/components/pricing/InteractivePricingPage";
import { PLAN_PROMISES, priceNote } from "@/lib/legal";
import { buildPageMetadata, buildSoftwareNode } from "@/lib/seo";

const TITLE = "Planes de BioCorral";
const DESCRIPTION =
  "Compara los planes Gratis, Productor, Organización y A la medida. Calcula el costo según el tamaño y la duración del servicio.";

export const metadata: Metadata = buildPageMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: "/planes",
  ogImage: "/images/guia/finanzas-presupuestos.webp",
  ogImageAlt: "Planes y suscripciones de BioCorral",
});

export default function PlanesIndexPage() {
  return (
    <PublicPageShell
      title="Planes de BioCorral"
      intro="Compara los planes para tu granja u organización. Configura cuántas personas lo usarán y por cuánto tiempo."
      path="/planes"
      description={DESCRIPTION}
      extraJsonLdNodes={[buildSoftwareNode()]}
    >
      <section aria-labelledby="condiciones-comerciales" className="mb-10 rounded-2xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] p-6">
        <h2 id="condiciones-comerciales" className="font-display text-2xl font-semibold text-[var(--iw-semantic-text-primary)]">
          Condiciones de la suscripción
        </h2>
        <ul className="mt-4 space-y-2 text-sm leading-relaxed text-[var(--iw-semantic-text-secondary)]">
          <li>{PLAN_PROMISES.noAutoCharge}</li>
          <li>{PLAN_PROMISES.expiry}</li>
          <li>{priceNote()}</li>
        </ul>
      </section>
      <InteractivePricingPage />
    </PublicPageShell>
  );
}
