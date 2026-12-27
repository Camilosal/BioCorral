import type { Metadata } from "next";
import Link from "next/link";
import { PublicPageShell } from "@/components/LegalPage";
import { ResourceVisualCard } from "@/components/ResourceVisualCard";
import { buildPageMetadata } from "@/lib/seo";

const TITLE = "Herramientas y calculadoras para proyectos rurales · BioCorral";
const DESCRIPTION =
  "Cinco herramientas abiertas sin cuenta: calculadora de raciones, presupuesto de seguimiento, costo por huevo, punto de equilibrio y formulador de proyectos.";

export const metadata: Metadata = buildPageMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: "/recursos/herramientas",
  ogImage: "/images/guia/plan-parvada.webp",
  ogImageAlt: "Captura real de la planeación de parvada de BioCorral",
});

const TOOLS = [
  {
    href: "/recursos/herramientas/calculadora-de-raciones",
    category: "Alimentación por etapa",
    title: "Calculadora de raciones",
    summary:
      "Mezcla de mínimo costo que cumple la etapa, con los gramos por animal y el precio que tú escribes.",
    image: "/media/bitacora/normas.webp",
    imageAlt: "Ilustración de una productora que anota en su cuaderno frente a un galpón con gallinas, conejos y patos",
    actionLabel: "Calcular la ración",
  },
  {
    href: "/recursos/herramientas/presupuesto-seguimiento",
    category: "Presupuesto de proyectos",
    title: "Presupuesto de seguimiento",
    summary: "Organiza los costos de puesta en marcha, kit, formación y operación con los valores de tu proyecto.",
    image: "/media/acciones/decidir.webp",
    imageAlt: "Ilustración de una decisión basada en registros de la granja",
    actionLabel: "Preparar presupuesto",
  },
  {
    href: "/recursos/herramientas/costo-por-huevo",
    category: "Costos de producción",
    title: "Costo por huevo y por cubeta",
    summary:
      "Suma el alimento comprado y el tuyo, descuenta lo que no se vende y compara dos calibres.",
    image: "/media/bitacora/costos.webp",
    imageAlt: "Ilustración de una productora con huevos y un cuaderno de cuentas",
    actionLabel: "Calcular costo",
  },
  {
    href: "/recursos/herramientas/punto-de-equilibrio",
    category: "Costos de producción",
    title: "Punto de equilibrio por unidad",
    summary: "Reparte el gasto entre huevo y carne y da el equilibrio por huevo, cubeta y kilo de canal.",
    image: "/media/acciones/aprender.webp",
    imageAlt: "Ilustración de una balanza pesando alimento mientras dos productoras anotan el resultado",
    actionLabel: "Calcular mi equilibrio",
  },
  {
    href: "/recursos/herramientas/p1",
    category: "Diseño de proyectos",
    title: "Diseño de Proyectos Rurales con Producción Animal",
    summary: "Elige entre siete modelos cómo la producción animal sirve a alimentación, ingresos y mercado.",
    image: "/media/recorridos/proyecto.webp",
    imageAlt: "Ilustración de una gestora revisando un cuaderno de campo con una familia productora",
    actionLabel: "Abrir el formulador",
  },
] as const;

export default function HerramientasPage() {
  return (
    <PublicPageShell
      title="Herramientas y calculadoras"
      intro="Se abren sin cuenta: escribe tus cifras y todo se calcula aquí, sin guardarse."
      path="/recursos/herramientas"
      description={DESCRIPTION}
      pageType="CollectionPage"
      breadcrumbs={[
        { name: "Recursos", path: "/recursos" },
        { name: "Herramientas y calculadoras", path: "/recursos/herramientas" },
      ]}
      headerAction={{ href: "/recursos/herramientas/p1", label: "Abrir el formulador de proyectos" }}
    >
      <details className="mb-6 rounded-xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-feature)] p-4">
        <summary className="min-h-12 cursor-pointer py-3 font-semibold">Ver cómo se organiza una visita de acompañamiento</summary>
        <div className="grid items-center gap-4 md:grid-cols-2">
          <video className="aspect-video w-full rounded-lg" controls playsInline preload="none" poster="/media/recorridos/proyecto.webp" aria-label="Recorrido ilustrado de un proyecto rural">
            <source src="/media/recorridos/proyecto.mp4" type="video/mp4" />
            <track kind="captions" src="/media/recorridos/proyecto.vtt" srcLang="es" label="Español" default />
          </video>
          <p className="text-sm leading-relaxed">Ejemplo de autoconsumo. En la visita se practica cómo separar los huevos para el hogar. En el seguimiento se revisa cuántas familias los registraron durante el mes, usando sus registros como evidencia.</p>
        </div>
      </details>
      <section aria-label="Herramientas disponibles" className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        {TOOLS.map((tool) => (
          <ResourceVisualCard key={tool.href} {...tool} />
        ))}
      </section>
      <p className="mt-5 rounded-xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-subtle)] p-4 text-sm leading-relaxed text-[var(--iw-semantic-text-secondary)]">
        Cuando quieras llevar esas mismas cifras dentro de BioCorral —lotes, alimento, caja y consumo del hogar—, cada
        pantalla está explicada en{" "}
        <Link
          href="/guia"
          className="font-semibold text-[var(--iw-semantic-action-primary)] underline underline-offset-4"
        >
          el manual de uso
        </Link>
        . El formulador de proyectos es una herramienta abierta para organizar una idea y preparar el diálogo con
        aliados; no reemplaza la formulación técnica, financiera ni la validación en territorio.
      </p>
    </PublicPageShell>
  );
}
