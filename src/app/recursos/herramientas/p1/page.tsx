import type { Metadata } from "next";
import Link from "next/link";
import { PublicPageShell } from "@/components/LegalPage";
import { ProjectFormulator } from "@/components/project-templates/ProjectFormulator";
import { buildPageMetadata } from "@/lib/seo";

const TITLE = "Diseño de Proyectos Rurales con Producción Animal · IwaGranja";
const DESCRIPTION =
  "Adapta siete modelos de proyecto para integrar producción animal de pequeña escala en objetivos de alimentación, medios de vida, capacidades productivas, mercados y sostenibilidad rural.";

export const metadata: Metadata = buildPageMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: "/recursos/herramientas/p1",
});

export default function P1PublicTemplatePage() {
  return (
    <PublicPageShell
      title="Formulador de proyectos rurales"
      intro="Define qué práctica aprenderán las familias, cómo la aplicarán en su granja y qué evidencia revisarás entre visitas. Exporta una ficha para acordar el plan con el equipo."
      path="/recursos/herramientas/p1"
      description={DESCRIPTION}
      breadcrumbs={[
        { name: "Recursos", path: "/recursos" },
        { name: "Herramientas", path: "/recursos/herramientas" },
        { name: "Formulador", path: "/recursos/herramientas/p1" },
      ]}
      headerAction={{ href: "/planes?restorePlan=1&segment=aggregator", label: "Planes para organizaciones" }}
    >
      <aside className="mb-6 rounded-xl bg-[var(--iw-semantic-bg-feature)] p-4">
        <h2 className="font-display text-xl font-bold">Planifica cómo se sostendrá la práctica</h2>
        <p className="mt-1 max-w-prose text-sm leading-relaxed">Por ejemplo, enseña a pesar la ración en el taller. En campo, cada familia pesa y registra lo que sirvió. Entre visitas, puede repetirlo al terminar la ronda y consultar sus registros para decidir cuándo reponer.</p>
        <Link href="/#granja-3d" className="inline-flex min-h-12 items-center text-sm font-semibold text-[var(--iw-semantic-action-primary)] underline underline-offset-4">Explorar las tareas de la granja 3D</Link>
      </aside>
      <ProjectFormulator surface="public" />
    </PublicPageShell>
  );
}
