import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { ChevronDown } from "lucide-react";
import { JsonLd } from "@/components/JsonLd";
import { LandingFooter } from "@/components/LandingFooter";
import { PublicNavigation } from "@/components/PublicNavigation";
import { AdoptionStory } from "@/components/landing/AdoptionStory";
import { FarmScene } from "@/components/landing/FarmScene";
import { FieldActions } from "@/components/landing/FieldActions";
import { GinaFieldStory } from "@/components/landing/GinaFieldStory";
import { LandingJourneys } from "@/components/landing/LandingJourneys";
import { APP_DEVELOPER } from "@/lib/branding";
import { FAQS } from "@/lib/legal-content";
import { buildFaqNode, buildJsonLd, buildPageMetadata, buildSoftwareNode, SITE_URL } from "@/lib/seo";

const TITLE = "BioCorral · Gestión de granjas mixtas y proyectos productivos";
const DESCRIPTION = "Gestiona seis especies en una granja. Usa etiquetas QR y a Gina para registrar, consultar y recibir informes. Trabaja sin señal y diseña proyectos productivos rurales.";
const IMAGE = "/media/recorridos/proyecto.webp";
const decisionQuestions = new Set([
  "¿Funciona sin señal en la finca?",
  "¿Qué incluye el plan gratuito?",
  "¿Qué especies puedo registrar?",
]);
const landingFaqs = FAQS.filter(({ q }) => decisionQuestions.has(q));

const sectionClass = "py-12 sm:py-16 border-b border-[var(--iw-semantic-border-default)]";
const headingClass = "font-display text-3xl font-bold leading-tight tracking-tight sm:text-4xl";
const linkClass = "inline-flex min-h-12 items-center gap-2 font-semibold text-[var(--iw-semantic-action-primary)] underline underline-offset-4 hover:text-[var(--iw-semantic-action-primary-hover)]";
const buttonClass = "inline-flex min-h-12 items-center justify-center gap-2 rounded-[var(--iw-radius-control)] bg-[var(--iw-semantic-action-primary)] px-5 py-2.5 text-sm font-semibold text-[var(--iw-semantic-action-primary-text)] hover:bg-[var(--iw-semantic-action-primary-hover)]";

export const metadata: Metadata = {
  ...buildPageMetadata({
    title: TITLE,
    description: DESCRIPTION,
    path: "/",
    ogImage: IMAGE,
    ogImageAlt: "Ilustración de una visita de acompañamiento a una familia productora",
  }),
  authors: [{ name: APP_DEVELOPER.name, url: APP_DEVELOPER.url }],
};

export default function HomePage() {
  const jsonLd = buildJsonLd({
    path: "/",
    title: TITLE,
    description: DESCRIPTION,
    pageType: "WebPage",
    ogImage: IMAGE,
    extraNodes: [buildSoftwareNode(), buildFaqNode(SITE_URL, landingFaqs)],
  });

  return (
    <div id="top" className="land-body">
      <JsonLd data={jsonLd} />
      <PublicNavigation brandHref="#top" />
      <main>
        <LandingJourneys />
        <section aria-labelledby="formacion-banner" className="bg-[var(--iw-semantic-bg-feature)] py-6">
          <div className="land-wrap flex flex-wrap items-center justify-between gap-4">
            <div><h2 id="formacion-banner" className="font-display text-xl font-bold">Del aprendizaje a la práctica en tu granja</h2><p className="mt-1 max-w-3xl text-sm leading-relaxed">BioCorral se conecta con el ecosistema de formación de Iwagé: aprende una práctica, aplícala en campo y conviértela en una rutina.</p></div>
            <a href="https://formacion.iwage.co/" className="inline-flex min-h-12 items-center rounded-[var(--iw-radius-control)] bg-[var(--iw-semantic-action-primary)] px-4 text-sm font-semibold text-[var(--iw-semantic-action-primary-text)]">Explorar el portal de formación</a>
          </div>
        </section>

        <div className={sectionClass}>
          <div className="land-wrap"><FarmScene /></div>
        </div>

        <div className={sectionClass}>
          <div className="land-wrap"><FieldActions /></div>
        </div>

        <section id="confianza" className={sectionClass + " scroll-mt-20 bg-[var(--iw-semantic-bg-feature)]"}>
          <div className="land-wrap">
            <GinaFieldStory />
          </div>
        </section>

        <section id="modulos" className={sectionClass + " scroll-mt-20"}>
          <div className="land-wrap"><AdoptionStory /></div>
        </section>

        <section id="preguntas-frecuentes" className={sectionClass + " scroll-mt-20"}>
          <div className="land-wrap">
            <h2 className={headingClass}>Antes de empezar</h2>
            <div className="mt-5 grid gap-6 md:grid-cols-2"><div><div className="divide-y divide-[var(--iw-semantic-border-default)] border-y border-[var(--iw-semantic-border-default)]">
              {landingFaqs.map(({ q, a }) => (
                <details className="group" key={q}>
                  <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 py-3 font-semibold">
                    {q} <ChevronDown aria-hidden="true" size={19} className="shrink-0 motion-safe:transition-transform group-open:rotate-180" />
                  </summary>
                  <p className="pb-4 text-sm leading-relaxed text-[var(--iw-semantic-text-secondary)]">{a}</p>
                </details>
              ))}
            </div>
            <Link href="/ayuda" className={linkClass}>Ver todas las preguntas</Link>
            </div>
            <figure className="overflow-hidden rounded-xl"><Image src="/media/acciones/aprender.webp" alt="Un equipo aprende a pesar alimento durante una visita a la granja" width={720} height={720} sizes="(max-width: 767px) 92vw, 48vw" className="aspect-[16/9] w-full object-cover object-[center_40%]" /></figure></div>
          </div>
        </section>

        <section id="planes" className={sectionClass + " scroll-mt-20"}>
          <div id="acceso" className="land-wrap grid gap-8 scroll-mt-20 md:grid-cols-2">
            <div>
              <h2 className={headingClass}>Empieza con tu granja</h2>
              <p className="mt-3 mb-4 text-[var(--iw-semantic-text-secondary)]">Crea tu granja y registra los animales que ya tienes.</p>
              <div className="flex flex-wrap gap-x-4 gap-y-1">
                <Link href="/registro" className={buttonClass}>Crear mi granja gratis</Link>
                <Link href="/planes" className={linkClass}>Comparar planes</Link>
              </div>
            </div>
            <div>
              <h2 className={headingClass}>Dale forma a tu proyecto</h2>
              <p className="mt-3 mb-4 text-[var(--iw-semantic-text-secondary)]">Define propósito, actividades e indicadores en el formulador de proyectos.</p>
              <div className="flex flex-wrap gap-x-4 gap-y-1">
                <Link href="/recursos/herramientas/p1" className={buttonClass}>Abrir el formulador de proyectos</Link>
                <Link href="/planes?restorePlan=1&segment=aggregator" className={linkClass}>Ver planes para organizaciones</Link>
              </div>
            </div>
          </div>
        </section>
      </main>
      <LandingFooter brandHref="#top" />
    </div>
  );
}
