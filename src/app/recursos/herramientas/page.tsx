import type { Metadata } from "next";
import { PublicPageShell } from "@/components/LegalPage";
import { ResourceVisualCard } from "@/components/ResourceVisualCard";
import { buildPageMetadata } from "@/lib/seo";

const TITLE = "Herramientas y calculadoras para proyectos rurales · BioCorral";
const DESCRIPTION =
  "Consulta una herramienta para diseñar proyectos rurales con producción animal y recursos productivos, de autoconsumo, caja e inventario disponibles en BioCorral.";

export const metadata: Metadata = buildPageMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: "/recursos/herramientas",
  ogImage: "/images/guia/plan-parvada.webp",
  ogImageAlt: "Captura real de la planeación de parvada de BioCorral",
});

const TOOLS = [
  {
    href: "/recursos/herramientas/presupuesto-seguimiento",
    category: "Presupuesto de proyectos",
    title: "Presupuesto de seguimiento",
    summary: "Organiza los costos de puesta en marcha, kit, formación y operación con los valores de tu proyecto.",
    image: "/media/acciones/decidir.webp",
    imageAlt: "Ilustración de una decisión basada en registros de la granja",
    actionLabel: "Preparar presupuesto",
    badge: "Acceso público",
  },
  {
    href: "/recursos/herramientas/costo-por-huevo",
    category: "Costos de producción",
    title: "Costo por huevo y por cubeta",
    summary: "Calcula tu costo por unidad y compara el margen de dos calibres con tus precios de venta.",
    image: "/media/bitacora/costos.webp",
    imageAlt: "Ilustración de una productora con huevos y un cuaderno de cuentas",
    actionLabel: "Calcular costo",
    badge: "Acceso público",
  },
  {
    href: "/recursos/herramientas/punto-de-equilibrio",
    category: "Costos de producción",
    title: "Punto de equilibrio por unidad",
    summary: "Parte de tus aves en postura y del alimento que comen: la calculadora reparte los gastos del período entre huevos y carne y te da el equilibrio por huevo, por cubeta y por kilo de canal.",
    image: "/media/acciones/decidir.webp",
    imageAlt: "Ilustración de una decisión basada en registros de la granja",
    actionLabel: "Calcular mi equilibrio",
    badge: "Acceso público",
  },
  {
    href: "/recursos/herramientas/p1",
    category: "Diseño de proyectos rurales · modelos P1–P7",
    title: "Diseño de Proyectos Rurales con Producción Animal",
    summary: "Elige entre siete modelos y adapta cómo la producción animal contribuye a alimentación, medios de vida, salud productiva, extensión, mercados y sostenibilidad.",
    image: "/media/recorridos/proyecto.webp",
    imageAlt: "Ilustración de una gestora revisando un cuaderno de campo con una familia productora",
    actionLabel: "Abrir el formulador",
    badge: "Acceso público",
  },
  {
    href: "/guia/plan-parvada",
    category: "Planeación productiva · dentro de BioCorral",
    title: "Plan de parvada",
    summary: "Compara la postura real con una curva calculada por edad, consulta huevos esperados, alimento estimado y proyección de reemplazo.",
    image: "/images/guia/plan-parvada.webp",
    imageAlt: "Captura real de la pantalla de plan de parvada con datos de postura y proyección",
    actionLabel: "Ver cómo se usa",
    badge: "Requiere cuenta para usar",
  },
  {
    href: "/guia/produccion-carne",
    category: "Registro productivo · dentro de BioCorral",
    title: "Lotes de engorde y cría",
    summary: "Registra y sigue lotes de pollos, codornices, patos, conejos y cuyes; incluye datos de crianza y alimento estimado.",
    image: "/images/guia/produccion-carne.webp",
    imageAlt: "Captura real del módulo de producción de carne y seguimiento de lotes",
    actionLabel: "Ver cómo se usa",
    badge: "Requiere cuenta para usar",
  },
  {
    href: "/guia/soberania-alimentaria",
    category: "Autoconsumo · dentro de BioCorral",
    title: "Registro de soberanía alimentaria",
    summary: "Registra producción destinada al hogar y consulta cantidades, especies y ahorro estimado frente a precios de referencia.",
    image: "/images/guia/soberania-alimentaria.webp",
    imageAlt: "Captura real del registro de consumo familiar y aportes de producción",
    actionLabel: "Ver cómo se usa",
    badge: "Requiere cuenta para usar",
  },
  {
    href: "/guia/balance-financiero",
    category: "Finanzas · dentro de BioCorral",
    title: "Flujo de caja y proyección mensual",
    summary: "Consulta ingresos y egresos registrados, su evolución y una proyección mensual basada en los movimientos reales de caja.",
    image: "/images/guia/finanzas-balance.webp",
    imageAlt: "Captura real del balance financiero y proyección de caja de BioCorral",
    actionLabel: "Ver cómo se usa",
    badge: "Requiere cuenta para usar",
  },
  {
    href: "/guia/inventario-alimentos",
    category: "Inventario · dentro de BioCorral",
    title: "Cobertura de alimento",
    summary: "Revisa el stock actual, el valor estimado y los días de cobertura calculados según el consumo reciente.",
    image: "/images/guia/inventario-alimentos.webp",
    imageAlt: "Captura real del inventario de alimentos y sus días de cobertura",
    actionLabel: "Ver cómo se usa",
    badge: "Requiere cuenta para usar",
  },
] as const;

export default function HerramientasPage() {
  return (
    <PublicPageShell
      title="Herramientas y calculadoras"
      intro="Abre el formulador de proyectos sin cuenta o consulta las guías de herramientas disponibles al entrar a BioCorral."
      path="/recursos/herramientas"
      description={DESCRIPTION}
      pageType="CollectionPage"
      breadcrumbs={[
        { name: "Recursos", path: "/recursos" },
        { name: "Herramientas y calculadoras", path: "/recursos/herramientas" },
      ]}
      headerAction={{ href: "/recursos/herramientas/p1", label: "Abrir el formulador" }}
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
        Las funciones dentro de BioCorral requieren acceso a una cuenta. El formulador es una herramienta abierta para organizar una idea y preparar el diálogo con aliados; no reemplaza la formulación técnica, financiera ni la validación en territorio.
      </p>
    </PublicPageShell>
  );
}
