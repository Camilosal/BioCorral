import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { savePrivateEncryptedRecord, loadPrivateEncryptedRecord, deletePrivateEncryptedRecord } = vi.hoisted(() => ({
  savePrivateEncryptedRecord: vi.fn(),
  loadPrivateEncryptedRecord: vi.fn(),
  deletePrivateEncryptedRecord: vi.fn(),
}));

vi.mock("@/lib/offline/db", () => ({
  savePrivateEncryptedRecord,
  loadPrivateEncryptedRecord,
  deletePrivateEncryptedRecord,
}));

import { probeOfflineReadiness } from "@/lib/offline/readiness";

describe("preparación offline", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    savePrivateEncryptedRecord.mockReset();
    loadPrivateEncryptedRecord.mockReset();
    deletePrivateEncryptedRecord.mockReset();
    savePrivateEncryptedRecord.mockReturnValue(new Promise(() => undefined));
    vi.stubGlobal("window", {});
    vi.stubGlobal("navigator", {
      serviceWorker: {
        ready: Promise.resolve({ active: { state: "activated" } }),
        controller: {},
      },
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("mantiene el arranque cerrado si IndexedDB queda bloqueado", async () => {
    const pending = probeOfflineReadiness();
    await vi.advanceTimersByTimeAsync(5000);

    await expect(pending).resolves.toEqual({
      ready: false,
      reason: "El almacenamiento local no respondió durante la comprobación.",
    });
  });
});
