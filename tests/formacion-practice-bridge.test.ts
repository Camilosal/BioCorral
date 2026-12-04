import crypto from "node:crypto";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import * as authMod from "@/lib/auth";
import {
  buildIwagranjaPracticeWebhookPayload,
  dispatchIwagranjaPracticeToFormacion,
  resolveFormacionStationQrUrl,
  sha256Hex,
  signFormacionCanonicalRequest,
} from "@/lib/formacion-practice-bridge";
import { POST as practicaPOST } from "@/app/api/escuela/practica/route";

describe("KH-08.3 Puente Operativo BioCorral -> Formación Hub", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    delete process.env.FORMACION_IWAGRANJA_SSO_SECRET;
    delete process.env.FORMACION_API_URL;
  });

  it("construye URL QR de estación física y firma HMAC canónica compatible con app_formacion", () => {
    const qrUrl = resolveFormacionStationQrUrl({
      recursoSlug: "iwg-ruta-manejo-bienestar",
      estacion: "galpon-1",
      publicBaseUrl: "https://formacion.iwage.co",
    });
    expect(qrUrl).toBe(
      "https://formacion.iwage.co/r/iwg-ruta-manejo-bienestar?ctx=qr&estacion=galpon-1",
    );

    const payload = buildIwagranjaPracticeWebhookPayload({
      eventId: "iwg_evt_test_01",
      externalPracticeRef: "lote:lote-123",
      user: { id: "user-abc12345", username: "granja_norte", name: "Carlos Ruiz" },
      lessonId: "esc-manejo-espacio-v1",
      evidenciaTexto: "Densidad verificada en 5 aves/m2 con cama seca.",
    });

    expect(payload.origen).toBe("iwagranja_app");
    expect(payload.recursoSlug).toBe("iwg-ruta-manejo-bienestar");
    expect((payload.cliente as Record<string, unknown>).email).toBe(
      "granja_norte.userabc1@iwagranja.iwage.co",
    );

    const rawBody = JSON.stringify(payload);
    const signed = signFormacionCanonicalRequest({
      secret: "shared-secret-test",
      method: "POST",
      pathAndQuery: "/api/integrations/ecosistema/practice-event",
      rawBody,
      timestamp: 1733090000,
    });
    const expectedDigest = sha256Hex(rawBody);
    const expectedSig = crypto
      .createHmac("sha256", "shared-secret-test")
      .update(`1733090000.POST./api/integrations/ecosistema/practice-event.${expectedDigest}`)
      .digest("hex");

    expect(signed.signature).toBe(expectedSig);
  });

  it("omite envío HTTP de forma segura si falta secreto y despacha con HMAC cuando está configurado", async () => {
    const skipped = await dispatchIwagranjaPracticeToFormacion({
      eventId: "iwg_evt_skip",
      externalPracticeRef: "reg-1",
      user: { id: "u1", username: "usr1" },
      lessonId: "esc-manejo-espacio-v1",
      evidenciaTexto: "Prueba sin secreto configurado",
    });
    expect(skipped.skipped).toBe(true);
    expect(skipped.dispatched).toBe(false);

    const calls: Array<{ url: string; init: RequestInit }> = [];
    const mockFetch: typeof fetch = async (input, init) => {
      calls.push({ url: String(input), init: init || {} });
      return new Response(JSON.stringify({ ok: true, linkedHitoDocId: "hit_1" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    };

    const okRes = await dispatchIwagranjaPracticeToFormacion({
      eventId: "iwg_evt_live_01",
      externalPracticeRef: "lote:A2",
      user: { id: "u1", username: "laura" },
      lessonId: "esc-nutricion-comederos-v1",
      evidenciaTexto: "Altura de comederos calibrada al dorso del lote.",
      apiBaseUrl: "http://formacion_app:80",
      secret: "hmac-secret-123",
      fetchImpl: mockFetch,
    });

    expect(okRes.dispatched).toBe(true);
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe("http://formacion_app:80/api/integrations/ecosistema/practice-event");
    const headers = calls[0].init.headers as Record<string, string>;
    expect(headers["x-formacion-signature"]).toMatch(/^[0-9a-f]{64}$/);
  });

  it("POST /api/escuela/practica exige sesión (401) y despacha evento válido cuando hay usuario", async () => {
    vi.spyOn(authMod, "getSessionUser").mockResolvedValueOnce(null);
    const anonReq = new NextRequest("http://localhost:3000/api/escuela/practica", {
      method: "POST",
      body: JSON.stringify({
        externalPracticeRef: "lot-1",
        evidenciaTexto: "Prueba anónima",
      }),
    });
    const anonRes = await practicaPOST(anonReq);
    expect(anonRes.status).toBe(401);

    vi.spyOn(authMod, "getSessionUser").mockResolvedValueOnce({
      id: "usr-99",
      username: "campo_sur",
      name: "Marta",
      role: "admin",
      farmId: "farm-99",
    });
    const req = new NextRequest("http://localhost:3000/api/escuela/practica", {
      method: "POST",
      body: JSON.stringify({
        externalPracticeRef: "cierre-dia-01",
        lessonId: "esc-manejo-espacio-v1",
        evidenciaTexto: "Ventilación y cama revisadas en jornada de la mañana.",
      }),
    });
    const res = await practicaPOST(req);
    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body.ok).toBe(true);
    expect(body.skipped).toBe(true);
  });

  it("resuelve payload y URL QR con módulo/lección cuando se provee catálogo dinámico", () => {
    const qrUrl = resolveFormacionStationQrUrl({
      recursoSlug: "escuela-operacion-iwagranja",
      estacion: "granja_diagnostico_mejora",
      modulo: "diagnostico_mejora",
      leccion: "que-me-gustaria-que-funcionara-mejor",
      publicBaseUrl: "https://formacion.iwage.co",
    });
    expect(qrUrl).toBe(
      "https://formacion.iwage.co/r/escuela-operacion-iwagranja?ctx=qr&estacion=granja_diagnostico_mejora&modulo=diagnostico_mejora&leccion=que-me-gustaria-que-funcionara-mejor",
    );

    const dynamicPayload = buildIwagranjaPracticeWebhookPayload({
      eventId: "iwg_evt_dyn_01",
      externalPracticeRef: "campo:RM99.L01",
      user: { id: "u-dyn", username: "ana" },
      lessonId: "RM99.L01",
      evidenciaTexto: "Registro de prueba con microlección servida desde BD.",
      catalogRoutes: [
        {
          id: "diagnostico_mejora",
          moduleKey: "RM01",
          stageKey: "tramo_inicio",
          order: 1,
          couplingMode: "hybrid",
          title: "Diagnóstico",
          objective: "Objetivo",
          connectedModules: ["/inicio"],
          purposes: ["hogar"],
          defaultLevel: "L2_intro_gratis",
          inauguralLessonId: "RM99.L01",
          legacyRouteSlug: "iwg-ruta-diagnostico-plan",
          formacionProgramSlug: "escuela-operacion-iwagranja",
        },
      ],
      catalogLessons: [
        {
          id: "RM99.L01",
          canonicalKey: "RM99.L01",
          legacyKey: null,
          moduleKey: "RM01",
          routeId: "diagnostico_mejora",
          stageKey: "tramo_inicio",
          order: 99,
          title: "Microlección dinámica",
          level: "L2_intro_gratis",
          durationMinutes: 4,
          purposes: ["hogar"],
          species: ["gallina"],
          block1FieldQuestion: "¿Qué revisar?",
          block2LearningBenefit: "Mejora control",
          block3PlainExplanation: "Explicación",
          block4SpeciesStageExample: "Ejemplo",
          block5Checklist: ["Paso 1"],
          block6PracticeTask: "Practicar",
          block7PracticeModuleHref: "/inicio",
          block8FollowUpInsightFamily: "registro",
          block9NetworkCategory: "tecnicos",
          block10EditorialMeta: {
            version: "1.0.0",
            sources: ["Test"],
            reviewedBy: "Equipo BioCorral",
            lastReviewedAt: "2026-12-03",
            appGuideSlug: "primeros-pasos",
          },
          formacionLessonSlug: "leccion-dinamica-slug",
          formacionProgramSlug: "escuela-operacion-iwagranja",
        },
      ],
    });
    expect(dynamicPayload.recursoSlug).toBe("iwg-ruta-diagnostico-plan");
    expect(dynamicPayload.programaSlug).toBe("escuela-operacion-iwagranja");
  });
});
