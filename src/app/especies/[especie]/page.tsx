import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PublicPageShell } from "@/components/LegalPage";
import { SurfacePageBody } from "@/components/PublicSurfacePage";
import { getGuide } from "@/lib/guide-data";
import { buildPageMetadata, fitSeoDescription, fitSeoTitle } from "@/lib/seo";
import { SPECIES_PAGES, getSpeciesPage } from "@/lib/species-pages";

export function generateStaticParams() {
  return SPECIES_PAGES.map((s) => ({ especie: s.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ especie: string }>;
}): Promise<Metadata> {
  const { especie } = await params;
  const page = getSpeciesPage(especie);
  if (!page) {
    return { title: "Especie no encontrada · BioCorral" };
  }
  return buildPageMetadata({
    title: fitSeoTitle(page.title),
    description: fitSeoDescription(page.summary),
    path: `/especies/${page.slug}`,
    ogImage: page.captura.src,
    ogImageAlt: page.captura.alt,
  });
}

export default async function EspeciePage({ params }: { params: Promise<{ especie: string }> }) {
  const { especie } = await params;
  const page = getSpeciesPage(especie);
  if (!page) {
    notFound();
  }
  const guide = getGuide(page.guiaSlug);

  return (
    <PublicPageShell
      title={page.title}
      intro={page.summary}
      path={`/especies/${page.slug}`}
      description={page.summary}
      headerAction={{ href: "/registro", label: "Crear cuenta gratis" }}
    >
      <SurfacePageBody page={page} guide={guide} resuelveTitle="El trabajo que cubre esta especie" />
    </PublicPageShell>
  );
}
