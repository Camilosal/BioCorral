import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PublicPageShell } from "@/components/LegalPage";
import { SurfacePageBody } from "@/components/PublicSurfacePage";
import { BUYER_PROFILES, getBuyerProfile } from "@/lib/buyer-profiles";
import { getGuide } from "@/lib/guide-data";
import { buildPageMetadata, fitSeoDescription, fitSeoTitle } from "@/lib/seo";
import { FARM_PURPOSE_CATALOG } from "@/lib/onboarding";

export function generateStaticParams() {
  return BUYER_PROFILES.map((p) => ({ perfil: p.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ perfil: string }>;
}): Promise<Metadata> {
  const { perfil } = await params;
  const profile = getBuyerProfile(perfil);
  if (!profile) {
    return { title: "Perfil no encontrado · BioCorral" };
  }
  return buildPageMetadata({
    title: fitSeoTitle(profile.title),
    description: fitSeoDescription(profile.summary),
    path: `/perfiles/${profile.slug}`,
    ogImage: profile.captura.src,
    ogImageAlt: profile.captura.alt,
  });
}

export default async function PerfilPage({ params }: { params: Promise<{ perfil: string }> }) {
  const { perfil } = await params;
  const profile = getBuyerProfile(perfil);
  if (!profile) {
    notFound();
  }
  const guide = getGuide(profile.guiaSlug);
  const purpose = FARM_PURPOSE_CATALOG.find((item) => item.key === profile.purposeKey);

  return (
    <PublicPageShell
      title={profile.title}
      intro={profile.summary}
      path={`/perfiles/${profile.slug}`}
      description={profile.summary}
      headerAction={{ href: "/registro", label: "Crear cuenta gratis" }}
    >
      <SurfacePageBody
        page={profile}
        guide={guide}
        resuelveTitle={purpose ? `Lo que buscas: ${purpose.label.toLowerCase()}` : "Lo que buscas en la granja"}
        modulo={profile.modulo}
      />
    </PublicPageShell>
  );
}
