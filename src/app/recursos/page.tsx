import type { Metadata } from "next";
import Link from "next/link";
import { PublicPageShell } from "@/components/LegalPage";
import { ResourceVisualCard } from "@/components/ResourceVisualCard";
import { IllustratedFieldStory } from "@/components/landing/IllustratedFieldStory";
import { BITACORA_ARTICLES } from "@/lib/bitacora-content";
import { buildPageMetadata } from "@/lib/seo";

const TITLE = "Recursos para granjas y proyectos rurales · BioCorral";
const DESCRIPTION =
  "Consulta guías prácticas, bitácoras de campo y herramientas para diseñar proyectos rurales con producción animal.";

export const metadata: Metadata = buildPageMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: "/recursos",
  ogImage: "/images/guia/inicio-dashboard.webp",
  ogImageAlt: "Vista real del panel de BioCorral en el centro de recursos",
});

const RESOURCE_GROUPS = [
  {
    href: "/bitacora",
    category: "Bitácora de campo",
    title: "Artículos y bitácoras",
    summary: `${BITACORA_ARTICLES.length} artículos de campo sobre granjas mixtas, con guías y documentación para profundizar.`,
    image: "/media/recorridos/granja.webp",
    imageAlt: "Ilustración de una productora que recoge huevos en el galpón",
    actionLabel: "Ver artículos y guías",
  },
  {
    href: "/recursos/herramientas",
    category: "Costos de producción",
    title: "Calculadoras abiertas",
    summary: "Calculadora de raciones, presupuesto, costo por huevo y punto de equilibrio: abiertas sin cuenta.",
    image: "/media/bitacora/costos.webp",
    imageAlt: "Ilustración de una productora con huevos y un cuaderno de cuentas",
    actionLabel: "Ver calculadoras",
  },
  {
    href: "/recursos/herramientas/p1",
    category: "Diseño de proyectos",
    title: "Formulador de proyectos rurales",
    summary: "Siete modelos para integrar producción animal en intervenciones rurales, abierto sin cuenta.",
    image: "/media/recorridos/proyecto.webp",
    imageAlt: "Ilustración de una gestora conversando con una familia en la finca",
    actionLabel: "Abrir el formulador de proyectos",
  },
  {
    href: "/guia",
    category: "Manual de BioCorral",
    title: "Guías de uso",
    summary: "Aprende a crear tu granja, registrar sin señal y consultar inventarios y cuentas.",
    image: "/media/acciones/aprender.webp",
    imageAlt: "Ilustración de una balanza pesando alimento mientras dos productoras anotan el resultado",
    actionLabel: "Consultar las guías",
  },
] as const;

export default function RecursosPage() {
  return (
    <PublicPageShell
      title="Recursos"
      intro="Resuelve una duda de campo, aprende a usar la app o abre el formulador de proyectos."
      path="/recursos"
      description={DESCRIPTION}
      pageType="CollectionPage"
      breadcrumbs={[{ name: "Recursos", path: "/recursos" }]}
      headerAction={{ href: "/recursos/herramientas/p1", label: "Abrir el formulador de proyectos" }}
    >
      <section aria-label="Categorías de recursos" className="grid gap-5 md:grid-cols-2 xl:grid-cols-4">
        {RESOURCE_GROUPS.map((group) => (
          <ResourceVisualCard key={group.href} {...group} />
        ))}
      </section>
      <div id="microleccion" className="mt-6 scroll-mt-20">
        <IllustratedFieldStory kind="practice" />
      </div>
      <p className="mt-5 text-sm text-[var(--iw-semantic-text-secondary)]">
        ¿Prefiere empezar en papel o en su propia hoja?{" "}
        <Link href="/recursos/descargables" className="font-semibold text-[var(--iw-semantic-action-primary)] underline underline-offset-4">Descargue la planilla de registro diario y el checklist de bioseguridad</Link>, sin cuenta.
      </p>
      <p className="mt-2 text-sm text-[var(--iw-semantic-text-secondary)]">
        ¿Necesitas ayuda con tu cuenta?{" "}
        <Link href="/ayuda" className="font-semibold text-[var(--iw-semantic-action-primary)] underline underline-offset-4">Consulta las preguntas frecuentes</Link>.
      </p>
    </PublicPageShell>
  );
}
