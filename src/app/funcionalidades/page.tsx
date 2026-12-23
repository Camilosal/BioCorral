import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight, CheckCircle2, Layers3, ListChecks, ShieldCheck, Sparkles } from "lucide-react";
import { LandingShowcase } from "@/components/LandingShowcase";
import { AnimalRadar } from "@/components/landing/AnimalRadar";
import { PublicPageShell } from "@/components/LegalPage";
import { AI_AUTOMATION_PILLARS } from "@/lib/landing-showcase";
import { buildPageMetadata } from "@/lib/seo";

const TITLE = "Funcionalidades de BioCorral · Gestión para granjas mixtas";
const DESCRIPTION =
  "Funcionalidades de BioCorral por área: producción, sanidad, finanzas, trabajo sin señal, asistente Gina con voz y Telegram, y API/MCP para agentes de IA.";

export const metadata: Metadata = buildPageMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: "/funcionalidades",
  ogImage: "/images/guia/inicio-dashboard.webp",
  ogImageAlt: "Panel operativo de BioCorral para granjas mixtas",
});

const MODULES: {
  title: string;
  summary: string;
  features: string[];
  links?: { href: string; label: string }[];
}[] = [
  {
    title: "Animales y lugares de manejo",
    links: [
      { href: "/funcionalidades/registros-por-especie", label: "Ver registros por especie" },
      { href: "/funcionalidades/incubacion-y-reproduccion", label: "Ver incubación y reproducción" },
    ],
    summary: "Organiza el censo actual, los grupos y los espacios donde se desarrolla la producción.",
    features: ["Aves y pequeños mamíferos", "Adquisiciones y entradas", "Ubicaciones, corrales y galpones", "Incubación, reproducción y mortalidad"],
  },
  {
    title: "Producción",
    summary: "Registra los productos y eventos que siguen el ciclo productivo de cada especie.",
    features: ["Postura y clasificación de huevos", "Carne, pesajes y sacrificio", "Gallinaza y subproductos", "Producción por lote y especie"],
  },
  {
    title: "Inventarios y almacén",
    links: [{ href: "/funcionalidades/inventarios-y-peps", label: "Ver el módulo" }],
    summary: "Consulta existencias, movimientos y necesidades de abastecimiento.",
    features: ["Inventario de huevos, carne y gallinaza", "Alimento e insumos", "Cobertura estimada según consumo", "Activos y mantenimiento"],
  },
  {
    title: "Sanidad, bienestar y bioseguridad",
    links: [{ href: "/funcionalidades/sanidad-bloqueos-retiro", label: "Ver el módulo" }],
    summary: "Organiza el calendario, los tratamientos y los controles asociados al manejo sanitario.",
    features: ["Calendarios vacunales y recordatorios", "Registro de tratamientos y mortalidad", "Alertas y tiempos de retiro", "Bitácoras de bioseguridad y bienestar"],
  },
  {
    title: "Alimentación y manejo de recursos",
    links: [
      { href: "/funcionalidades/alimentacion-y-cobertura", label: "Ver alimentación y cobertura" },
      { href: "/funcionalidades/compostaje-y-gallinaza", label: "Ver compostaje y gallinaza" },
    ],
    summary: "Relaciona programas de alimentación, consumos, inventarios y tareas de operación.",
    features: ["Programas por especie y etapa", "Consumo planificado y real", "Predicción de días de alimento", "Compostaje y aprovechamiento de gallinaza"],
  },
  {
    title: "Finanzas y actividad comercial",
    links: [{ href: "/funcionalidades/finanzas-contabilidad-analitica", label: "Ver el módulo" }],
    summary: "Registra ingresos y gastos para entender el movimiento económico de la granja.",
    features: ["Ventas, compras, egresos y cuentas", "Costos por especie y lote", "Punto de equilibrio y márgenes", "Personal, presupuestos y proyección de caja"],
  },
  {
    title: "Planeación y soberanía alimentaria",
    summary: "Programa rutinas y revisa el aporte de la producción al hogar y a los ciclos futuros.",
    features: ["Calendario maestro y tareas", "Plan de parvada y reemplazos", "Registro de autoconsumo", "Aporte económico estimado de la producción del hogar"],
  },
  {
    title: "Análisis, reportes y exportación",
    links: [{ href: "/funcionalidades/exportaciones-y-conectores", label: "Ver exportaciones y conectores" }],
    summary: "Consulta indicadores y prepara datos para revisión o uso en otros sistemas.",
    features: ["Indicadores productivos y financieros", "Curvas de referencia y análisis", "Reportes descargables", "Exportación, API de herramientas del agente y servidor MCP"],
  },
];

const PLATFORM_TOOLS: { title: string; summary: string; links?: { href: string; label: string }[] }[] = [
  {
    title: "Configuración y catálogos",
    summary: "Ajusta parámetros de producción, estándares y listas que alimentan los cálculos de la granja.",
  },
  {
    title: "Usuarios, roles y granjas",
    links: [{ href: "/funcionalidades/usuarios-y-permisos", label: "Ver usuarios y permisos" }],
    summary: "Administra accesos y configura las unidades de trabajo disponibles para la cuenta.",
  },
  {
    title: "Escala y módulos",
    summary: "Organiza la activación gradual de capacidades según el tamaño y las necesidades operativas.",
  },
  {
    title: "Copias y conectores",
    summary: "Respaldo y exportación de datos, tokens con scopes para ERP y agentes de IA, y canal bidireccional de Telegram.",
  },
];

export default function FuncionalidadesPage() {
  return (
    <PublicPageShell
      title="Funcionalidades"
      intro="Comprueba si BioCorral cubre los animales y las tareas de tu granja. Algunas funciones dependen del plan y de cómo configures tu operación."
      path="/funcionalidades"
      description={DESCRIPTION}
      headerAction={{ href: "/planes", label: "Ver planes" }}
    >
      <div className="space-y-10">
        <section aria-labelledby="funcionalidades-especies" className="grid items-center gap-6 rounded-2xl bg-[var(--iw-semantic-bg-feature)] p-5 md:grid-cols-2 sm:p-7">
          <div>
            <h2 id="funcionalidades-especies" className="font-display text-2xl font-bold">Seis especies en una sola granja</h2>
            <p className="mt-2 max-w-prose text-[var(--iw-semantic-text-secondary)]">Compara lotes sin mezclar sus registros. Revisa postura en ponedoras y codornices, pesajes en lotes de engorde o reproducción en conejos, y consulta las existencias por especie.</p>
            <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1">
              <Link href="/#como-funciona" className="inline-flex min-h-12 items-center gap-2 font-semibold text-[var(--iw-semantic-action-primary)] underline underline-offset-4">
                Probar la granja multiespecie <ArrowRight size={16} aria-hidden="true" />
              </Link>
              <Link href="/especies" className="inline-flex min-h-12 items-center gap-2 font-semibold text-[var(--iw-semantic-action-primary)] underline underline-offset-4">
                Ver qué hace con cada especie <ArrowRight size={16} aria-hidden="true" />
              </Link>
              <Link href="/perfiles" className="inline-flex min-h-12 items-center gap-2 font-semibold text-[var(--iw-semantic-action-primary)] underline underline-offset-4">
                Ver perfiles de granja <ArrowRight size={16} aria-hidden="true" />
              </Link>
              <Link href="/tour" className="inline-flex min-h-12 items-center gap-2 font-semibold text-[var(--iw-semantic-action-primary)] underline underline-offset-4">
                Recorrer el tour de la primera semana <ArrowRight size={16} aria-hidden="true" />
              </Link>
            </div>
          </div>
          <div className="overflow-hidden rounded-xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)]">
            <AnimalRadar />
          </div>
        </section>

        <section aria-labelledby="funcionalidades-adopcion" className="grid items-start gap-6 md:grid-cols-2">
          <div>
            <h2 id="funcionalidades-adopcion" className="font-display text-2xl font-bold">Activa el menú según el trabajo de tu granja</h2>
            <Image src="/images/guia/configuracion-modulos.webp" alt="Pantalla de BioCorral para configurar los módulos de la granja" width={1000} height={563} sizes="(max-width: 767px) 100vw, 50vw" className="mt-3 w-full rounded-xl border border-[var(--iw-semantic-border-default)]" />
          </div>
          <div className="space-y-3">
            <p className="text-sm leading-relaxed">Dos ejemplos de cómo organizar el menú según las especies, tareas y el plan de tu granja.</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl bg-[var(--iw-semantic-bg-feature)] p-4">
                <h3 className="font-semibold">Primera semana</h3>
                <ul className="mt-2 ml-4 list-disc space-y-1 text-sm">
                  <li>Dar de alta los lotes actuales.</li>
                  <li>Registrar alimento y producción.</li>
                  <li>Revisar existencias.</li>
                </ul>
              </div>
              <div className="rounded-xl border border-[var(--iw-semantic-border-default)] p-4">
                <h3 className="font-semibold">Cuando cambia la operación</h3>
                <ul className="mt-2 ml-4 list-disc space-y-1 text-sm">
                  <li>Activar incubación si empiezas a criar.</li>
                  <li>Usar QR para abrir fichas de galpones y corrales.</li>
                  <li>Repartir gastos compartidos y comparar costos por especie.</li>
                </ul>
              </div>
            </div>
            <Link className="inline-flex min-h-12 items-center text-sm font-semibold text-[var(--iw-semantic-action-primary)] underline underline-offset-4" href="/guia/escala-y-modulos">Ver cómo configurar módulos</Link>
          </div>
        </section>

        <section id="modulos" aria-labelledby="funcionalidades-modulos" className="scroll-mt-20">
          <div className="mb-5 flex items-start gap-3">
            <Layers3 className="mt-1 h-5 w-5 shrink-0 text-[var(--iw-semantic-action-primary)]" />
            <div>
              <p className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--iw-semantic-action-primary)]">Áreas de gestión</p>
              <h2 id="funcionalidades-modulos" className="mt-1 font-display text-2xl font-bold text-[var(--iw-semantic-text-primary)]">La operación conectada por especie, lote y actividad</h2>
              <p className="mt-1 max-w-3xl text-sm leading-relaxed text-[var(--iw-semantic-text-secondary)]">Las funciones se complementan para registrar movimientos, consultar existencias y revisar indicadores con el nivel de detalle que requiere cada unidad productiva.</p>
            </div>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {MODULES.map((module, index) => (
              <article key={module.title} className="rounded-2xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] p-4 sm:p-5">
                <div className="flex items-start gap-3">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--iw-semantic-bg-feature)] font-mono text-xs font-bold text-[var(--iw-semantic-text-primary)]">{String(index + 1).padStart(2, "0")}</span>
                  <div className="min-w-0">
                    <h3 className="font-bold text-[var(--iw-semantic-text-primary)]">{module.title}</h3>
                    <p className="mt-1 text-sm leading-relaxed text-[var(--iw-semantic-text-secondary)]">{module.summary}</p>
                  </div>
                </div>
                <ul className="mt-4 grid gap-2 sm:grid-cols-2">
                  {module.features.map((feature) => <li key={feature} className="flex items-start gap-2 text-xs leading-relaxed text-[var(--iw-semantic-text-primary)]"><CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--iw-semantic-action-primary)]" />{feature}</li>)}
                </ul>
                {module.links?.length ? (
                  <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1">
                    {module.links.map((link) => (
                      <Link key={link.href} href={link.href} className="inline-flex min-h-12 items-center gap-2 text-sm font-semibold text-[var(--iw-semantic-action-primary)] underline underline-offset-4">
                        {link.label} <ArrowRight size={16} aria-hidden="true" />
                      </Link>
                    ))}
                  </div>
                ) : null}
              </article>
            ))}
          </div>
        </section>

        <section id="campo" aria-labelledby="funcionalidades-campo" className="scroll-mt-20 rounded-2xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-feature)] p-5 sm:p-7">
          <div className="flex items-start gap-3">
            <Sparkles className="mt-1 h-5 w-5 shrink-0 text-[var(--iw-semantic-action-primary)]" />
            <div>
              <p className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--iw-semantic-action-primary)]">Experiencia de campo</p>
              <h2 id="funcionalidades-campo" className="mt-1 font-display text-2xl font-bold text-[var(--iw-semantic-text-primary)]">Menos pasos para registrar y revisar</h2>
              <p className="mt-1 max-w-3xl text-sm leading-relaxed text-[var(--iw-semantic-text-secondary)]">La app combina captura rápida, lectura de códigos, asistencia por voz y tareas relacionadas con los registros.</p>
            </div>
          </div>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {AI_AUTOMATION_PILLARS.map((item) => (
              <article key={item.title} className="rounded-xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] p-4">
                <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--iw-semantic-action-primary)]">{item.eyebrow}</p>
                <h3 className="mt-1 text-sm font-bold text-[var(--iw-semantic-text-primary)]">{item.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-[var(--iw-semantic-text-secondary)]">{item.summary}</p>
                <div className="mt-3 rounded-lg bg-[var(--iw-semantic-bg-subtle)] p-3 text-xs leading-relaxed">
                  <p className="font-medium text-[var(--iw-semantic-text-primary)]">{item.exampleInput}</p>
                  <p className="mt-1 text-[var(--iw-semantic-text-secondary)]">→ {item.exampleOutput}</p>
                </div>
              </article>
            ))}
          </div>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link href="/funcionalidades/offline-y-qr" className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--iw-semantic-text-primary)] underline underline-offset-4">Ver el módulo offline y QR <ArrowRight className="h-4 w-4" /></Link>
            <Link href="/funcionalidades/escuela-biocorral" className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--iw-semantic-text-primary)] underline underline-offset-4">Ver la Escuela BioCorral <ArrowRight className="h-4 w-4" /></Link>
            <Link href="/#como-funciona" className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--iw-semantic-text-primary)] underline underline-offset-4">Probar la demostración <ArrowRight className="h-4 w-4" /></Link>
            <Link href="/realidad-campo" className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--iw-semantic-text-primary)] underline underline-offset-4">Leer sobre los retos de campo <ArrowRight className="h-4 w-4" /></Link>
          </div>
        </section>

        <details className="rounded-2xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)]">
          <summary className="cursor-pointer px-5 py-4 font-semibold">Explorar más pantallas y flujos</summary>
          <LandingShowcase />
        </details>

        <section aria-labelledby="funcionalidades-referencias">
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-1 h-5 w-5 shrink-0 text-[var(--iw-semantic-action-primary)]" />
            <div>
              <p className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--iw-semantic-action-primary)]">Normas y referencias</p>
              <h2 id="funcionalidades-referencias" className="mt-1 font-display text-2xl font-bold text-[var(--iw-semantic-text-primary)]">Información de apoyo para la operación</h2>
              <p className="mt-1 max-w-3xl text-sm leading-relaxed text-[var(--iw-semantic-text-secondary)]">La plataforma incorpora referencias y herramientas de consulta para apoyar la gestión. Su disponibilidad no sustituye la revisión de la fuente vigente ni el criterio de profesionales competentes.</p>
            </div>
          </div>
          <div className="mt-4 rounded-xl border border-[var(--iw-semantic-status-info)]/40 bg-[var(--iw-semantic-bg-subtle)] p-4 text-sm leading-relaxed text-[var(--iw-semantic-text-primary)]">
            <ListChecks className="mr-2 inline h-4 w-4" /> Consulta las normas y referencias disponibles desde la sección de módulos de la landing y revisa el alcance aplicable a cada especie, producto y territorio.
          </div>
        </section>

        <section aria-labelledby="funcionalidades-plataforma" className="border-t border-[var(--iw-semantic-border-default)] pt-7">
          <p className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--iw-semantic-action-primary)]">Administración de la plataforma</p>
          <h2 id="funcionalidades-plataforma" className="mt-1 font-display text-2xl font-bold text-[var(--iw-semantic-text-primary)]">Configuración para cada granja y equipo</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {PLATFORM_TOOLS.map((item) => (
              <article key={item.title} className="rounded-xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] p-4">
                <h3 className="text-sm font-bold text-[var(--iw-semantic-text-primary)]">{item.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--iw-semantic-text-secondary)]">{item.summary}</p>
                {item.links?.length ? (
                  <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1">
                    {item.links.map((link) => (
                      <Link key={link.href} href={link.href} className="inline-flex min-h-11 items-center gap-1.5 text-xs font-semibold text-[var(--iw-semantic-action-primary)] underline underline-offset-4">
                        {link.label} <ArrowRight size={14} aria-hidden="true" />
                      </Link>
                    ))}
                  </div>
                ) : null}
              </article>
            ))}
          </div>
        </section>

        <section className="rounded-2xl bg-[var(--iw-color-forest-dark)] p-5 text-[var(--iw-color-paper)] sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-lg font-bold text-white">¿Quieres revisar qué alcance se ajusta a una granja o proyecto?</h2>
              <p className="mt-1 text-sm leading-relaxed text-[var(--iw-color-sage)]">Consulta los planes o conversa con el equipo sobre una posible implementación.</p>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2">
              <Link href="/planes" className="inline-flex min-h-11 items-center gap-2 rounded-[var(--iw-radius-control)] bg-[var(--iw-color-paper)] px-4 py-2.5 text-sm font-bold text-[var(--iw-color-ink-strong)] hover:bg-[var(--iw-color-white)] transition">Ver planes <ArrowRight className="h-4 w-4" /></Link>
              <Link href="/contacto" className="inline-flex min-h-11 items-center rounded-[var(--iw-radius-control)] border border-white/25 px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/10 transition">Contacto</Link>
            </div>
          </div>
        </section>
      </div>
    </PublicPageShell>
  );
}
