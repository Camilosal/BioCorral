import Image from "next/image";
import { ArrowRight } from "lucide-react";
import { SchoolLessonAction } from "@/components/SchoolLessonAction";
import { runWithFarmContext } from "@/db/tenant-context";
import { getSessionUser } from "@/lib/auth";
import { getProgressiveOnboardingState } from "@/lib/onboarding-server";
import { FARM_PURPOSE_CATALOG } from "@/lib/onboarding";
import { getSchoolCatalog } from "@/lib/school-catalog-repository";
import { getRecommendedRouteIdsForPurposes, type SchoolCurriculumRouteId } from "@/lib/school-curriculum";

export const dynamic = "force-dynamic";

const routeImages: Record<SchoolCurriculumRouteId, string> = {
  diagnostico_mejora: "/media/acciones/decidir.webp",
  tecnologia_campo: "/media/acciones/qr.webp",
  manejo_bienestar: "/media/acciones/especies.webp",
  nutricion_bodega: "/media/acciones/rutinas.webp",
  sanidad_bioseguridad: "/media/bitacora/sanidad.webp",
  produccion_calidad: "/media/bitacora/huevos.webp",
  reproduccion_reemplazo: "/media/acciones/especies.webp",
  autoconsumo_familiar: "/media/bitacora/huevos.webp",
  gestion_economica: "/media/bitacora/costos.webp",
  comercializacion_red: "/media/bitacora/costos.webp",
  sostenibilidad_mejora: "/media/bitacora/compost.webp",
  organizacion_colectiva: "/media/bitacora/proyecto.webp",
  acompanamiento_extension: "/media/acciones/aprender.webp",
  evaluacion_continuidad: "/media/acciones/decidir.webp",
};

export default async function EscuelaPage() {
  const [catalog, user] = await Promise.all([getSchoolCatalog(), getSessionUser().catch(() => null)]);
  const onboarding = user?.farmId
    ? await runWithFarmContext(user.farmId, () =>
        getProgressiveOnboardingState({ evaluateTriggers: false, userId: user.id }),
      ).catch(() => null)
    : null;
  const purpose = onboarding?.config.primaryPurpose ?? onboarding?.config.purposes?.[0];
  const purposeLabel = FARM_PURPOSE_CATALOG.find((item) => item.key === purpose)?.label;
  const lessons = new Map(catalog.lessons.map((lesson) => [lesson.canonicalKey, lesson]));
  const routes = catalog.routes.flatMap((route) => {
    const lesson = lessons.get(route.inauguralLessonId) ?? catalog.lessons.find((item) => item.routeId === route.id);
    if (!lesson) return [];
    return [{
      id: route.id,
      title: route.title,
      description: route.objective,
      stage: route.stageKey,
      image: routeImages[route.id] ?? "/media/acciones/aprender.webp",
      href: `/escuela/${route.id}/${lesson.canonicalKey}`,
    }];
  });
  const recommended = (purpose ? getRecommendedRouteIdsForPurposes([purpose], purpose) : [])
    .flatMap((id) => routes.filter((route) => route.id === id));
  const recommendedIds = new Set(recommended.map((route) => route.id));
  const others = routes.filter((route) => !recommendedIds.has(route.id));

  function cards(items: typeof routes, ordered = false) {
    const List = ordered ? "ol" : "ul";
    return (
      <List className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-4">
        {items.map((item, index) => (
          <li key={item.id} className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)]">
            <Image src={item.image} alt="" width={720} height={320}
              sizes="(min-width: 1536px) 22vw, (min-width: 1024px) 28vw, 45vw"
              className="h-20 w-full object-cover sm:h-24" />
            <div className="flex flex-1 flex-col items-start gap-2 p-3">
              <h3 className="font-display text-sm font-semibold sm:text-base">{ordered && `${index + 1}. `}{item.title}</h3>
              <p className="text-xs leading-relaxed text-[var(--iw-semantic-text-secondary)] sm:text-sm">{item.description}</p>
              <SchoolLessonAction href={item.href} label={`Abrir práctica de ${item.title}`}
                className="mt-auto inline-flex min-h-11 items-center gap-2 rounded-[var(--iw-radius-control)] bg-[var(--iw-semantic-action-primary)] px-3 text-sm font-semibold text-[var(--iw-semantic-action-primary-text)] hover:bg-[var(--iw-semantic-action-primary-hover)]">
                Abrir práctica <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </SchoolLessonAction>
            </div>
          </li>
        ))}
      </List>
    );
  }

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="font-display text-2xl font-semibold sm:text-3xl">Escuela BioCorral</h1>
        <p className="text-sm text-[var(--iw-semantic-text-secondary)]">
          Las microlecciones también se abren desde el registro de una tarea y su confirmación.
        </p>
      </header>
      {recommended.length > 0 ? (
        <section className="space-y-3" aria-labelledby="recommended-school-route">
          <div>
            <h2 id="recommended-school-route" className="font-display text-xl font-semibold">Tu ruta · {purposeLabel}</h2>
            <p className="text-sm text-[var(--iw-semantic-text-secondary)]">Prácticas ordenadas según tu propósito principal.</p>
          </div>
          {cards(recommended, true)}
        </section>
      ) : (
        <p className="text-sm text-[var(--iw-semantic-text-secondary)]">Elige tu propósito en «Mi plan de granja» para ver una ruta recomendada.</p>
      )}
      {others.length > 0 && (
        <details open={recommended.length === 0} className="rounded-xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] p-4">
          <summary className="cursor-pointer font-semibold">{recommended.length ? "Explorar otras prácticas" : "Explorar prácticas"}</summary>
          <div className="mt-4 space-y-5">
            {catalog.stages.map((stage) => {
              const items = others.filter((route) => route.stage === stage.key);
              return items.length ? (
                <section key={stage.key} className="space-y-2" aria-label={stage.title}>
                  <h2 className="font-display text-base font-semibold">{stage.title}</h2>
                  {cards(items)}
                </section>
              ) : null;
            })}
          </div>
        </details>
      )}
    </div>
  );
}
