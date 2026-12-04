import { afterAll, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { NextRequest } from "next/server";
import * as authMod from "@/lib/auth";
import * as superadminMod from "@/lib/superadmin-tenants";
import { controlDb } from "@/db/control";
import { schoolMicrolessons, schoolModules } from "@/db/schema";
import {
  getSchoolCatalog,
  invalidateSchoolCatalogCache,
  syncSchoolCatalogFromPayload,
} from "@/lib/school-catalog-repository";
import { SCHOOL_CURRICULUM_ROUTES, SCHOOL_MICROLESSONS } from "@/lib/school-curriculum";
import { GET as catalogoGET } from "@/app/api/escuela/catalogo/route";
import { POST as syncPOST } from "@/app/api/superadmin/escuela/sync/route";
import { GET as ssoGET } from "@/app/api/escuela/sso/route";

describe("Colección de Microlecciones BioCorral <-> Formación", () => {
  afterAll(async () => {
    await controlDb.delete(schoolMicrolessons).where(eq(schoolMicrolessons.canonicalKey, "RM08.L99"));
    invalidateSchoolCatalogCache();
  });

  it(`siembra los ${SCHOOL_CURRICULUM_ROUTES.length} módulos y las ${SCHOOL_MICROLESSONS.length} microlecciones en BD y permite consultar el catálogo sin códigos visibles`, async () => {
    await syncSchoolCatalogFromPayload({
      modules: SCHOOL_CURRICULUM_ROUTES.map((r) => ({
        moduleKey: r.moduleKey,
        stageKey: r.stageKey,
        order: r.order,
        legacyRouteSlug: r.legacyRouteSlug,
        title: r.title,
        objective: r.objective,
        couplingMode: r.couplingMode,
        connectedRoutes: [...r.connectedModules],
        purposeKeys: [...r.purposes],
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
        purposeKeys: [...l.purposes],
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
        formacionProgramSlug: l.formacionProgramSlug,
        editorialVersion: l.block10EditorialMeta.version,
        editorialMeta: l.block10EditorialMeta as unknown as Record<string, unknown>,
        status: "published",
      })),
    });
    invalidateSchoolCatalogCache();
    const snapshot = await getSchoolCatalog({ bypassCache: true });

    expect(snapshot.source).toBe("database");
    expect(snapshot.stages).toHaveLength(5);
    expect(snapshot.routes).toHaveLength(14);
    expect(snapshot.lessons.length).toBeGreaterThanOrEqual(36);
    for (const key of ["RM02.L01", "RM05.L04", "RM06.L04", "RM07.L02", "RM09.L02", "RM10.L03", "RM11.L03"]) {
      expect(snapshot.lessons.some((l) => l.canonicalKey === key)).toBe(true);
    }

    const req = new NextRequest("http://localhost:3000/api/escuela/catalogo");
    const res = await catalogoGET(req);
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      ok: boolean;
      modules: Array<{ id: string; title: string; objective: string }>;
      microlessons: Array<{ canonicalKey: string; title: string }>;
    };
    expect(body.ok).toBe(true);
    expect(body.modules).toHaveLength(14);

    const INTERNAL_CODE_RE = /\b(RM\d{2}|P[1-7]|esc-[a-z0-9-]+)\b/;
    for (const m of body.modules) {
      expect(m.title).not.toMatch(INTERNAL_CODE_RE);
      expect(m.objective).not.toMatch(INTERNAL_CODE_RE);
    }
    for (const lec of body.microlessons) {
      expect(lec.title).not.toMatch(INTERNAL_CODE_RE);
    }
  });

  it("restringe POST /api/superadmin/escuela/sync a superadmin y sincroniza nuevas microlecciones por payload", async () => {
    vi.spyOn(superadminMod, "canManagePlatformTenants").mockReturnValueOnce(false);
    const deniedRes = await syncPOST(
      new NextRequest("http://localhost:3000/api/superadmin/escuela/sync", {
        method: "POST",
        body: JSON.stringify({ mode: "seed_local" }),
      }),
    );
    expect(deniedRes.status).toBe(403);

    vi.spyOn(superadminMod, "canManagePlatformTenants").mockReturnValueOnce(true);
    const okRes = await syncPOST(
      new NextRequest("http://localhost:3000/api/superadmin/escuela/sync", {
        method: "POST",
        body: JSON.stringify({
          modules: [],
          microlessons: [
            {
              canonicalKey: "RM08.L99",
              moduleKey: "RM08",
              order: 99,
              title: "Verificar reserva familiar de fin de semana",
              durationMinutes: 4,
              accessLevel: "L2_intro_gratis",
              purposeKeys: ["hogar"],
              species: ["gallina"],
              fieldQuestion: "¿Cuadra la reserva familiar de huevos antes de despachar pedidos?",
              learningBenefit: "Evita comprometer producto reservado para casa.",
              plainExplanation: "Apartar primero las unidades familiares simplifica el cierre diario.",
              checklist: ["Confirmar unidades reservadas en hogar"],
              practiceTask: "Anota la reserva semanal en autoconsumo.",
              practiceModuleHref: "/soberania",
              insightFamily: "soberania",
              formacionLessonSlug: "revisar-la-decision-con-la-familia",
            },
          ],
        }),
      }),
    );
    expect(okRes.status).toBe(200);
    const payload = (await okRes.json()) as { ok: boolean; microlessonsUpserted: number };
    expect(payload.ok).toBe(true);
    expect(payload.microlessonsUpserted).toBe(1);

    // También valida upsert directo y salto SSO por lessonKey y por legacyKey
    const catalog = await getSchoolCatalog({ bypassCache: true });
    expect(catalog.lessons.some((l) => l.canonicalKey === "RM08.L99")).toBe(true);

    const ssoRes = await ssoGET(
      new NextRequest("http://localhost:3000/api/escuela/sso?lessonKey=esc-manejo-espacio-v1"),
    );
    expect(ssoRes.status).toBe(302);
    const location = ssoRes.headers.get("location") || "";
    expect(location).toContain("escuela-operacion-iwagranja");
    expect(location).toContain("leer-el-espacio-como-lo-usan-los-animales");
  });
});
