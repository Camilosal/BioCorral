import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { memoryOutbox, events, privateRecords, activeActor } = vi.hoisted(() => ({
  memoryOutbox: new Map<string, any>(),
  events: [] as any[],
  privateRecords: new Map<string, unknown>(),
  activeActor: {
    id: "farm-r6-actor",
    userId: "user-r6-actor",
    name: "Granja R6",
    slug: "granja-r6",
    code: "R6",
  },
}));

vi.mock("@/lib/offline/db", () => ({
  getPendingMutations: vi.fn(async (farmId: string) =>
    Array.from(memoryOutbox.values()).filter((item: any) => item.farmId === farmId)
  ),
  getPendingCount: vi.fn(async (farmId: string) =>
    Array.from(memoryOutbox.values()).filter((item: any) => item.farmId === farmId).length
  ),
  updateOutboxMutation: vi.fn(async (id: string, patch: Record<string, unknown>) => {
    const item = memoryOutbox.get(id);
    if (item) memoryOutbox.set(id, { ...item, ...patch });
  }),
  removeOutboxMutation: vi.fn(async (id: string) => {
    memoryOutbox.delete(id);
  }),
  deletePrivateEncryptedRecord: vi.fn(async (key: string) => {
    privateRecords.delete(key);
  }),
  addOutboxMutation: vi.fn(),
  mutationMatchesFarm: vi.fn((item: any, farmId: string) =>
    item.farmId === farmId && item.userId === activeActor.userId
  ),
}));

vi.mock("@/lib/active-farm-client", () => ({
  readCachedActiveFarmMeta: vi.fn(() => activeActor),
  readOfflineActor: vi.fn(() => ({ id: activeActor.userId, farmId: activeActor.id })),
}));

vi.mock("@/lib/offline/optimisticCache", () => ({
  applyOptimisticMutationToCache: vi.fn(),
}));

vi.mock("@/lib/offline/telemetry", () => ({
  flushAdoptionTelemetry: vi.fn(),
}));

vi.mock("@/lib/micro-insights", () => ({
  recordDailyHabitStep: vi.fn(),
}));

import { ONBOARDING_SYNC_ACKNOWLEDGED_EVENT, ONBOARDING_SYNC_REJECTED_EVENT } from "@/lib/onboarding";
import { syncManager } from "@/lib/offline/syncManager";

const mutationId = "710c90b9-32d6-4a22-99c5-cb32c6a1c9c3";

function queuedOnboardingMutation() {
  return {
    id: mutationId,
    farmId: activeActor.id,
    userId: activeActor.userId,
    endpoint: "/api/onboarding",
    method: "POST" as const,
    entity: "general" as const,
    description: "Arranque Día 1",
    payload: { nombrePredio: "Granja R6" },
    clientTimestamp: "2026-11-28T12:00:00.000Z",
    status: "pending" as const,
    retries: 0,
    createdAt: Date.now(),
  };
}

describe("ACK y cancelación del arranque offline", () => {
  beforeEach(() => {
    memoryOutbox.clear();
    events.length = 0;
    privateRecords.clear();
    privateRecords.set("onboarding-wizard-draft-v2", { step: 3 });
    vi.stubGlobal("navigator", { onLine: true });
    vi.stubGlobal("window", {
      location: { pathname: "/inicio" },
      dispatchEvent: (event: Event) => {
        events.push(event);
        return true;
      },
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("limpia la cola y el borrador solo al recibir ACK del servidor", async () => {
    memoryOutbox.set(mutationId, queuedOnboardingMutation());
    vi.stubGlobal("fetch", vi.fn(async () =>
      new Response(JSON.stringify({
        state: { config: { onboardingCompleted: true } },
        created: { locationsCreated: 1 },
      }), {
        status: 201,
        headers: {
          "Content-Type": "application/json",
          "X-Mutation-Receipt": "1",
        },
      })
    ));

    await expect(syncManager.syncPending()).resolves.toMatchObject({
      success: true,
      synced: 1,
      failed: 0,
    });

    const ack = events.find((event) => event.type === ONBOARDING_SYNC_ACKNOWLEDGED_EVENT);
    expect(ack?.detail).toMatchObject({
      mutationId,
      farmId: activeActor.id,
      userId: activeActor.userId,
      responseBody: { created: { locationsCreated: 1 } },
      draftCleared: true,
    });
    expect(memoryOutbox.has(mutationId)).toBe(false);
    expect(privateRecords.has("onboarding-wizard-draft-v2")).toBe(false);
  });

  it("devuelve un conflicto de negocio para corregir y conserva el borrador", async () => {
    memoryOutbox.set(mutationId, queuedOnboardingMutation());
    vi.stubGlobal("fetch", vi.fn(async () =>
      new Response(JSON.stringify({ code: "PURPOSE_VERSION_CONFLICT", error: "El propósito cambió." }), {
        status: 409,
        headers: { "Content-Type": "application/json" },
      })
    ));

    await expect(syncManager.syncPending()).resolves.toMatchObject({
      success: false,
      synced: 0,
      failed: 1,
    });

    const rejection = events.find((event) => event.type === ONBOARDING_SYNC_REJECTED_EVENT);
    expect(rejection?.detail).toMatchObject({
      mutationId,
      code: "PURPOSE_VERSION_CONFLICT",
      resolution: "business_conflict",
      queued: false,
    });
    expect(memoryOutbox.has(mutationId)).toBe(false);
    expect(privateRecords.has("onboarding-wizard-draft-v2")).toBe(true);
  });

  it("impide que una sincronización nueva compita con cancelar el borrador", async () => {
    memoryOutbox.set(mutationId, queuedOnboardingMutation());
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const cancelling = syncManager.cancelOnboardingMutation(mutationId);
    await expect(syncManager.syncPending()).resolves.toMatchObject({
      success: false,
      synced: 0,
      failed: 0,
    });
    await expect(cancelling).resolves.toBe(true);

    expect(memoryOutbox.has(mutationId)).toBe(false);
    expect(privateRecords.has("onboarding-wizard-draft-v2")).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
