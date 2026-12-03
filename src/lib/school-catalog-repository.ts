import { asc, eq } from "drizzle-orm";
import { controlDb } from "@/db/control";
import { schoolMicrolessons, schoolModules } from "@/db/schema";
import { normalizeFarmPurposes, type FarmPurposeKey } from "@/lib/onboarding";
import {
  FORMACION_FLAGSHIP_PROGRAM_SLUG,
  SCHOOL_CURRICULUM_ROUTES,
  SCHOOL_MICROLESSONS,
  SCHOOL_STAGES,
  getSchoolMicroLessonById,
  getSchoolRouteById,
  type SchoolAccessLevel,
  type SchoolCouplingMode,
  type SchoolCurriculumRoute,
  type SchoolCurriculumRouteId,
  type SchoolInsightFamily,
  type SchoolMicroLesson,
  type SchoolNetworkCategory,
  type SchoolStage,
  type SchoolStageKey,
} from "@/lib/school-curriculum";

export interface SchoolCatalogSnapshot {
  source: "database" | "seed_fallback";
  stages: readonly SchoolStage[];
  routes: readonly SchoolCurriculumRoute[];
  lessons: readonly SchoolMicroLesson[];
  syncedAt: string | null;
}

const CACHE_TTL_MS = 60_000;
let cachedCatalog: { expiresAt: number; data: SchoolCatalogSnapshot } | null = null;

export function invalidateSchoolCatalogCache(): void {
  cachedCatalog = null;
}

const VALID_STAGE_KEYS = new Set<string>(SCHOOL_STAGES.map((s) => s.key));
const VALID_ACCESS_LEVELS = new Set<string>([
  "L0_esencial",
  "L1_capsula",
  "L2_intro_gratis",
  "L3_microleccion",
  "L4_ruta",
  "L5_cohorte",
]);
const VALID_COUPLING_MODES = new Set<string>(["app_native", "hybrid", "formacion_hub"]);

function mapDbModuleToRoute(row: typeof schoolModules.$inferSelect): SchoolCurriculumRoute {
  const stageKey: SchoolStageKey = VALID_STAGE_KEYS.has(row.stageKey)
    ? (row.stageKey as SchoolStageKey)
    : "tramo_operacion";
  const couplingMode: SchoolCouplingMode = VALID_COUPLING_MODES.has(row.couplingMode)
    ? (row.couplingMode as SchoolCouplingMode)
    : "app_native";
  const defaultLevel: SchoolAccessLevel = VALID_ACCESS_LEVELS.has(row.defaultLevel)
    ? (row.defaultLevel as SchoolAccessLevel)
    : "L2_intro_gratis";

  return {
    id: row.routeId as SchoolCurriculumRouteId,
    moduleKey: row.moduleKey,
    stageKey,
    order: row.sortOrder,
    couplingMode,
    title: row.title,
    objective: row.objective,
    connectedModules: Array.isArray(row.connectedRoutesJson) ? row.connectedRoutesJson : [],
    purposes: normalizeFarmPurposes(row.purposeKeysJson),
    defaultLevel,
    inauguralLessonId: row.inauguralLessonKey,
    legacyRouteSlug: row.formacionRouteSlug || `iwg-ruta-${row.routeId.replace(/_/g, "-")}`,
    formacionProgramSlug: FORMACION_FLAGSHIP_PROGRAM_SLUG,
  };
}

function mapDbLessonToMicroLesson(
  row: typeof schoolMicrolessons.$inferSelect,
  routeByModuleKey: Map<string, SchoolCurriculumRoute>,
): SchoolMicroLesson {
  const fallback = getSchoolMicroLessonById(row.canonicalKey);
  const route = routeByModuleKey.get(row.moduleKey);
  const level: SchoolAccessLevel = VALID_ACCESS_LEVELS.has(row.accessLevel)
    ? (row.accessLevel as SchoolAccessLevel)
    : fallback?.level ?? "L2_intro_gratis";
  const rawMeta = (row.editorialMetaJson || {}) as Record<string, unknown>;

  return {
    id: row.canonicalKey,
    canonicalKey: row.canonicalKey,
    legacyKey: row.legacyKey,
    moduleKey: row.moduleKey,
    routeId: route?.id ?? fallback?.routeId ?? "manejo_bienestar",
    stageKey: route?.stageKey ?? fallback?.stageKey ?? "tramo_operacion",
    order: row.sortOrder,
    title: row.title,
    level,
    durationMinutes: row.durationMinutes,
    purposes: normalizeFarmPurposes(row.purposeKeysJson),
    species: Array.isArray(row.speciesJson) ? row.speciesJson : [],
    block1FieldQuestion: row.fieldQuestion,
    block2LearningBenefit: row.learningBenefit,
    block3PlainExplanation: row.plainExplanation,
    block4SpeciesStageExample: row.speciesStageExample,
    block5Checklist: Array.isArray(row.checklistJson) ? row.checklistJson : [],
    block6PracticeTask: row.practiceTask,
    block7PracticeModuleHref: row.practiceModuleHref,
    block8FollowUpInsightFamily: (row.insightFamily || "huevos") as SchoolInsightFamily,
    block9NetworkCategory: (row.networkCategory || "tecnicos") as SchoolNetworkCategory,
    block10EditorialMeta: {
      version: row.editorialVersion || "1.0.0",
      sources: Array.isArray(rawMeta.sources)
        ? rawMeta.sources.map((s) => String(s))
        : ["Ruta Maestra BioCorral v0.2"],
      reviewedBy:
        typeof rawMeta.reviewedBy === "string" && rawMeta.reviewedBy
          ? rawMeta.reviewedBy
          : "Equipo BioCorral",
      lastReviewedAt:
        typeof rawMeta.lastReviewedAt === "string" && rawMeta.lastReviewedAt
          ? rawMeta.lastReviewedAt
          : "2026-12-03",
      normCode: typeof rawMeta.normCode === "string" ? rawMeta.normCode : fallback?.block10EditorialMeta.normCode,
      appGuideSlug: row.appGuideSlug || fallback?.block10EditorialMeta.appGuideSlug || "primeros-pasos",
    },
    formacionLessonSlug: row.formacionLessonSlug ?? fallback?.formacionLessonSlug ?? null,
    formacionProgramSlug: row.formacionProgramSlug || FORMACION_FLAGSHIP_PROGRAM_SLUG,
  };
}

export async function getSchoolCatalog(options?: { bypassCache?: boolean }): Promise<SchoolCatalogSnapshot> {
  if (!options?.bypassCache && cachedCatalog && cachedCatalog.expiresAt > Date.now()) {
    return cachedCatalog.data;
  }

  try {
    const [modRows, lessonRows] = await Promise.all([
      controlDb
        .select()
        .from(schoolModules)
        .where(eq(schoolModules.status, "published"))
        .orderBy(asc(schoolModules.sortOrder)),
      controlDb
        .select()
        .from(schoolMicrolessons)
        .where(eq(schoolMicrolessons.status, "published"))
        .orderBy(asc(schoolMicrolessons.sortOrder)),
    ]);

    if (modRows.length > 0 && lessonRows.length > 0) {
      const routes = modRows.map(mapDbModuleToRoute);
      const routeByModuleKey = new Map(routes.map((r) => [r.moduleKey, r]));
      const lessons = lessonRows.map((row) => mapDbLessonToMicroLesson(row, routeByModuleKey));
      const latestSync = lessonRows.reduce<Date | null>((acc, r) => {
        if (!r.syncedAt) return acc;
        return !acc || r.syncedAt > acc ? r.syncedAt : acc;
      }, null);

      const snapshot: SchoolCatalogSnapshot = {
        source: "database",
        stages: SCHOOL_STAGES,
        routes,
        lessons,
        syncedAt: latestSync ? latestSync.toISOString() : null,
      };
      cachedCatalog = { expiresAt: Date.now() + CACHE_TTL_MS, data: snapshot };
      return snapshot;
    }
  } catch {
    // Fallback seguro al contrato tipado si aún no se aplicó 0046 o en entornos sin BD inicializada
  }

  const fallback: SchoolCatalogSnapshot = {
    source: "seed_fallback",
    stages: SCHOOL_STAGES,
    routes: SCHOOL_CURRICULUM_ROUTES,
    lessons: SCHOOL_MICROLESSONS,
    syncedAt: null,
  };
  cachedCatalog = { expiresAt: Date.now() + CACHE_TTL_MS, data: fallback };
  return fallback;
}

export interface RemoteCatalogPayload {
  modules?: Array<{
    moduleKey: string;
    stageKey: string;
    order?: number;
    slug?: string;
    legacyRouteSlug?: string;
    title: string;
    objective: string;
    couplingMode?: string;
    connectedRoutes?: string[];
    purposeKeys?: string[];
    defaultLevel?: string;
    inauguralLessonKey: string;
  }>;
  microlessons?: Array<{
    canonicalKey: string;
    legacyKey?: string | null;
    moduleKey: string;
    order?: number;
    title: string;
    durationMinutes?: number;
    accessLevel?: string;
    purposeKeys?: string[];
    species?: string[];
    fieldQuestion: string;
    learningBenefit: string;
    plainExplanation: string;
    speciesStageExample?: string;
    checklist?: string[];
    practiceTask: string;
    practiceModuleHref: string;
    insightFamily: string;
    networkCategory?: string;
    appGuideSlug?: string;
    formacionLessonSlug?: string | null;
    formacionProgramSlug?: string;
    editorialVersion?: string;
    editorialMeta?: Record<string, unknown>;
    status?: string;
  }>;
}

export async function syncSchoolCatalogFromPayload(
  payload: RemoteCatalogPayload,
  dbClient: Pick<typeof controlDb, "transaction"> = controlDb,
): Promise<{ modulesUpserted: number; microlessonsUpserted: number; syncedAt: string }> {
  const modulesInput = Array.isArray(payload.modules) ? payload.modules : [];
  const lessonsInput = Array.isArray(payload.microlessons) ? payload.microlessons : [];

  const now = new Date();
  const routeByModuleKey = new Map(SCHOOL_CURRICULUM_ROUTES.map((r) => [r.moduleKey, r]));

  await dbClient.transaction(async (tx) => {
    for (const mod of modulesInput) {
      const localFallback = routeByModuleKey.get(mod.moduleKey);
      const routeId = localFallback?.id ?? mod.slug?.replace(/-/g, "_") ?? mod.moduleKey.toLowerCase();
      await tx
        .insert(schoolModules)
        .values({
          moduleKey: mod.moduleKey,
          routeId,
          stageKey: mod.stageKey,
          title: mod.title,
          objective: mod.objective,
          couplingMode: mod.couplingMode || localFallback?.couplingMode || "app_native",
          connectedRoutesJson: Array.isArray(mod.connectedRoutes)
            ? mod.connectedRoutes
            : [...(localFallback?.connectedModules ?? [])],
          purposeKeysJson: normalizeFarmPurposes(mod.purposeKeys),
          formacionRouteSlug: mod.legacyRouteSlug || localFallback?.legacyRouteSlug || null,
          defaultLevel: mod.defaultLevel || localFallback?.defaultLevel || "L2_intro_gratis",
          inauguralLessonKey: mod.inauguralLessonKey,
          sortOrder: Number(mod.order || localFallback?.order || 1),
          status: "published",
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: schoolModules.moduleKey,
          set: {
            routeId,
            stageKey: mod.stageKey,
            title: mod.title,
            objective: mod.objective,
            couplingMode: mod.couplingMode || localFallback?.couplingMode || "app_native",
            connectedRoutesJson: Array.isArray(mod.connectedRoutes)
              ? mod.connectedRoutes
              : [...(localFallback?.connectedModules ?? [])],
            purposeKeysJson: normalizeFarmPurposes(mod.purposeKeys),
            formacionRouteSlug: mod.legacyRouteSlug || localFallback?.legacyRouteSlug || null,
            defaultLevel: mod.defaultLevel || localFallback?.defaultLevel || "L2_intro_gratis",
            inauguralLessonKey: mod.inauguralLessonKey,
            sortOrder: Number(mod.order || localFallback?.order || 1),
            status: "published",
            updatedAt: now,
          },
        });
    }

    for (const lec of lessonsInput) {
      const fallback = getSchoolMicroLessonById(lec.canonicalKey);
      const values = {
        canonicalKey: lec.canonicalKey,
        legacyKey: lec.legacyKey ?? fallback?.legacyKey ?? null,
        moduleKey: lec.moduleKey,
        title: lec.title,
        durationMinutes: Number(lec.durationMinutes || 4),
        accessLevel: lec.accessLevel || "L2_intro_gratis",
        purposeKeysJson: normalizeFarmPurposes(lec.purposeKeys),
        speciesJson: Array.isArray(lec.species) ? lec.species : [],
        fieldQuestion: lec.fieldQuestion,
        learningBenefit: lec.learningBenefit,
        plainExplanation: lec.plainExplanation,
        speciesStageExample: lec.speciesStageExample || "",
        checklistJson: Array.isArray(lec.checklist) ? lec.checklist : [],
        practiceTask: lec.practiceTask,
        practiceModuleHref: lec.practiceModuleHref,
        insightFamily: lec.insightFamily,
        networkCategory: lec.networkCategory || "tecnicos",
        appGuideSlug: lec.appGuideSlug || fallback?.block10EditorialMeta.appGuideSlug || "primeros-pasos",
        formacionLessonSlug: lec.formacionLessonSlug ?? fallback?.formacionLessonSlug ?? null,
        formacionProgramSlug: lec.formacionProgramSlug || FORMACION_FLAGSHIP_PROGRAM_SLUG,
        editorialMetaJson: lec.editorialMeta || {},
        editorialVersion: lec.editorialVersion || "1.0.0",
        status: lec.status || "published",
        sortOrder: Number(lec.order || fallback?.order || 1),
        syncedAt: now,
        updatedAt: now,
      };
      await tx
        .insert(schoolMicrolessons)
        .values(values)
        .onConflictDoUpdate({
          target: schoolMicrolessons.canonicalKey,
          set: values,
        });
    }
  });

  invalidateSchoolCatalogCache();
  return {
    modulesUpserted: modulesInput.length,
    microlessonsUpserted: lessonsInput.length,
    syncedAt: now.toISOString(),
  };
}

export async function seedSchoolCatalogIfEmpty(): Promise<{
  seeded: boolean;
  modulesCount: number;
  microlessonsCount: number;
}> {
  const existingMods = await controlDb.select({ moduleKey: schoolModules.moduleKey }).from(schoolModules).limit(1);
  const existingLessons = await controlDb
    .select({ canonicalKey: schoolMicrolessons.canonicalKey })
    .from(schoolMicrolessons)
    .limit(1);

  if (existingMods.length > 0 && existingLessons.length > 0) {
    return { seeded: false, modulesCount: 0, microlessonsCount: 0 };
  }

  const res = await syncSchoolCatalogFromPayload({
    modules: SCHOOL_CURRICULUM_ROUTES.map((r) => ({
      moduleKey: r.moduleKey,
      stageKey: r.stageKey,
      order: r.order,
      legacyRouteSlug: r.legacyRouteSlug,
      title: r.title,
      objective: r.objective,
      couplingMode: r.couplingMode,
      connectedRoutes: [...r.connectedModules],
      purposeKeys: [...r.purposes] as FarmPurposeKey[],
      defaultLevel: r.defaultLevel,
      inauguralLessonKey: r.inauguralLessonId,
    })),
    microlessons: SCHOOL_MICROLESSONS.map((l) => ({
      canonicalKey: l.canonicalKey,
      legacyKey: l.legacyKey ?? null,
      moduleKey: l.moduleKey,
      order: l.order,
      title: l.title,
      durationMinutes: l.durationMinutes,
      accessLevel: l.level,
      purposeKeys: [...l.purposes] as FarmPurposeKey[],
      species: [...l.species],
      fieldQuestion: l.block1FieldQuestion,
      learningBenefit: l.block2LearningBenefit,
      plainExplanation: l.block3PlainExplanation,
      speciesStageExample: l.block4SpeciesStageExample,
      checklist: [...l.block5Checklist],
      practiceTask: l.block6PracticeTask,
      practiceModuleHref: l.block7PracticeModuleHref,
      insightFamily: l.block8FollowUpInsightFamily,
      networkCategory: l.block9NetworkCategory,
      appGuideSlug: l.block10EditorialMeta.appGuideSlug,
      formacionLessonSlug: l.formacionLessonSlug ?? null,
      formacionProgramSlug: l.formacionProgramSlug || FORMACION_FLAGSHIP_PROGRAM_SLUG,
      editorialVersion: l.block10EditorialMeta.version,
      editorialMeta: l.block10EditorialMeta as unknown as Record<string, unknown>,
      status: "published",
    })),
  });

  return {
    seeded: true,
    modulesCount: res.modulesUpserted,
    microlessonsCount: res.microlessonsUpserted,
  };
}

export async function resolveRouteAndLessonFromCatalog(routeIdOrKey: string, lessonIdOrKey: string) {
  const catalog = await getSchoolCatalog();
  const route = getSchoolRouteById(routeIdOrKey, catalog.routes);
  const lesson = getSchoolMicroLessonById(lessonIdOrKey, catalog.lessons);
  return { catalog, route, lesson };
}
