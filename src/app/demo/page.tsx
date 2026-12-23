import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CircleSlash2, ListChecks } from "lucide-react";
import { PublicPageShell } from "@/components/LegalPage";
import { DemoSandbox } from "@/app/demo/_components/DemoSandbox";
import { buildPageMetadata } from "@/lib/seo";

const TITLE = "Demo sin cuenta: prueba el registro diario";
const DESCRIPTION =
  "Prueba el ciclo diario de BioCorral en una granja de ejemplo: huevos, ración y cierre auditable, sin cuenta y sin que nada salga de tu navegador.";

export const metadata: Metadata = buildPageMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: "/demo",
});

const LIMITES = [
  "No crea cuenta ni guarda nada: al recargar la página, la granja de ejemplo vuelve a su estado inicial; tus registros viven solo en este navegador.",
  "No es la app completa: no incluye offline, escáner QR, asistente Gina, multiusuario ni los demás módulos; eso se prueba con tu propia granja.",
  "Los contadores de Bajas, Ventas COP y Sanidad siguen en cero: la demo solo registra recolección y ración, las tareas diarias del tour.",
];

export default function DemoPage() {
  return (
    <PublicPageShell
      title="Demo con datos de ejemplo"
      intro="«Registrar huevos y alimento apenas salgas del galpón toma menos de 2 minutos y evita que el 20 % del dato diario se pierda al final de la tarde». Aquí haces ese ciclo sobre la granja de ejemplo del tour —14 animales, 5 en postura— sin crear cuenta: recoge los huevos, sirve la ración y cierra la jornada."
      path="/demo"
      description={DESCRIPTION}
      headerAction={{ href: "/registro", label: "Crear cuenta gratis" }}
    >
      <div className="space-y-10">
        <DemoSandbox />

        <section aria-labelledby="demo-limites" className="rounded-2xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-feature)] p-5 sm:p-7">
          <div className="flex items-start gap-3">
            <CircleSlash2 className="mt-1 h-5 w-5 shrink-0 text-[var(--iw-semantic-action-primary)]" aria-hidden="true" />
            <div>
              <p className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--iw-semantic-action-primary)]">Los límites, dichos de frente</p>
              <h2 id="demo-limites" className="mt-1 font-display text-2xl font-bold text-[var(--iw-semantic-text-primary)]">Lo que esta demo no hace</h2>
              <ul className="mt-3 grid gap-2">
                {LIMITES.map((limite) => (
                  <li key={limite} className="flex items-start gap-2 leading-relaxed text-[var(--iw-semantic-text-secondary)]">
                    <ListChecks className="mt-1 h-4 w-4 shrink-0 text-[var(--iw-semantic-action-primary)]" aria-hidden="true" />
                    {limite}
                  </li>
                ))}
              </ul>
              <div className="mt-4 flex flex-wrap gap-3">
                <Link href="/tour" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[var(--iw-semantic-action-primary)] underline underline-offset-4">
                  Ver el tour de la primera semana <ArrowRight size={16} aria-hidden="true" />
                </Link>
                <Link href="/guia" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[var(--iw-semantic-action-primary)] underline underline-offset-4">
                  Ir a la guía de uso <ArrowRight size={16} aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        </section>
      </div>
    </PublicPageShell>
  );
}
