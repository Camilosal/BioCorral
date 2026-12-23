import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { PublicPageShell } from "@/components/LegalPage";
import { FAQS } from "@/lib/legal-content";
import { buildFaqNode, buildPageMetadata, canonicalUrlFor } from "@/lib/seo";

const TITLE = "Centro de ayuda y preguntas frecuentes · BioCorral";
const DESCRIPTION =
  "Respuestas directas sobre recuperación de cuenta, cierre diario, modo sin señal, escáner QR, pagos por ciclo y el rol de Gina.";

export const metadata: Metadata = buildPageMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: "/ayuda",
  ogImage: "/images/guia/configuracion-panel.webp",
  ogImageAlt: "Panel de configuración, planes y soporte en BioCorral",
});

export default function AyudaPage() {
  return (
    <PublicPageShell
      title="Ayuda y preguntas frecuentes"
      intro="Respuestas cortas a lo que más nos preguntan. Para el paso a paso completo, lee el manual de uso."
      path="/ayuda"
      description={DESCRIPTION}
      pageType="WebPage"
      extraJsonLdNodes={[buildFaqNode(canonicalUrlFor("/ayuda"), FAQS)]}
    >
      <p className="mb-6 flex flex-wrap items-center gap-4 text-sm">
        <Link href="/guia" className="font-semibold text-[var(--iw-semantic-action-primary)] underline underline-offset-2">
          Ir al manual de uso →
        </Link>
        <Link href="/glosario" className="font-semibold text-[var(--iw-semantic-action-primary)] underline underline-offset-2">
          Consultar el glosario técnico →
        </Link>
        <Link href="/metodologia" className="font-semibold text-[var(--iw-semantic-action-primary)] underline underline-offset-2">
          Ver cómo calcula BioCorral →
        </Link>
        <Link href="/normativa" className="font-semibold text-[var(--iw-semantic-action-primary)] underline underline-offset-2">
          Consultar la normativa aplicada →
        </Link>
        <Link href="/borrar-cuenta" className="font-semibold text-[var(--iw-semantic-action-primary)] underline underline-offset-2">
          Borrado de cuenta y datos →
        </Link>
        <Link href="/planes" className="font-semibold text-[var(--iw-semantic-text-primary)] underline underline-offset-2 hover:text-[var(--iw-semantic-text-primary)]">
          Comparar planes y precios →
        </Link>
        <Link href="/terminos" className="font-semibold text-[var(--iw-semantic-text-primary)] underline underline-offset-2 hover:text-[var(--iw-semantic-text-primary)]">
          Ver términos del servicio →
        </Link>
      </p>
      <div className="max-w-3xl divide-y divide-[var(--iw-semantic-border-default)] border-y border-[var(--iw-semantic-border-default)]">
        {FAQS.map((f) => (
          <details key={f.q} className="group">
            <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 py-3 font-semibold">
              {f.q}
              <ChevronDown size={19} aria-hidden="true" className="shrink-0 text-[var(--iw-semantic-action-primary)] motion-safe:transition-transform group-open:rotate-180" />
            </summary>
            <div className="pb-5">
              <p className="leading-relaxed text-[var(--iw-semantic-text-secondary)]">{f.a}</p>
              {f.image && (
                <div className="relative mt-4 aspect-video max-w-lg overflow-hidden rounded-xl border border-[var(--iw-semantic-border-default)]">
                  <Image src={f.image.src} alt={f.image.alt} fill sizes="(max-width: 640px) 100vw, 512px" className="object-contain" />
                </div>
              )}
            </div>
          </details>
        ))}
      </div>
      <p className="mt-8 text-sm text-[var(--iw-semantic-text-secondary)]">
        ¿No encontraste tu respuesta? <Link href="/contacto" className="font-semibold underline">Escríbenos desde la página de contacto</Link>.
      </p>
    </PublicPageShell>
  );
}
