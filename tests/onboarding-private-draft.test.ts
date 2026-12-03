import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const actorState = vi.hoisted(() => ({
  current: {
    id: "farm-r6-private",
    userId: "user-r6-private",
  },
}));

vi.mock("@/lib/active-farm-client", () => ({
  readOfflineActor: vi.fn(() => ({
    id: actorState.current.userId,
    farmId: actorState.current.id,
  })),
  readCachedActiveFarmMeta: vi.fn(() => ({
    id: actorState.current.id,
    userId: actorState.current.userId,
    name: "Synthetic farm",
    slug: "synthetic-farm",
    code: "SYN",
  })),
}));

import {
  deletePrivateEncryptedRecord,
  loadPrivateEncryptedRecord,
  savePrivateEncryptedRecord,
} from "@/lib/offline/db";

function createMemoryIndexedDB() {
  const stores = new Map<string, Map<string, any>>();

  const database: any = {
    objectStoreNames: {
      contains: (name: string) => stores.has(name),
    },
    createObjectStore: (name: string) => {
      stores.set(name, new Map());
      return { createIndex: vi.fn() };
    },
    transaction: (name: string) => {
      const storeData = stores.get(name);
      if (!storeData) throw new Error("Missing store " + name);
      const transaction: any = {
        error: null,
        objectStore: () => ({
          get: (key: string) => {
            const request: any = {};
            setTimeout(() => {
              request.result = storeData.get(key);
              request.onsuccess?.();
              setTimeout(() => transaction.oncomplete?.(), 0);
            }, 0);
            return request;
          },
          add: (value: unknown, key: string) => {
            storeData.set(key, value);
          },
          put: (value: any) => {
            storeData.set(value.key, value);
            setTimeout(() => transaction.oncomplete?.(), 0);
          },
          delete: (key: string) => {
            storeData.delete(key);
            setTimeout(() => transaction.oncomplete?.(), 0);
          },
        }),
      };
      return transaction;
    },
  };

  const indexedDB: any = {
    open: () => {
      const request: any = { result: database };
      setTimeout(() => {
        request.onupgradeneeded?.({ target: { result: database } });
        request.onsuccess?.();
      }, 0);
      return request;
    },
  };

  return { indexedDB, stores };
}

describe("borrador privado de onboarding", () => {
  beforeEach(() => {
    actorState.current = { id: "farm-r6-private", userId: "user-r6-private" };
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("persiste todos los campos del wizard cifrados y recuperables solo por el actor dueño", async () => {
    const memory = createMemoryIndexedDB();
    vi.stubGlobal("window", { indexedDB: memory.indexedDB });

    const draft = {
      step: 2,
      nombrePredio: "Predio confidencial",
      ciudad: "Municipio sintético",
      altitudMsnm: "1450",
      administrador: "Responsable sintético",
      fechaInicio: "2026-11-28",
      purposes: ["hogar"],
      primaryPurpose: "hogar",
      escala: "PEQUENO",
      selectedSpecies: ["gallina"],
      solicitaReporteFormal: false,
      unidades: [{ nombreInstalacion: "Galpón A", cantidadVivaHoy: 25 }],
      nombreAlimento: "Concentrado",
      bultos40kg: "2",
      kgAdicional: "0",
      costoPorBulto40kg: "78000",
    };

    await savePrivateEncryptedRecord("onboarding-wizard-draft-v2", draft);

    const recordKey = "actor:user-r6-private:farm-r6-private:private:onboarding-wizard-draft-v2";
    const stored = memory.stores.get("cached_records")?.get(recordKey);
    expect(stored?.data).toMatchObject({ __enc: 1, v: "aes-gcm-256" });
    expect(JSON.stringify(stored?.data)).not.toContain("Predio confidencial");
    await expect(loadPrivateEncryptedRecord("onboarding-wizard-draft-v2")).resolves.toEqual(draft);

    actorState.current = { id: "farm-r6-private", userId: "other-r6-private" };
    await expect(
      savePrivateEncryptedRecord("onboarding-wizard-draft-v2", draft, {
        farmId: "farm-r6-private",
        userId: "user-r6-private",
      }),
    ).rejects.toThrow("La cuenta o granja activa no coincide con el borrador.");
    const otherActorKey = "actor:other-r6-private:farm-r6-private:private:onboarding-wizard-draft-v2";
    expect(memory.stores.get("cached_records")?.has(otherActorKey)).toBe(false);
    await expect(loadPrivateEncryptedRecord("onboarding-wizard-draft-v2")).resolves.toBeNull();

    actorState.current = { id: "farm-r6-private", userId: "user-r6-private" };
    await deletePrivateEncryptedRecord("onboarding-wizard-draft-v2");
    expect(memory.stores.get("cached_records")?.has(recordKey)).toBe(false);
  });
});
