import { getRecoveryIdentity, isRecoveryPage, revokeRecovery, verifyRecoverySession } from "./recovery-scope";
/**
 * Gestor de Sincronización Offline-First
 * Maneja eventos de conectividad, reintentos automáticos,
 * vaciado de la cola (Outbox) y notificación a la interfaz de usuario.
 */

import {
  OutboxMutation,
  getPendingMutations,
  updateOutboxMutation,
  removeOutboxMutation,
  getPendingCount,
  addOutboxMutation,
  deletePrivateEncryptedRecord,
  mutationMatchesFarm,
  setCachedRecords,
} from "./db";
import { v4 as uuidv4 } from "uuid";
import { applyOptimisticMutationToCache } from "./optimisticCache";
import { flushAdoptionTelemetry } from "./telemetry";
import { readCachedActiveFarmMeta, readOfflineActor } from "../active-farm-client";
import { recordDailyHabitStep, type DailyHabitStep } from "../micro-insights";
import {
  ONBOARDING_DRAFT_RECORD_KEY,
  ONBOARDING_SYNC_ACKNOWLEDGED_EVENT,
  ONBOARDING_SYNC_REJECTED_EVENT,
} from "../onboarding";

import { OFFLINE_ORIGIN_FARM_HEADER, OFFLINE_ORIGIN_USER_HEADER, TAB_FARM_HEADER, TAB_USER_HEADER } from "./origin";

const ONBOARDING_SYNC_CHANNEL = "iwagranja-onboarding-sync";

const BATCHABLE_ENTITIES = new Set<OutboxMutation["entity"]>([
  "huevos",
  "mortalidad",
  "alimentacion",
  "pesaje",
  "sanidad",
  "reproduccion",
  "bioseguridad",
  "cierre_diario",
]);

export const SYNC_COMPLETED_EVENT = "gallinero-sync-completed";

const HABIT_STEP_BY_ENTITY: Partial<Record<OutboxMutation["entity"], DailyHabitStep>> = {
  huevos: "huevos",
  alimentacion: "alimentacion",
  mortalidad: "mortalidad",
  sanidad: "sanidad",
  reproduccion: "reproduccion",
};

function recordAcknowledgedHabit(mutation: OutboxMutation) {
  const step = HABIT_STEP_BY_ENTITY[mutation.entity];
  if (!step || !mutation.userId || !mutation.farmId) return;
  recordDailyHabitStep(step, undefined, {
    farmId: mutation.farmId,
    userId: mutation.userId,
    confirmedOperationId: mutation.id,
  });
}

function persistedRecordId(data: unknown): string | null {
  if (!data || typeof data !== "object") return null;
  const record = data as Record<string, any>;
  const candidates = [
    record.id,
    record.record?.id,
    record.production?.id,
    record.movement?.id,
    record.result?.id,
    record.data?.id,
    record.created?.id,
  ];
  return candidates.find((value): value is string =>
    typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
  ) ?? null;
}

function recordOnlineHabit(
  entity: OutboxMutation["entity"],
  data: unknown,
  actor: { id: string; farmId: string },
) {
  const step = HABIT_STEP_BY_ENTITY[entity];
  const operationId = persistedRecordId(data);
  if (!step || !operationId) return;
  recordDailyHabitStep(step, undefined, {
    farmId: actor.farmId,
    userId: actor.id,
    confirmedOperationId: operationId,
  });
}

export function partitionPendingMutations(pending: OutboxMutation[]): {
  batchable: OutboxMutation[];
  individual: OutboxMutation[];
} {
  const batchable: OutboxMutation[] = [];
  const individual: OutboxMutation[] = [];
  for (const m of pending) {
    if (m.method === "POST" && BATCHABLE_ENTITIES.has(m.entity)) {
      batchable.push(m);
    } else {
      individual.push(m);
    }
  }
  return { batchable, individual };
}

export function buildIndividualSyncRequestInit(mutation: OutboxMutation): RequestInit {
  const payload = mutation.payload && typeof mutation.payload === "object" ? mutation.payload : {};
  const hasPayloadKeys = Object.keys(payload).length > 0;
  const omitBody = mutation.method === "DELETE" && !hasPayloadKeys;
  const headers: Record<string, string> = {
    "X-Client-Mutation-Id": mutation.id,
    "X-Client-Timestamp": mutation.clientTimestamp,
    [OFFLINE_ORIGIN_FARM_HEADER]: mutation.farmId ?? "",
    [OFFLINE_ORIGIN_USER_HEADER]: mutation.userId ?? "",
    "X-Farm-Lifecycle-Epoch": mutation.lifecycleEpoch ?? "",
  };

  if (!omitBody) {
    headers["Content-Type"] = "application/json";
  }

  const serializedPayload =
    mutation.entity === "general"
      ? payload
      : {
          ...payload,
          id: mutation.id, // Idempotencia: enviar el UUID generado en el móvil
          clientTimestamp: mutation.clientTimestamp,
        };

  return {
    method: mutation.method,
    credentials: "include",
    headers,
    ...(omitBody ? {} : { body: JSON.stringify(serializedPayload) }),
  };
}

export type SyncState = "idle" | "syncing" | "error" | "success";

export type SyncResolutionKind =
  | "confirmed"
  | "duplicate_confirmed"
  | "business_conflict"
  | "permission_denied"
  | "retryable_error";

export function classifySyncHttpResponse(
  status: number,
  headers?: Pick<Headers, "get"> | null,
  body?: Record<string, any> | null,
): SyncResolutionKind {
  const isIdempotentHeader = headers?.get("X-Idempotent-Replay") === "1";
  const isDuplicateFlag = body?.deduplicated === true || body?.code === "DUPLICATE_MUTATION";
  if (isIdempotentHeader || isDuplicateFlag) {
    return "duplicate_confirmed";
  }
  if (status >= 200 && status < 300) {
    return "confirmed";
  }
  if (status === 401 || status === 403) {
    return "permission_denied";
  }
  if (status === 409) {
    // INT-01: Nunca tratar HTTP 409 como éxito si no existe confirmación explícita de idempotencia.
    return "business_conflict";
  }
  if (status >= 500 || status === 408 || status === 429) {
    return "retryable_error";
  }
  return "business_conflict";
}

export interface SyncStatusEventDetail {
  isOnline: boolean;
  isSyncing: boolean;
  pendingCount: number;
  lastSyncTime: number | null;
  syncError: string | null;
}

class SyncManager {
  private isSyncing = false;
  private isCancellingMutation = false;
  private lastSyncTime: number | null = null;
  private syncError: string | null = null;
  private listeners: Set<(detail: SyncStatusEventDetail) => void> = new Set();
  private autoSyncInterval: any = null;
  private onboardingChannel: BroadcastChannel | null = null;

  constructor() {
    if (typeof window !== "undefined") {
      this.initEventListeners();
      if ("BroadcastChannel" in window) {
        this.onboardingChannel = new BroadcastChannel(ONBOARDING_SYNC_CHANNEL);
        this.onboardingChannel.onmessage = ({ data }) => {
          if (data?.type !== ONBOARDING_SYNC_ACKNOWLEDGED_EVENT && data?.type !== ONBOARDING_SYNC_REJECTED_EVENT) return;
          const actor = readOfflineActor();
          if (!actor || actor.id !== data.detail?.userId || actor.farmId !== data.detail?.farmId ||
              actor.lifecycleEpoch !== data.detail?.lifecycleEpoch) return;
          window.dispatchEvent(new CustomEvent(data.type, { detail: { ...data.detail, fromOtherTab: true } }));
          void this.notifyListeners();
        };
      }
    }
  }

  private notifyOnboardingResult(type: string, mutation: OutboxMutation, result: Record<string, unknown>) {
    const detail = {
      ...result,
      mutationId: mutation.id,
      farmId: mutation.farmId,
      userId: mutation.userId,
      lifecycleEpoch: mutation.lifecycleEpoch,
    };
    window.dispatchEvent(new CustomEvent(type, { detail }));
    this.onboardingChannel?.postMessage({ type, detail });
  }

  private initEventListeners() {
    window.addEventListener("online", () => {
      this.notifyListeners();
      // Auto sincronizar cuando regresa la conexión
      void this.syncPending();
      if (!isRecoveryPage()) void flushAdoptionTelemetry();
    });

    window.addEventListener("offline", () => {
      this.notifyListeners();
    });

    // Revisar periódicamente cada 60 segundos si hay conexión y pendientes
    this.autoSyncInterval = setInterval(() => {
      if (this.isOnline() && !this.isSyncing) {
        void this.syncPending();
      }
    }, 60000);
  }

  public isOnline(): boolean {
    if (typeof navigator === "undefined") return true;
    return navigator.onLine;
  }

  public subscribe(callback: (detail: SyncStatusEventDetail) => void): () => void {
    this.listeners.add(callback);
    // Notificar estado actual inmediatamente
    void this.getStatus().then(callback);

    return () => {
      this.listeners.delete(callback);
    };
  }

  public async getStatus(): Promise<SyncStatusEventDetail> {
    const activeFarmId = readCachedActiveFarmMeta()?.id ?? null;
    const pendingCount = await getPendingCount(activeFarmId).catch(() => 0);
    return {
      isOnline: this.isOnline(),
      isSyncing: this.isSyncing,
      pendingCount,
      lastSyncTime: this.lastSyncTime,
      syncError: this.syncError,
    };
  }

  private async notifyListeners() {
    const status = await this.getStatus();
    this.listeners.forEach((listener) => {
      try {
        listener(status);
      } catch (e) {
        console.error("Error en listener de SyncManager", e);
      }
    });

    // Emitir también evento global en window
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("gallinero-sync-status", { detail: status })
      );
    }
  }

  /**
   * Sincroniza todas las mutaciones pendientes en la cola.
   * Primero intenta la sincronización en lote mediante /api/sync/batch.
   * Si falla, reintenta secuencialmente endpoint por endpoint con idempotencia.
   */
  public async syncPending(): Promise<{ success: boolean; synced: number; failed: number }> {
    const actor = readOfflineActor();
    if (actor && typeof navigator !== "undefined" && navigator.locks) {
      const lock = `iwagranja-sync:${actor.id}:${actor.farmId}`;
      return navigator.locks.request(lock, { ifAvailable: true }, (granted) => granted
        ? this.syncPendingInTab()
        : { success: false, synced: 0, failed: 0 });
    }
    return this.syncPendingInTab();
  }

  private async syncPendingInTab(): Promise<{ success: boolean; synced: number; failed: number }> {
    if (this.isSyncing || this.isCancellingMutation) {
      return { success: false, synced: 0, failed: 0 };
    }

    if (!this.isOnline()) {
      await this.notifyListeners();
      return { success: false, synced: 0, failed: 0 };
    }

    this.isSyncing = true;
    this.syncError = null;
    let syncedCount = 0;
    let failedCount = 0;

    try {
      const activeFarmId = readCachedActiveFarmMeta()?.id ?? null;
      const allPending = await getPendingMutations(activeFarmId);
      const pending = allPending.filter((m) => mutationMatchesFarm(m, activeFarmId));
      if (isRecoveryPage()) {
        const grant = getRecoveryIdentity();
        const verification = grant ? await verifyRecoverySession(grant) : "unavailable";
        if (verification === "denied" && getRecoveryIdentity() === grant) revokeRecovery();
        if (verification !== "valid" || !readOfflineActor() || getRecoveryIdentity() !== grant) {
          this.syncError = "Verifica la cuenta y la granja en línea antes de enviar los registros pendientes.";
          return { success: false, synced: 0, failed: pending.length };
        }
      }
      if (pending.length === 0) return { success: true, synced: 0, failed: 0 };
      await this.notifyListeners();
      const { batchable, individual } = partitionPendingMutations(pending);
      const fallbackIndividual = [...individual];

      // 1. Intentar sincronización en lote solo para entidades compatibles (POST)
      if (batchable.length > 0) {
        const batchSuccess = await this.attemptBatchSync(batchable);
        if (batchSuccess.handled) {
          syncedCount += batchSuccess.synced;
          failedCount += batchSuccess.failed;
        } else {
          fallbackIndividual.unshift(...batchable);
        }
      }

      // 2. Enviar individualmente mutaciones generales, PUT, DELETE o fallback de lote
      if (fallbackIndividual.length > 0) {
        const individualResult = await this.syncIndividually(fallbackIndividual);
        syncedCount += individualResult.synced;
        failedCount += individualResult.failed;
      }

      if (syncedCount > 0) this.lastSyncTime = Date.now();
      if (failedCount > 0) {
        this.syncError = `${failedCount} registro(s) no pudieron sincronizarse. Revisa los detalles.`;
      } else {
        this.syncError = null;
      }

      if (syncedCount > 0 && typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent(SYNC_COMPLETED_EVENT, {
            detail: { syncedCount, failedCount },
          })
        );
      }
    } catch (err: any) {
      console.error("Error en sincronización", err);
      this.syncError = err.message || "Error al sincronizar con el servidor";
      return { success: false, synced: syncedCount, failed: failedCount };
    } finally {
      this.isSyncing = false;
      await this.notifyListeners();
      // Vaciar también la telemetría de adopción capturada offline
      if (!isRecoveryPage() || syncedCount > 0) void flushAdoptionTelemetry();
    }

    return {
      success: failedCount === 0,
      synced: syncedCount,
      failed: failedCount,
    };
  }

  private async attemptBatchSync(
    mutations: OutboxMutation[]
  ): Promise<{ handled: boolean; synced: number; failed: number }> {
    try {
      const response = await fetch("/api/sync/batch", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mutations }),
      });

      if (!response.ok) {
        if (response.status === 404) {
          // Endpoint no existe aún, pasar a individual
          return { handled: false, synced: 0, failed: 0 };
        }
        throw new Error(`Error en servidor batch: HTTP ${response.status}`);
      }

      const result = await response.json();
      const results: Array<{ id: string; status: "synced" | "error"; error?: string }> =
        result.results || [];

      let synced = 0;
      let failed = 0;

      const pendingIds = new Set(mutations.map(mutation => mutation.id));
      for (const item of results) {
        if (!pendingIds.delete(item.id)) continue;
        if (item.status === "synced") {
          const acknowledged = mutations.find((mutation) => mutation.id === item.id);
          if (acknowledged) recordAcknowledgedHabit(acknowledged);
          await removeOutboxMutation(item.id);
          synced++;
        } else {
          await updateOutboxMutation(item.id, {
            status: "failed",
            error: item.error || "Error al procesar",
            retries: (mutations.find((m) => m.id === item.id)?.retries || 0) + 1,
          });
          failed++;
        }
      }

      return { handled: true, synced, failed: failed + pendingIds.size };
    } catch {
      return { handled: false, synced: 0, failed: 0 };
    }
  }

  private async refreshRecoveryLocations(): Promise<void> {
    const actor = readOfflineActor();
    if (!actor) return;
    const endpoint = "/api/ubicaciones?active=true";
    try {
      const response = await fetch(endpoint, {
        credentials: "same-origin",
        cache: "no-store",
        headers: { [TAB_FARM_HEADER]: actor.farmId, [TAB_USER_HEADER]: actor.id },
        signal: AbortSignal.timeout(4000),
      });
      if (!response.ok) return;
      const locations = await response.json();
      const current = readOfflineActor();
      if (Array.isArray(locations) && current?.id === actor.id && current.farmId === actor.farmId &&
          current.lifecycleEpoch === actor.lifecycleEpoch) {
        await setCachedRecords(`api:${actor.farmId}:${endpoint}`, locations, actor.farmId);
      }
    } catch {
      // La copia previa sigue disponible y el recibo ya fue confirmado.
    }
  }

  private async syncIndividually(
    mutations: OutboxMutation[]
  ): Promise<{ synced: number; failed: number }> {
    let synced = 0;
    let failed = 0;

    for (const mutation of mutations) {
      const isOnboardingMutation =
        mutation.endpoint === "/api/onboarding" && mutation.method === "POST";
      try {
        await updateOutboxMutation(mutation.id, { status: "syncing" });

        const res = await fetch(mutation.endpoint, buildIndividualSyncRequestInit(mutation));
        const resData = await res.clone().json().catch(() => ({}));
        const resolution = isOnboardingMutation && res.ok &&
          (res.headers.get("X-Mutation-Receipt") !== "1" || !resData.created || resData.state?.config?.onboardingCompleted !== true)
          ? "retryable_error"
          : classifySyncHttpResponse(res.status, res.headers, resData);

        if (resolution === "confirmed" || resolution === "duplicate_confirmed") {
          recordAcknowledgedHabit(mutation);
          await removeOutboxMutation(mutation.id);
          if (isOnboardingMutation && typeof window !== "undefined") {
            let draftCleared = false;
            const activeActor = readCachedActiveFarmMeta();
            if (
              mutation.farmId &&
              mutation.userId &&
              activeActor?.id === mutation.farmId &&
              activeActor.userId === mutation.userId
            ) {
              try {
                await deletePrivateEncryptedRecord(ONBOARDING_DRAFT_RECORD_KEY, {
                  farmId: mutation.farmId,
                  userId: mutation.userId,
                });
                draftCleared = true;
              } catch {
                // The server ACK remains valid even if local cleanup is unavailable.
              }
            }
            if (isRecoveryPage()) await this.refreshRecoveryLocations();
            this.notifyOnboardingResult(ONBOARDING_SYNC_ACKNOWLEDGED_EVENT, mutation, {
              responseBody: resData,
              draftCleared,
              replayed: resolution === "duplicate_confirmed",
            });
          }
          synced++;
        } else {
          const fallbackMsg =
            resolution === "permission_denied"
              ? `Sin permisos o sesión expirada (HTTP ${res.status})`
              : resolution === "business_conflict"
                ? `Conflicto pendiente de revisión (HTTP ${res.status})`
                : `HTTP ${res.status}`;
          const errMsg = resData?.error || fallbackMsg;
          const permanentOnboardingConflict =
            isOnboardingMutation && resolution === "business_conflict";
          if (permanentOnboardingConflict) {
            await removeOutboxMutation(mutation.id);
          } else {
            await updateOutboxMutation(mutation.id, {
              status: "failed",
              error: errMsg,
              retries: mutation.retries + 1,
            });
          }
          if (isOnboardingMutation && typeof window !== "undefined") {
            this.notifyOnboardingResult(ONBOARDING_SYNC_REJECTED_EVENT, mutation, {
              error: errMsg,
              code: typeof resData?.code === "string" ? resData.code : null,
              resolution,
              queued: !permanentOnboardingConflict,
            });
          }
          failed++;
        }
      } catch (err: any) {
        const error = err instanceof Error ? err.message : "Error de red";
        await updateOutboxMutation(mutation.id, {
          status: "failed",
          error,
          retries: mutation.retries + 1,
        });
        if (isOnboardingMutation && typeof window !== "undefined") {
          this.notifyOnboardingResult(ONBOARDING_SYNC_REJECTED_EVENT, mutation, {
            error,
            code: null,
            resolution: "retryable_error",
            queued: true,
          });
        }
        failed++;
      }
    }

    return { synced, failed };
  }

  /**
   * Encola directamente en IndexedDB sin intentar red (usado por el fallback offline de apiFetch).
   * Preserva el payload original sin inyectar campos extra.
   */
  public async enqueueOfflineMutation(params: {
    id?: string;
    farmId?: string | null;
    userId?: string;
    endpoint: string;
    method: "POST" | "PUT" | "DELETE";
    description: string;
    payload?: Record<string, any>;
    entity?: OutboxMutation["entity"];
  }): Promise<OutboxMutation> {
    const id =
      typeof params.id === "string" && params.id.trim().length > 0
        ? params.id.trim()
        : typeof crypto !== "undefined" && crypto.randomUUID
          ? crypto.randomUUID()
          : uuidv4();
    const activeFarmId =
      params.farmId !== undefined ? params.farmId : readCachedActiveFarmMeta()?.id ?? null;
    const clientTimestamp = new Date().toISOString();
    const payload = params.payload ?? {};
    const stored = await addOutboxMutation({
      id,
      farmId: activeFarmId,
      userId: params.userId,
      endpoint: params.endpoint,
      method: params.method,
      entity: params.entity ?? "general",
      description: params.description,
      payload,
      clientTimestamp,
    });
    await applyOptimisticMutationToCache(params.endpoint, params.method, payload, id);
    await this.notifyListeners();
    return stored;
  }

  public async cancelOnboardingMutation(mutationId: string): Promise<boolean> {
    if (this.isSyncing || this.isCancellingMutation || !mutationId) return false;
    const actor = readCachedActiveFarmMeta();
    if (!actor?.id || !actor.userId) return false;

    // Lock out a new sync while the pending row is checked and removed.
    this.isCancellingMutation = true;
    try {
      const pending = await getPendingMutations(actor.id);
      const mutation = pending.find((item) => item.id === mutationId);
      if (
        !mutation ||
        mutation.endpoint !== "/api/onboarding" ||
        mutation.method !== "POST" ||
        mutation.farmId !== actor.id ||
        mutation.userId !== actor.userId ||
        mutation.status === "syncing"
      ) {
        return false;
      }
      await removeOutboxMutation(mutationId);
      await this.notifyListeners();
      return true;
    } finally {
      this.isCancellingMutation = false;
    }
  }

  /**
   * Helper para guardar una operación:
   * Si está online, intenta enviarla directo al servidor.
   * Si está offline o la red falla, la almacena en la cola local de Outbox.
   */
  public async executeMutation<T = any>(params: {
    farmId?: string | null;
    endpoint: string;
    method?: "POST" | "PUT" | "DELETE";
    entity: OutboxMutation["entity"];
    description: string;
    payload: Record<string, any>;
    onOptimisticUpdate?: (item: OutboxMutation) => void;
  }): Promise<{ ok: boolean; status?: number; data?: T; error?: string; offline: boolean; mutationId: string }> {
    const id = params.payload.id || (typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : uuidv4());
    const method = params.method || "POST";
    const activeFarmId =
      params.farmId !== undefined ? params.farmId : readCachedActiveFarmMeta()?.id ?? null;
    const clientTimestamp = new Date().toISOString();

    const actor = readOfflineActor();
    if (!actor || actor.farmId !== activeFarmId) {
      return { ok: false, offline: false, mutationId: id, error: "La cuenta o granja de esta pestaña cambió. Vuelve a abrir la sesión." };
    }

    const mutationPayload = {
      ...params.payload,
      id,
    };

    // El espacio de recuperación escribe primero en la cola local.
    if (!this.isOnline() || isRecoveryPage()) {
      const stored = await addOutboxMutation({
        id,
        farmId: activeFarmId,
        userId: actor.id,
        endpoint: params.endpoint,
        method,
        entity: params.entity,
        description: params.description,
        payload: mutationPayload,
        clientTimestamp,
      });

      await applyOptimisticMutationToCache(params.endpoint, method, mutationPayload, id);
      if (params.onOptimisticUpdate) {
        params.onOptimisticUpdate(stored);
      }

      await this.notifyListeners();
      return {
        ok: true,
        offline: true,
        mutationId: id,
        data: mutationPayload as unknown as T,
      };
    }

    // Si hay red, intentar enviar de inmediato
    try {
      const response = await fetch(params.endpoint, {
        method,
        headers: {
          "Content-Type": "application/json",
          "X-Client-Mutation-Id": id,
          "X-Client-Timestamp": clientTimestamp,
          [OFFLINE_ORIGIN_FARM_HEADER]: actor.farmId,
          [OFFLINE_ORIGIN_USER_HEADER]: actor.id,
          "X-Farm-Lifecycle-Epoch": actor.lifecycleEpoch,
        },
        body: JSON.stringify(mutationPayload),
      });

      if (response.ok) {
        const data = await response.json().catch(() => ({}));
        if (response.status !== 202) recordOnlineHabit(params.entity, data, actor);
        return {
          ok: true,
          status: response.status,
          offline: false,
          mutationId: id,
          data,
        };
      }

      // Si el proxy o servidor no está disponible (502/503/504), respaldar en Outbox
      if (response.status >= 502) {
        const stored = await addOutboxMutation({
          id,
          farmId: activeFarmId,
          userId: actor.id,
          endpoint: params.endpoint,
          method,
          entity: params.entity,
          description: params.description,
          payload: mutationPayload,
          clientTimestamp,
        });
        await applyOptimisticMutationToCache(params.endpoint, method, mutationPayload, id);
        if (params.onOptimisticUpdate) {
          params.onOptimisticUpdate(stored);
        }
        await this.notifyListeners();
        return {
          ok: true,
          offline: true,
          mutationId: id,
          data: mutationPayload as unknown as T,
        };
      }

      // Si fue un error de validación (4xx / 500) con conexión activa:
      const errJson = await response.json().catch(() => ({}));
      return {
        ok: false,
        status: response.status,
        offline: false,
        mutationId: id,
        error: errJson.error || `Error del servidor (HTTP ${response.status})`,
      };
    } catch {
      // Cayó la conexión durante el envío: guardar en outbox como respaldo
      const stored = await addOutboxMutation({
        id,
        farmId: activeFarmId,
        userId: actor.id,
        endpoint: params.endpoint,
        method,
        entity: params.entity,
        description: params.description,
        payload: mutationPayload,
        clientTimestamp,
      });

      await applyOptimisticMutationToCache(params.endpoint, method, mutationPayload, id);
      if (params.onOptimisticUpdate) {
        params.onOptimisticUpdate(stored);
      }

      await this.notifyListeners();
      return {
        ok: true,
        offline: true,
        mutationId: id,
        data: mutationPayload as unknown as T,
      };
    }
  }
}

// Instancia única (Singleton) para la aplicación
export const syncManager = new SyncManager();
