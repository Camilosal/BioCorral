import crypto from "node:crypto";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/db";
import { farms, users } from "@/db/schema";
import { runWithFarmContext } from "@/db/tenant-context";
import * as authMod from "@/lib/auth";
import { isPilotFarmEnabled } from "@/lib/onboarding";
import { getApiPermission, hasApiPermission } from "@/lib/api-rbac";
import { getProgressiveOnboardingState } from "@/lib/onboarding-server";
import { POST as proyectoPOST } from "@/app/api/onboarding/proyecto/route";
import FarmProjectCommitments from "@/components/FarmProjectCommitments";
import { mockRequest, parseJson, purgeTestFarm } from "./helpers";

describe("Compromisos de proyecto BioCorral <-> Formación para granjas reales y nuevas", () => {
  const newRealFarmId = crypto.randomUUID();
  const pilotOnlyFarmId = crypto.randomUUID();
  const realUserId = crypto.randomUUID();
  const suffix = newRealFarmId.slice(0, 8);

  beforeAll(async () => {
    await db.insert(farms).values({
      id: newRealFarmId,
      slug: `test-project-real-${suffix}`,
      name: `Granja Real Nueva ${suffix}`,
    });

    await db.insert(users).values({
      id: realUserId,
      username: `real_farmer_${suffix}`,
      passwordHash: "hash-not-used",
      name: "Productor Real",
      role: "propietario",
      farmId: newRealFarmId,
    });
  });

  beforeEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    vi.spyOn(authMod, "getSessionUser").mockResolvedValue({
      id: realUserId,
      username: `real_farmer_${suffix}`,
      name: "Productor Real",
      role: "propietario",
      farmId: newRealFarmId,
    });
  });

  afterAll(async () => {
    vi.unstubAllEnvs();
    await purgeTestFarm(newRealFarmId);
  });

  it("isPilotFarmEnabled soporta listas vacías, UUIDs explícitos y comodín '*'", () => {
    expect(isPilotFarmEnabled(undefined, newRealFarmId)).toBe(false);
    expect(isPilotFarmEnabled("", newRealFarmId)).toBe(false);
    expect(isPilotFarmEnabled(" , ", newRealFarmId)).toBe(false);
    expect(isPilotFarmEnabled("*", "")).toBe(false);
    expect(isPilotFarmEnabled(pilotOnlyFarmId, newRealFarmId)).toBe(false);
    expect(isPilotFarmEnabled(` ${pilotOnlyFarmId} , ${newRealFarmId} `, newRealFarmId)).toBe(true);
    expect(isPilotFarmEnabled("*", newRealFarmId)).toBe(true);
    expect(isPilotFarmEnabled(`${pilotOnlyFarmId},*`, newRealFarmId)).toBe(true);
  });

  it("habilita projectJourneyEnabled y journeyEnabled para nuevas granjas reales cuando se usa '*'", async () => {
    vi.stubEnv("FORMACION_API_URL", "http://formacion_app:80");
    vi.stubEnv("IWAGRANJA_PROJECT_HMAC_SECRET", "test-hmac-secret-0123456789abcdef");
    vi.stubEnv("IWAGRANJA_PROJECT_PILOT_FARMS", pilotOnlyFarmId);
    vi.stubEnv("IWAGRANJA_ONBOARDING_PILOT_FARMS", pilotOnlyFarmId);

    const restricted = await runWithFarmContext(newRealFarmId, () =>
      getProgressiveOnboardingState({ evaluateTriggers: false, userId: realUserId }),
    );
    expect(restricted.projectJourneyEnabled).toBe(false);
    expect(restricted.journeyEnabled).toBe(false);

    vi.stubEnv("IWAGRANJA_PROJECT_PILOT_FARMS", "*");
    vi.stubEnv("IWAGRANJA_ONBOARDING_PILOT_FARMS", "*");

    const opened = await runWithFarmContext(newRealFarmId, () =>
      getProgressiveOnboardingState({ evaluateTriggers: false, userId: realUserId }),
    );
    expect(opened.projectJourneyEnabled).toBe(true);
    expect(opened.journeyEnabled).toBe(true);
  });

  it("POST /api/onboarding/proyecto bloquea granjas fuera de lista fija (503) y firma solicitudes con '*' para granjas nuevas", async () => {
    const sharedSecret = "hmac-shared-secret-test-value";
    vi.stubEnv("FORMACION_API_URL", "http://formacion_app:80");
    vi.stubEnv("IWAGRANJA_PROJECT_HMAC_SECRET", sharedSecret);
    vi.stubEnv("IWAGRANJA_PROJECT_PILOT_FARMS", pilotOnlyFarmId);

    const blockedRes = await proyectoPOST(
      mockRequest("http://localhost/api/onboarding/proyecto", {
        method: "POST",
        body: { action: "status" },
      }),
    );
    expect(blockedRes.status).toBe(503);
    expect(await parseJson(blockedRes)).toEqual({ code: "PROJECT_CONSENT_SOURCE_UNAVAILABLE" });

    vi.stubEnv("IWAGRANJA_PROJECT_PILOT_FARMS", "*");

    const fetchedCalls: Array<{ url: string; headers: Headers; body: string }> = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      fetchedCalls.push({
        url: String(input),
        headers: new Headers(init?.headers),
        body: typeof init?.body === "string" ? init.body : "",
      });
      return new Response(JSON.stringify({ commitments: [] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });

    const allowedRes = await runWithFarmContext(newRealFarmId, () =>
      proyectoPOST(
        mockRequest("http://localhost/api/onboarding/proyecto", {
          method: "POST",
          body: { action: "status" },
        }),
      ),
    );

    expect(allowedRes.status).toBe(200);
    const payload = await parseJson(allowedRes);
    expect(payload).toEqual({ commitments: [] });

    expect(fetchedCalls).toHaveLength(1);
    const call = fetchedCalls[0];
    expect(call.url).toBe("http://formacion_app/api/integrations/ecosistema/iwagranja-commitment");
    const parsedSent = JSON.parse(call.body);
    expect(parsedSent).toEqual({
      action: "status",
      userId: realUserId,
      farmId: newRealFarmId,
    });

    const ts = call.headers.get("x-formacion-timestamp") ?? "";
    const sig = call.headers.get("x-formacion-signature") ?? "";
    const digest = crypto.createHash("sha256").update(call.body, "utf8").digest("hex");
    const expectedSig = crypto
      .createHmac("sha256", sharedSecret)
      .update(`${ts}.POST./api/integrations/ecosistema/iwagranja-commitment.${digest}`)
      .digest("hex");
    expect(sig).toBe(expectedSig);
  });

  it("FarmProjectCommitments no renderiza tarjeta vacía en /inicio mientras no existan compromisos vinculados", () => {
    const markup = renderToStaticMarkup(createElement(FarmProjectCommitments));
    expect(markup).toBe("");
  });

  it("api-rbac autoriza POST /api/onboarding/proyecto para usuarios autenticados de la granja", () => {
    const perm = getApiPermission("/api/onboarding/proyecto", "POST");
    expect(perm).toBe("authenticated");
    expect(hasApiPermission("propietario", perm)).toBe(true);
    expect(hasApiPermission("operario", perm)).toBe(true);
    expect(hasApiPermission(null, perm)).toBe(false);
  });
});
