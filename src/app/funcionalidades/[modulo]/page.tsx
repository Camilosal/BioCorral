import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PublicPageShell } from "@/components/LegalPage";
import { SurfacePageBody } from "@/components/PublicSurfacePage";
import { getGuide } from "@/lib/guide-data";
import { MODULE_PAGES, getModulePage } from "@/lib/module-pages";
import { buildPageMetadata, fitSeoDescription, fitSeoTitle } from "@/lib/seo";

export function generateStaticParams() {
  return MODULE_PAGES.map((m) => ({ modulo: m.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ modulo: string }>;
}): Promise<Metadata> {
  const { modulo } = await params;
  const module = getModulePage(modulo);
  if (!module) {
    return { title: "Módulo no encontrado · BioCorral" };
  }
  return buildPageMetadata({
    title: fitSeoTitle(module.title),
    description: fitSeoDescription(module.summary),
    path: `/funcionalidades/${module.slug}`,
    ogImage: module.captura.src,
    ogImageAlt: module.captura.alt,
  });
}

export default async function ModuloPage({ params }: { params: Promise<{ modulo: string }> }) {
  const { modulo } = await params;
  const module = getModulePage(modulo);
  if (!module) {
    notFound();
  }
  const guide = getGuide(module.guiaSlug);

  return (
    <PublicPageShell
      title={module.title}
      intro={module.summary}
      path={`/funcionalidades/${module.slug}`}
      description={module.summary}
      headerAction={{ href: "/registro", label: "Crear cuenta gratis" }}
    >
      <SurfacePageBody page={module} guide={guide} resuelveTitle="El trabajo que cubre este módulo" />
    </PublicPageShell>
  );
}
