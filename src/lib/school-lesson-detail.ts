import "server-only";

import { resolveFormacionStationQrUrl } from "@/lib/formacion-practice-bridge";
import { resolveRouteAndLessonFromCatalog } from "@/lib/school-catalog-repository";
import { FORMACION_FLAGSHIP_PROGRAM_SLUG } from "@/lib/school-curriculum";

export async function getSchoolLessonDetail(routeId: string, lessonId: string) {
  const { catalog, route, lesson } = await resolveRouteAndLessonFromCatalog(routeId, lessonId);
  if (!route || !lesson || lesson.routeId !== route.id) return null;

  return {
    lesson,
    routeTitle: route.title,
    siblings: catalog.lessons
      .filter((item) => item.routeId === route.id && item.canonicalKey !== lesson.canonicalKey)
      .map((item) => ({ title: item.title, href: `/escuela/${route.id}/${item.canonicalKey}` })),
    qrHref: resolveFormacionStationQrUrl({
      recursoSlug: route.formacionProgramSlug || FORMACION_FLAGSHIP_PROGRAM_SLUG,
      estacion: `granja_${route.id}`,
      modulo: route.id,
      leccion: lesson.formacionLessonSlug || lesson.canonicalKey,
    }),
  };
}

export type SchoolLessonDetail = NonNullable<Awaited<ReturnType<typeof getSchoolLessonDetail>>>;
