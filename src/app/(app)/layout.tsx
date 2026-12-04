import type { Metadata } from "next";
import { Suspense } from "react";
import { getSchoolCatalog } from "@/lib/school-catalog-repository";
import ClientAppLayout from "./_client-layout";

export const metadata: Metadata = {
  title: "Panel operativo · BioCorral",
  robots: { index: false, follow: false },
};

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const catalog = await getSchoolCatalog();
  const schoolCatalog = {
    routes: catalog.routes.map((r) => ({
      id: r.id,
      moduleKey: r.moduleKey,
      legacyRouteSlug: r.legacyRouteSlug,
      title: r.title,
    })),
    lessons: catalog.lessons.map((l) => ({
      id: l.id,
      canonicalKey: l.canonicalKey,
      legacyKey: l.legacyKey,
      formacionLessonSlug: l.formacionLessonSlug,
      title: l.title,
    })),
  };

  return (
    <Suspense fallback={<div className="p-8">Cargando...</div>}>
      <ClientAppLayout schoolCatalog={schoolCatalog}>{children}</ClientAppLayout>
    </Suspense>
  );
}
