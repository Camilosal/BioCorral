import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { appSettings, birdAcquisitions, farms, users } from "@/db/schema";
import { POST as adoptionPOST, GET as adoptionGET } from "@/app/api/analisis/kpis-adopcion/route";
import { runWithFarmContext } from "@/db/tenant-context";
import * as authMod from "@/lib/auth";
import { invalidateSettingsCache } from "@/lib/settings";
import { GET as onboardingGET, PATCH as onboardingPATCH } from "@/app/api/onboarding/route";
import {
  FARM_PURPOSE_CATALOG,
  VALID_FARM_PURPOSES,
  createDefaultProgressiveConfig,
  normalizeFarmPurposes,
  resolvePurposeProfileMode,
  sanitizeProgressiveConfig,
} from "@/lib/onboarding";
import {
  BEHAVIORAL_NUDGE_GROUPS,
  pickAdaptiveNudge,
  resolveNudgeContextMeta,
} from "@/lib/behavioral-nudges";
import {
  adaptMicroInsightForPurpose,
  buildEggMicroInsight,
  buildFeedMicroInsight,
  inferInsightFamily,
  resolveEssentialHabitSteps,
} from "@/lib/micro-insights";
import {
  SCHOOL_BASE_ROUTE,
  SCHOOL_CURRICULUM_ROUTES,
  SCHOOL_MICROLESSONS,
  SCHOOL_MODULE_MOUNTED,
  resolveSchoolLearningBridge,
  type SchoolInsightFamily,
} from "@/lib/school-curriculum";
import { getGuide } from "@/lib/guide-data";
import {
  buildIwagranjaFormacionSsoUrl,
  resolveFormacionEntitlements,
  resolveFormacionStudentEmail,
} from "@/lib/formacion-sso";
import { mockRequest, parseJson } from "./helpers";

function createMemoryStorage(): Pick<Storage, "getItem" | "setItem"> {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
  };
}

describe("Cadena Onboarding (Propósitos) -> 69 Nudges -> MicroInsights -> Contrato Escuela", () => {
  const testFarmId = crypto.randomUUID();
  const tempUserId = crypto.randomUUID();
  const secondUserId = crypto.randomUUID();
  const suffix = testFarmId.slice(0, 8);

  beforeAll(async () => {
    await db.insert(farms).values({
      id: testFarmId,
      slug: `test-purposes-${suffix}`,
      name: `Granja Test Propósitos ${suffix}`,
    });

    await db.insert(users).values([
      {
        id: tempUserId,
        username: `purp_actor_one_${suffix}`,
        passwordHash: "hash-not-used",
        name: "Operario Test Propósitos Uno",
        role: "operario",
        farmId: testFarmId,
      },
      {
        id: secondUserId,
        username: `purp_actor_two_${suffix}`,
        passwordHash: "hash-not-used",
        name: "Operario Test Propósitos Dos",
        role: "operario",
        farmId: testFarmId,
      },
    ]);
  });

  afterAll(async () => {
    vi.mocked(authMod.getSessionUser).mockResolvedValue({
      id: "test-user",
      username: "test",
      name: "Test User",
      role: "admin",
      farmId: "00000000-0000-0000-0000-000000000001",
    });

    await runWithFarmContext(testFarmId, async () => {
      invalidateSettingsCache();
      await db.delete(birdAcquisitions).where(eq(birdAcquisitions.farmId, testFarmId));
      await db.delete(appSettings).where(eq(appSettings.farmId, testFarmId));
    });
    await db.delete(users).where(eq(users.farmId, testFarmId));
    await db.delete(farms).where(eq(farms.id, testFarmId));
  });

  it("normaliza propósitos combinables, resuelve el modo de perfil y sanea la configuración progresiva", () => {
    expect(FARM_PURPOSE_CATALOG).toHaveLength(7);
    expect(VALID_FARM_PURPOSES).toHaveLength(7);

    expect(
      normalizeFarmPurposes(["hogar", "invalido", "ingresos", "hogar", "reproduccion", "proyecto", 123]),
    ).toEqual(["hogar", "ingresos", "sanidad_bienestar", "proyecto"]);

    const INTERNAL_CODE_RE = /\b(RM\d{2}|P[1-7]|esc-[a-z0-9-]+)\b/;
    for (const def of FARM_PURPOSE_CATALOG) {
      expect(def.label).not.toMatch(INTERNAL_CODE_RE);
      expect(def.shortLabel).not.toMatch(INTERNAL_CODE_RE);
      expect(def.description).not.toMatch(INTERNAL_CODE_RE);
    }

    expect(resolvePurposeProfileMode([])).toBe("neutral");
    expect(resolvePurposeProfileMode(["hogar"])).toBe("hogar");
    expect(resolvePurposeProfileMode(["ingresos"])).toBe("ingresos");
    expect(resolvePurposeProfileMode(["hogar", "ingresos"])).toBe("mixto");

    const base = createDefaultProgressiveConfig("PEQUENO");
    expect(base.purposes).toEqual([]);
    expect(base.primaryPurpose).toBeNull();

    const sanitized = sanitizeProgressiveConfig({
      scale: "PEQUENO",
      purposes: ["hogar", "invalido", "sostenibilidad"],
      primaryPurpose: "proyecto", // no está en purposes -> cae en el primero válido ("hogar")
      projectPurposes: ["proyecto", "invalido_libre"],
      acceptedSharedPurposes: ["aprendizaje", ""],
    });

    expect(sanitized.purposes).toEqual(["hogar", "sostenibilidad"]);
    expect(sanitized.primaryPurpose).toBe("hogar");
    expect(sanitized.projectPurposes).toEqual(["proyecto"]);
    expect(sanitized.acceptedSharedPurposes).toEqual(["aprendizaje"]);
  });

  it("aísla propósitos por actor y rechaza sobrescrituras obsoletas y consentimiento sin fuente", async () => {
    vi.mocked(authMod.getSessionUser).mockResolvedValue({
      id: tempUserId,
      username: `purp_actor_one_${suffix}`,
      name: "Operario Test Propósitos Uno",
      role: "operario",
      farmId: testFarmId,
    });

    const firstWrite = await onboardingPATCH(
      mockRequest("http://localhost/api/onboarding", {
        method: "PATCH",
        body: {
          purposes: ["ingresos", "hogar", "no_valido", "hogar"],
          primaryPurpose: "ingresos",
          expectedPurposeVersion: 0,
        },
      }),
    );
    expect(firstWrite.status).toBe(200);
    const firstBody = (await parseJson(firstWrite)) as any;
    expect(firstBody.config.purposes).toEqual(["ingresos", "hogar"]);
    expect(firstBody.config.primaryPurpose).toBe("ingresos");
    expect(firstBody.purposeVersion).toBe(1);

    const staleWrite = await onboardingPATCH(
      mockRequest("http://localhost/api/onboarding", {
        method: "PATCH",
        body: { purposes: ["sostenibilidad"], expectedPurposeVersion: 0 },
      }),
    );
    expect(staleWrite.status).toBe(409);
    expect((await parseJson(staleWrite) as any).code).toBe("PURPOSE_VERSION_CONFLICT");

    const noVersionWrite = await onboardingPATCH(
      mockRequest("http://localhost/api/onboarding", {
        method: "PATCH",
        body: { purposes: ["hogar"] },
      }),
    );
    expect(noVersionWrite.status).toBe(400);

    const unsupportedConsent = await onboardingPATCH(
      mockRequest("http://localhost/api/onboarding", {
        method: "PATCH",
        body: {
          projectPurposes: ["proyecto"],
          acceptedSharedPurposes: ["aprendizaje"],
        },
      }),
    );
    expect(unsupportedConsent.status).toBe(409);
    expect((await parseJson(unsupportedConsent) as any).code).toBe("PROJECT_CONSENT_SOURCE_UNAVAILABLE");

    vi.mocked(authMod.getSessionUser).mockResolvedValue({
      id: secondUserId,
      username: `purp_actor_two_${suffix}`,
      name: "Operario Test Propósitos Dos",
      role: "operario",
      farmId: testFarmId,
    });
    const secondWrite = await onboardingPATCH(
      mockRequest("http://localhost/api/onboarding", {
        method: "PATCH",
        body: {
          purposes: ["hogar"],
          primaryPurpose: "hogar",
          expectedPurposeVersion: 0,
        },
      }),
    );
    expect(secondWrite.status).toBe(200);
    expect((await parseJson(secondWrite) as any).purposeVersion).toBe(1);

    vi.mocked(authMod.getSessionUser).mockResolvedValue({
      id: tempUserId,
      username: `purp_actor_one_${suffix}`,
      name: "Operario Test Propósitos Uno",
      role: "operario",
      farmId: testFarmId,
    });
    const firstActorGet = await onboardingGET(mockRequest("http://localhost/api/onboarding"));
    const firstActorState = (await parseJson(firstActorGet)) as any;
    expect(firstActorState.config.purposes).toEqual(["ingresos", "hogar"]);
    expect(firstActorState.config.projectPurposes).toEqual([]);
    expect(firstActorState.config.acceptedSharedPurposes).toEqual([]);
    expect(firstActorState.purposeVersion).toBe(1);

    vi.mocked(authMod.getSessionUser).mockResolvedValue({
      id: secondUserId,
      username: `purp_actor_two_${suffix}`,
      name: "Operario Test Propósitos Dos",
      role: "operario",
      farmId: testFarmId,
    });
    const secondActorGet = await onboardingGET(mockRequest("http://localhost/api/onboarding"));
    const secondActorState = (await parseJson(secondActorGet)) as any;
    expect(secondActorState.config.purposes).toEqual(["hogar"]);
    expect(secondActorState.purposeVersion).toBe(1);

    vi.mocked(authMod.getSessionUser).mockResolvedValue({
      id: tempUserId,
      username: `purp_actor_one_${suffix}`,
      name: "Operario Test Propósitos Uno",
      role: "operario",
      farmId: testFarmId,
    });
    const concurrentWrites = await Promise.all([
      onboardingPATCH(mockRequest("http://localhost/api/onboarding", {
        method: "PATCH",
        body: { purposes: ["aprendizaje"], expectedPurposeVersion: 1 },
      })),
      onboardingPATCH(mockRequest("http://localhost/api/onboarding", {
        method: "PATCH",
        body: { purposes: ["sostenibilidad"], expectedPurposeVersion: 1 },
      })),
    ]);
    expect(concurrentWrites.map((response) => response.status).sort()).toEqual([200, 409]);
  });

  it("mantiene la primera utilidad falsa ante telemetría y solo la confirma con una operación persistida", async () => {
    vi.mocked(authMod.getSessionUser).mockResolvedValue({
      id: tempUserId,
      username: `purp_actor_one_${suffix}`,
      name: "Operario Test Propósitos Uno",
      role: "admin",
      farmId: testFarmId,
    });

    const telemetryRes = await adoptionPOST(
      mockRequest("http://localhost/api/analisis/kpis-adopcion", {
        method: "POST",
        body: {
          type: "capture",
          mode: "huevos",
          durationSec: 12,
          recordedAt: new Date().toISOString(),
        },
      }),
    );
    expect(telemetryRes.status).toBe(201);

    const telemetryOnlyKpis = await adoptionGET(mockRequest("http://localhost/api/analisis/kpis-adopcion"));
    const telemetryOnlyBody = (await parseJson(telemetryOnlyKpis)) as any;
    expect(telemetryOnlyBody.captureSamplesCount).toBe(1);
    expect(telemetryOnlyBody.firstValueAchieved).toBe(false);
    expect(telemetryOnlyBody.timeToFirstValueMinutes).toBeNull();

    await runWithFarmContext(testFarmId, async () => {
      await db.insert(birdAcquisitions).values({
        farmId: testFarmId,
        date: new Date().toISOString().slice(0, 10),
        acquisitionType: "cria_propia",
        birdType: "gallina",
        quantity: 1,
      });
      const [persistedAcquisition] = await db
        .select({ createdAt: sql<Date | string | null>`min(${birdAcquisitions.createdAt})` })
        .from(birdAcquisitions)
        .where(eq(birdAcquisitions.farmId, testFarmId));
      expect(persistedAcquisition.createdAt, "persisted acquisition timestamp").toBeTruthy();
    });

    const persistedOperationKpis = await adoptionGET(mockRequest("http://localhost/api/analisis/kpis-adopcion"));
    const persistedOperationBody = (await parseJson(persistedOperationKpis)) as any;
    expect(persistedOperationBody.firstValueAchieved, JSON.stringify(persistedOperationBody)).toBe(true);
    expect(persistedOperationBody.timeToFirstValueMinutes).toBeGreaterThanOrEqual(0);
  });

  it("no registra hábitos al construir una tarjeta y exige actor y ACK al registrar progreso", async () => {
    const storage = new Map<string, string>();
    const localStorage = {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
      clear: () => storage.clear(),
    };
    vi.stubGlobal("window", { localStorage });
    try {
      localStorage.setItem("galli-active-farm-meta", JSON.stringify({ id: testFarmId, userId: tempUserId }));
      buildEggMicroInsight({
        date: "2026-11-27",
        species: "gallina",
        totalCollected: 30,
        broken: 0,
        unitPrice: 500,
      });
      const habitKey = `gallinero_daily_habit_v2:${testFarmId}:${tempUserId}`;
      expect(storage.has(habitKey)).toBe(false);

      const { recordDailyHabitStep, getDailyHabitProgress } = await import("@/lib/micro-insights");
      recordDailyHabitStep("huevos", "2026-11-27", { farmId: testFarmId, userId: tempUserId });
      expect(storage.has(habitKey)).toBe(false);

      recordDailyHabitStep("huevos", "2026-11-27", {
        farmId: testFarmId,
        userId: tempUserId,
        confirmedOperationId: crypto.randomUUID(),
      });
      expect(storage.has(habitKey)).toBe(true);
      expect(getDailyHabitProgress("2026-11-27", undefined, { farmId: testFarmId, userId: tempUserId }).completedSteps)
        .toContain("huevos");

      localStorage.setItem("galli-active-farm-meta", JSON.stringify({ id: testFarmId, userId: secondUserId }));
      expect(getDailyHabitProgress("2026-11-27", undefined, { farmId: testFarmId, userId: secondUserId }).completedSteps)
        .toEqual([]);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("audita los 17 grupos / 69 nudges, preserva secuencia base 0->1 y prioriza según propósito y especie", () => {
    const groups = Object.entries(BEHAVIORAL_NUDGE_GROUPS);
    expect(groups).toHaveLength(17);

    const allNudges = groups.flatMap(([, group]) => group.nudges);
    expect(allNudges).toHaveLength(69);

    const validRouteIds = new Set(SCHOOL_CURRICULUM_ROUTES.map((r) => r.id));
    for (const [groupKey, group] of groups) {
      for (const nudge of group.nudges) {
        const meta = resolveNudgeContextMeta(nudge, groupKey);
        expect(meta.purposes.length).toBeGreaterThan(0);
        expect(
          getGuide(meta.appGuideSlug),
          `Guía /guia/${meta.appGuideSlug} faltante para nudge ${nudge.id}`,
        ).toBeDefined();
        expect(validRouteIds.has(meta.schoolRouteId)).toBe(true);
      }
    }

    // 1. Sin historial ni propósitos/especies: mantiene rotación exacta 0 -> 1
    const baseStorage = createMemoryStorage();
    const first = pickAdaptiveNudge("finanzas:seq", BEHAVIORAL_NUDGE_GROUPS.finanzas.nudges, baseStorage, {
      advance: true,
      nowMs: 1_000,
    });
    const second = pickAdaptiveNudge("finanzas:seq", BEHAVIORAL_NUDGE_GROUPS.finanzas.nudges, baseStorage, {
      advance: true,
      nowMs: 2_000,
    });
    expect(first.index).toBe(0);
    expect(second.index).toBe(1);
    expect(first.reasonCode).toBe("rotacion_base");

    // 2. Con propósito "ingresos": explicable por objetivo_declarado y enlazado a /guia y ruta de Escuela
    const purposeStorage = createMemoryStorage();
    const forProfit = pickAdaptiveNudge(
      "inicio:ingresos",
      BEHAVIORAL_NUDGE_GROUPS.inicio.nudges,
      purposeStorage,
      {
        advance: true,
        nowMs: 3_000,
        purposes: ["ingresos"],
        primaryPurpose: "ingresos",
      },
    );
    expect(forProfit.reasonCode).toBe("objetivo_declarado");
    expect(forProfit.appGuideHref).toMatch(/^\/guia\/.+/);
    expect(validRouteIds.has(forProfit.schoolRouteId!)).toBe(true);

    // 3. Especie incompatible ("cuy"): suprime nudges de postura ("ani-3", "ani-4") y reduce score de huevos
    const cuyEggs = pickAdaptiveNudge(
      "produccion_huevos:cuy",
      BEHAVIORAL_NUDGE_GROUPS.produccion_huevos.nudges,
      createMemoryStorage(),
      {
        advance: true,
        nowMs: 4_000,
        activeSpecies: ["cuy"],
      },
    );
    expect(cuyEggs.utilityScore).toBeLessThan(0);
    expect(cuyEggs.reasonCode).toBe("especie_etapa");

    const aniStorage = createMemoryStorage();
    for (let step = 0; step < 3; step++) {
      const pickedAnimal = pickAdaptiveNudge(
        "animales:cuy",
        BEHAVIORAL_NUDGE_GROUPS.animales.nudges,
        aniStorage,
        {
          advance: true,
          nowMs: 5_000 + step * 1000,
          activeSpecies: ["cuy"],
        },
      );
      expect(["ani-3", "ani-4"]).not.toContain(pickedAnimal.nudge.id);
      expect(pickedAnimal.reasonCode).toBe("especie_etapa");
    }
  });

  it("evita doble conteo de autoconsumo, adapta hábitos por especie/propósito y adjunta puente a Escuela en MicroInsights", () => {
    const insight = buildEggMicroInsight({
      date: "2026-11-22",
      species: "gallina",
      locationName: "Galpón Prueba",
      totalCollected: 120,
      broken: 6,
      forIncubation: 10,
      unitPrice: 600,
      activeLayingBirds: 140,
      todayFeedCostCOP: 42000,
      quantityAutoconsumo: 24,
      offline: false,
    });

    // Conserva el rotulo parcial validado por R5; no afirma utilidad neta.
    expect(insight.metrics[3]?.label).toBe("Margen parcial sobre alimento");
    expect(insight.valueKind).toBe("estimate");
    // 104 eggs; 24 for home use and 80 without verified destination.
    expect(insight.destinationBreakdown).toEqual({
      total: 104,
      hogar: 24,
      comercial: 0,
      pending: 80,
      unit: "huevos",
      hogarValuationCOP: 14400,
      comercialValueCOP: 0,
    });
    expect(
      insight.destinationBreakdown!.hogar +
        insight.destinationBreakdown!.comercial +
        insight.destinationBreakdown!.pending!,
    ).toBe(insight.destinationBreakdown!.total);

    // Hábitos esenciales sin huevo para especies no ponedoras y sin venta diaria en perfil 100% hogar
    const nonLayingSteps = resolveEssentialHabitSteps({
      species: ["cuy", "conejo"],
      purposes: ["ingresos"],
    }).map((s) => s.step);
    expect(nonLayingSteps).not.toContain("huevos");
    expect(nonLayingSteps).toContain("alimentacion");
    expect(nonLayingSteps).toContain("finanzas");

    const homeOnlySteps = resolveEssentialHabitSteps({
      species: ["gallina"],
      purposes: ["hogar"],
    }).map((s) => s.step);
    expect(homeOnlySteps).toContain("huevos");
    expect(homeOnlySteps).toContain("alimentacion");
    expect(homeOnlySteps).not.toContain("finanzas");

    const adapted = adaptMicroInsightForPurpose(insight, {
      insightFamily: "huevos",
      purposes: ["hogar", "ingresos"],
      primaryPurpose: "hogar",
      species: "gallina",
      quantityAutoconsumo: 24,
      syncStatus: "confirmed",
    });

    expect(adapted.purposeMode).toBe("mixto");
    expect(adapted.syncStatus).toBe("confirmed");
    expect(adapted.valueKind).toBe("estimate");
    expect(adapted.reasonCode).toBe("evento_operativo");
    expect(adapted.learningAction).toBeDefined();
    expect(adapted.learningAction!.isSchoolModuleMounted).toBe(true);
    expect(adapted.learningAction!.targetHref).toBe(
      `/escuela/${adapted.learningAction!.routeId}/${adapted.learningAction!.lessonId}`,
    );
    const guideSlug = adapted.learningAction!.appGuideHref.replace(/^\/guia\//, "");
    expect(getGuide(guideSlug)).toBeDefined();

    // Sin costo de alimento diario explícito, se marca como cálculo directo ("calculated")
    const calculatedInsight = buildEggMicroInsight({
      date: "2026-11-22",
      species: "gallina",
      locationName: "Galpón Prueba",
      totalCollected: 30,
      broken: 0,
      unitPrice: 600,
      quantityAutoconsumo: 10,
    });
    expect(calculatedInsight.valueKind).toBe("estimate");
    expect(calculatedInsight.destinationBreakdown).toEqual({
      total: 30,
      hogar: 10,
      comercial: 0,
      pending: 20,
      unit: "huevos",
      hogarValuationCOP: 6000,
      comercialValueCOP: 0,
    });

    // Inferencia automática de familia y recálculo de hábito/nextAction sin insightFamily explícito
    expect(inferInsightFamily({ id: "egg-1", categoryLabel: "" })).toBe("huevos");
    expect(inferInsightFamily({ id: "feed-1", categoryLabel: "" })).toBe("alimentacion");
    expect(inferInsightFamily({ id: "mort-1", categoryLabel: "" })).toBe("mortalidad");
    expect(inferInsightFamily({ id: "sale-1", categoryLabel: "" })).toBe("venta");
    expect(inferInsightFamily({ id: "exp-1", categoryLabel: "" })).toBe("gasto");
    expect(inferInsightFamily({ id: "health-1", categoryLabel: "" })).toBe("sanidad");
    expect(inferInsightFamily({ id: "repro-1", categoryLabel: "" })).toBe("reproduccion");
    expect(inferInsightFamily({ id: "inc-start-1", categoryLabel: "" })).toBe("incubacion");

    const rawFeedForCuy = buildFeedMicroInsight({
      date: "2026-11-22",
      feedName: "Forraje Cuyes",
      unit: "kg",
      quantity: 12,
      isEntry: false,
      locationName: "Cuyera A",
      remainingStockAfter: 60,
    });
    const cuyAdaptedFeed = adaptMicroInsightForPurpose(rawFeedForCuy, {
      activeSpecies: ["cuy"],
      purposes: ["ingresos"],
      farmId: testFarmId,
    });
    expect(cuyAdaptedFeed.learningAction?.routeId).toBe("nutricion_bodega");
    expect(cuyAdaptedFeed.habit?.essentialTotal).toBe(2);
    expect(cuyAdaptedFeed.nextAction?.mode).toBe("alimentacion");

    const homeAdaptedEggs = adaptMicroInsightForPurpose(insight, {
      species: "gallina",
      purposes: ["hogar"],
      farmId: testFarmId,
    });
    expect(homeAdaptedEggs.learningAction?.routeId).toBe("produccion_calidad");
    expect(homeAdaptedEggs.habit?.essentialTotal).toBe(2);
    expect(homeAdaptedEggs.nextAction?.mode).toBe("huevos");
  });

  it("mantiene el contrato de la Escuela (5 tramos · 14 módulos · plantilla de 10 bloques) montado en /escuela y separado de /guia sin códigos visibles", () => {
    expect(SCHOOL_MODULE_MOUNTED).toBe(true);
    expect(SCHOOL_BASE_ROUTE).toBe("/escuela");
    expect(SCHOOL_CURRICULUM_ROUTES).toHaveLength(14);
    expect(SCHOOL_MICROLESSONS.length).toBeGreaterThanOrEqual(19);

    const INTERNAL_CODE_RE = /\b(RM\d{2}|P[1-7]|esc-[a-z0-9-]+)\b/;
    const lessonIds = new Set(SCHOOL_MICROLESSONS.map((l) => l.canonicalKey));
    for (const route of SCHOOL_CURRICULUM_ROUTES) {
      expect(lessonIds.has(route.inauguralLessonId)).toBe(true);
      expect(route.title).not.toMatch(INTERNAL_CODE_RE);
      expect(route.objective).not.toMatch(INTERNAL_CODE_RE);
    }

    for (const lesson of SCHOOL_MICROLESSONS) {
      expect(lesson.title).not.toMatch(INTERNAL_CODE_RE);
      expect(lesson.block1FieldQuestion).not.toMatch(INTERNAL_CODE_RE);
      expect(lesson.block1FieldQuestion.trim().length).toBeGreaterThan(10);
      expect(lesson.block2LearningBenefit.trim().length).toBeGreaterThan(10);
      expect(lesson.block3PlainExplanation.trim().length).toBeGreaterThan(15);
      expect(lesson.block4SpeciesStageExample.trim().length).toBeGreaterThan(15);
      expect(lesson.block5Checklist.length).toBeGreaterThanOrEqual(2);
      expect(lesson.block6PracticeTask.trim().length).toBeGreaterThan(10);
      expect(lesson.block7PracticeModuleHref.startsWith("/")).toBe(true);
      expect(lesson.block8FollowUpInsightFamily.trim().length).toBeGreaterThan(0);
      expect(lesson.block9NetworkCategory.trim().length).toBeGreaterThan(0);
      expect(lesson.block10EditorialMeta.sources.length).toBeGreaterThanOrEqual(1);
      expect(lesson.block10EditorialMeta.version.length).toBeGreaterThan(0);
      expect(
        getGuide(lesson.block10EditorialMeta.appGuideSlug),
        `Guía de app /guia/${lesson.block10EditorialMeta.appGuideSlug} faltante para microlección ${lesson.id}`,
      ).toBeDefined();
    }

    const families: SchoolInsightFamily[] = [
      "huevos",
      "alimentacion",
      "mortalidad",
      "venta",
      "gasto",
      "sanidad",
      "reproduccion",
      "incubacion",
      "soberania",
      "compostaje",
      "registro",
    ];
    for (const family of families) {
      const bridge = resolveSchoolLearningBridge({
        insightFamily: family,
        purpose: "hogar",
        species: "gallina",
      });
      expect(bridge.isSchoolModuleMounted).toBe(true);
      expect(bridge.targetHref).toBe(`/escuela/${bridge.route.id}/${bridge.lesson.canonicalKey}`);
      expect(bridge.fallbackAppGuideHref.startsWith("/guia/")).toBe(true);
      expect(bridge.practiceHref.startsWith("/")).toBe(true);
    }
  });

  it("construye enlaces SSO HMAC-SHA256 válidos hacia formacion.iwage.co con email y entitlements", () => {
    expect(resolveFormacionStudentEmail({ id: "abcdef12-3456", username: "Granjero.Sol" })).toBe(
      "granjero.sol.abcdef12@iwagranja.iwage.co",
    );
    expect(resolveFormacionStudentEmail({ id: "abcdef12", username: "Productor@Iwage.CO" })).toBe(
      "productor@iwage.co",
    );
    expect(resolveFormacionEntitlements("producer", true)).toEqual([
      "iwagranja:member",
      "iwagranja:plan:producer",
      "iwagranja:paid",
    ]);

    const secret = "test-iwagranja-sso-secret";
    const ssoUrl = buildIwagranjaFormacionSsoUrl({
      userId: "user-12345678",
      username: "admin_granja",
      name: "Carlos Productor",
      planKey: "producer",
      isPaidActive: true,
      redirectTo: "/aula/escuela-operacion-iwagranja/esc-manejo-espacio-v1",
      publicBaseUrl: "https://formacion.iwage.co",
      secret,
      nowMs: 1_800_000_000_000,
    });

    const parsed = new URL(ssoUrl);
    expect(parsed.origin).toBe("https://formacion.iwage.co");
    expect(parsed.pathname).toBe("/auth/sso");
    expect(parsed.searchParams.get("source")).toBe("iwagranja");

    const encoded = parsed.searchParams.get("payload") || "";
    const sig = parsed.searchParams.get("sig") || "";
    const expectedSig = crypto.createHmac("sha256", secret).update(encoded).digest("base64url");
    expect(sig).toBe(expectedSig);

    const claims = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
    expect(claims.source).toBe("iwagranja");
    expect(claims.email).toBe("admin_granja.user1234@iwagranja.iwage.co");
    expect(claims.iwagranjaUserId).toBe("user-12345678");
    expect(claims.entitlements).toEqual(["iwagranja:member", "iwagranja:plan:producer", "iwagranja:paid"]);
    expect(claims.redirectTo).toBe("/aula/escuela-operacion-iwagranja/esc-manejo-espacio-v1");
    expect(claims.exp).toBe(1_800_000_060);
  });
});
