import { NextResponse } from "next/server";
import { withApiHandler } from "@/lib/api-handler";
import { getSessionUser } from "@/lib/auth";
import { getProgressiveOnboardingState } from "@/lib/onboarding-server";
import { getSchoolCatalog } from "@/lib/school-catalog-repository";
import { getRecommendedRouteIdsForPurposes } from "@/lib/school-curriculum";

export const dynamic = "force-dynamic";

/**
 * GET /api/escuela/catalogo
 * Devuelve los 5 tramos, 14 módulos y microlecciones publicadas (sin llaves técnicas en etiquetas)
 * más las rutas recomendadas para el propósito activo del usuario (preparado para caché offline).
 */
export const GET = withApiHandler(async () => {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  }

  const [catalog, onboarding] = await Promise.all([
    getSchoolCatalog(),
    getProgressiveOnboardingState({ evaluateTriggers: false, userId: user.id }).catch(() => null),
  ]);

  const userPurposes = onboarding?.config.purposes ?? [];
  const primaryPurpose = onboarding?.config.primaryPurpose ?? null;
  const recommendedRouteIds = getRecommendedRouteIdsForPurposes(userPurposes, primaryPurpose);

  return NextResponse.json(
    {
      ok: true,
      source: catalog.source,
      syncedAt: catalog.syncedAt,
      recommendedRouteIds,
      stages: catalog.stages,
      modules: catalog.routes.map((r) => ({
        id: r.id,
        stageKey: r.stageKey,
        order: r.order,
        couplingMode: r.couplingMode,
        title: r.title,
        objective: r.objective,
        connectedModules: r.connectedModules,
        purposes: r.purposes,
        inauguralLessonId: r.inauguralLessonId,
      })),
      microlessons: catalog.lessons,
    },
    { headers: { "Cache-Control": "private, max-age=120" } },
  );
});
