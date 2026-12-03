import type { Metadata } from "next";
import { PublicPageShell } from "@/components/LegalPage";
import { ProjectFormulator } from "@/components/project-templates/ProjectFormulator";
import { buildPageMetadata } from "@/lib/seo";

const TITLE = "Diseño de Proyectos Rurales con Producción Animal · BioCorral";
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
    >
      <ProjectFormulator surface="public" />
    </PublicPageShell>
  );
}
