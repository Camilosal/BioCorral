import { describe, expect, it, vi } from "vitest";
import { readOfflineActor, resetOfflineActor } from "@/lib/active-farm-client";
import { matchesOfflineOrigin } from "@/lib/offline/origin";
import { buildIndividualSyncRequestInit } from "@/lib/offline/syncManager";

describe("origen de capturas offline", () => {
  const actor = { id: "ana", farmId: "alfa", lifecycleEpoch: "epoch-alfa" };

  it("requiere cuenta y granja coincidentes", () => {
    expect(matchesOfflineOrigin({ userId: "ana", farmId: "alfa" }, actor)).toBe(true);
    expect(matchesOfflineOrigin({ userId: "ana", farmId: "beta" }, actor)).toBe(false);
    expect(matchesOfflineOrigin({ userId: "bea", farmId: "alfa" }, actor)).toBe(false);
    expect(matchesOfflineOrigin({ farmId: "alfa" }, actor)).toBe(false);
    expect(matchesOfflineOrigin({ userId: "ana", farmId: "alfa" }, null)).toBe(false);
  });

  it("una pestaña fijada no adopta el cambio de sesión de otra pestaña", () => {
    let stored = { id: "alfa", userId: "ana", lifecycleState: "active", lifecycleEpoch: "epoch-alfa" };
    vi.stubGlobal("window", {
      location: { pathname: "/inicio" },
      localStorage: { getItem: () => JSON.stringify(stored) },
    });
    try {
      resetOfflineActor();
      expect(readOfflineActor()).toEqual(actor);
      stored = { ...stored, userId: "bea" };
      expect(readOfflineActor()).toBeNull();
      stored = { ...stored, id: "beta", userId: "ana" };
      expect(readOfflineActor()).toBeNull();
      stored = { id: "alfa", userId: "ana", lifecycleState: "active", lifecycleEpoch: "epoch-alfa" };
      expect(readOfflineActor()).toEqual(actor);
    } finally {
      resetOfflineActor();
      vi.unstubAllGlobals();
    }
  });

  it("envía el origen persistido al sincronizar individualmente", () => {
    const request = buildIndividualSyncRequestInit({
      id: "capture-id",
      userId: "ana",
      farmId: "alfa",
      lifecycleEpoch: "epoch-alfa",
      entity: "general",
      endpoint: "/api/produccion/huevos",
      method: "POST",
      description: "Captura sintética",
      payload: {},
      clientTimestamp: "2026-11-23T10:00:00.000Z",
      status: "pending",
      retries: 0,
      createdAt: 0,
    });
    const headers = new Headers(request.headers);
    expect(headers.get("X-Offline-Origin-User")).toBe("ana");
    expect(headers.get("X-Offline-Origin-Farm")).toBe("alfa");
    expect(headers.get("X-Farm-Lifecycle-Epoch")).toBe("epoch-alfa");
    expect(headers.get("X-Client-Mutation-Id")).toBe("capture-id");
  });
});
