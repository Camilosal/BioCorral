import { isRecoveryPage } from "./offline/recovery-scope";
import { OFFLINE_ORIGIN_FARM_HEADER, OFFLINE_ORIGIN_USER_HEADER, TAB_FARM_HEADER, TAB_USER_HEADER } from "@/lib/offline/origin";
import { getCachedRecords, setCachedRecords } from "./offline/db";
import { syncManager } from "./offline/syncManager";
import { fetchActiveFarmMeta, offlineActorChangedInTab, readCachedActiveFarmMeta, readOfflineActor } from "./active-farm-client";
import { recordDailyHabitStep, type DailyHabitStep } from "./micro-insights";
import { getPaymentReturnLoginUrl } from "./billing-return";

const NON_CACHEABLE_GET_PREFIXES = ["/api/health", "/api/auth/", "/api/asistente/cuota", "/api/billing/", "/api/superadmin/", "/api/farm/lifecycle"];
const NON_QUEUEABLE_MUTATION_PREFIXES = [
  "/api/onboarding/proyecto",
  "/api/auth/",
  "/api/farm/lifecycle",
  "/api/asistente",
  "/api/sync/",
  "/api/superadmin/",
  "/api/billing/",
  "/api/produccion/alimentacion/prediccion",
  "/api/produccion/alimentacion/programa/ejecutar",
  "/api/configuracion/fuentes-externas/importar",
];

const METHOD_LABELS: Record<string, string> = {
  POST: "Crear",
  PUT: "Actualizar",
  DELETE: "Eliminar",
};

function confirmedHabitStep(pathname: string): DailyHabitStep | null {
  if (pathname === "/api/produccion/huevos") return "huevos";
  if (pathname === "/api/produccion/alimentacion/movimientos") return "alimentacion";
  if (pathname === "/api/produccion/mortalidad") return "mortalidad";
  if (pathname === "/api/sanidad/control") return "sanidad";
  if (pathname === "/api/produccion/reproduccion") return "reproduccion";
  if (pathname === "/api/finanzas/ventas" || pathname === "/api/finanzas/egresos") return "finanzas";
  return null;
}

function persistedResponseId(data: unknown): string | null {
  if (!data || typeof data !== "object") return null;
  const result = data as Record<string, any>;
  const candidates = [
    result.id,
    result.record?.id,
    result.production?.id,
    result.movement?.id,
    result.result?.id,
    result.data?.id,
    result.created?.id,
  ];
  return candidates.find((value): value is string =>
    typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
  ) ?? null;
}

export function getApiCacheKey(pathnameWithSearch: string, farmId?: string | null): string {
  const effectiveFarmId =
    farmId !== undefined ? farmId : readCachedActiveFarmMeta()?.id ?? null;
  const trimmed = typeof effectiveFarmId === "string" ? effectiveFarmId.trim() : "";
  return trimmed ? `api:${trimmed}:${pathnameWithSearch}` : `api:${pathnameWithSearch}`;
}

export function shouldCacheApiGet(pathname: string): boolean {
  if (!pathname.startsWith("/api/")) return false;
  return !NON_CACHEABLE_GET_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

export function shouldQueueApiMutation(pathname: string, method: string): boolean {
  if (!pathname.startsWith("/api/")) return false;
  if (method !== "POST" && method !== "PUT" && method !== "DELETE") return false;
  return !NON_QUEUEABLE_MUTATION_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

export function describeOfflineMutation(method: string, pathname: string): string {
  const action = METHOD_LABELS[method] || method;
  const cleanSection = pathname.replace(/^\/api\//, "").replace(/\//g, " · ");
  return `${action} (${cleanSection})`;
}

function buildJsonResponse(data: unknown, status = 200, extraHeaders?: Record<string, string>): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json",
      ...extraHeaders,
    },
  });
}

function parseJsonBody(body: BodyInit | null | undefined): { valid: boolean; data: Record<string, any> } {
  if (body === undefined || body === null) return { valid: true, data: {} };
  if (typeof body !== "string") return { valid: false, data: {} };
  if (body.trim() === "") return { valid: true, data: {} };
  try {
    const parsed = JSON.parse(body);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return { valid: true, data: parsed as Record<string, any> };
    }
    return { valid: false, data: {} };
  } catch {
    return { valid: false, data: {} };
  }
}

class SessionExpiredError extends Error {
  constructor() {
    super("Sesión expirada");
    this.name = "SessionExpiredError";
  }
}

export async function apiFetch(url: string, options?: RequestInit, cookies?: string) {
  const headers = new Headers(options?.headers);

  // If cookies are provided (server-side), add them to the request
  if (cookies) {
    headers.set("Cookie", cookies);
  }

  const isBrowser = typeof window !== "undefined" && !cookies;
  const method = (options?.method || "GET").toUpperCase();
  const recovery = isBrowser && isRecoveryPage();
  const localOnly = isBrowser && (recovery || navigator.onLine === false);
  const parsedUrl = isBrowser ? new URL(url, window.location.origin) : null;
  const isSameOriginApi = Boolean(parsedUrl && parsedUrl.origin === window.location.origin);
  const endpoint = parsedUrl ? `${parsedUrl.pathname}${parsedUrl.search}` : url;
  let clientMutationId = headers.get("X-Client-Mutation-Id")?.trim() || undefined;
  if (
    isSameOriginApi &&
    (method === "POST" || method === "PUT" || method === "PATCH" || method === "DELETE") &&
    !clientMutationId
  ) {
    clientMutationId = crypto.randomUUID();
    headers.set("X-Client-Mutation-Id", clientMutationId);
  }
  const wantsCachedGet = Boolean(isSameOriginApi && method === "GET" && parsedUrl && shouldCacheApiGet(parsedUrl.pathname));
  const scopedRequest = wantsCachedGet || (isSameOriginApi && (parsedUrl?.pathname === "/api/onboarding/proyecto" ||
    (parsedUrl?.pathname === "/api/onboarding" && method === "PATCH")));
  if (scopedRequest && offlineActorChangedInTab()) {
    return buildJsonResponse({ error: "La sesión de esta pestaña cambió. Vuelve a abrirla para consultar datos." }, 409);
  }
  if (scopedRequest && !localOnly && !readOfflineActor()) {
    await fetchActiveFarmMeta();
  }

  const meta = scopedRequest ? readCachedActiveFarmMeta() : null;
  const cacheActor = wantsCachedGet ? readOfflineActor() : null;
  if (meta?.userId) {
    headers.set(TAB_FARM_HEADER, meta.id);
    headers.set(TAB_USER_HEADER, meta.userId);
  }
  const isCurrentScope = () => {
    const current = readCachedActiveFarmMeta();
    return !offlineActorChangedInTab() && current?.id === meta?.id && current?.userId === meta?.userId &&
      current?.lifecycleEpoch === meta?.lifecycleEpoch;
  };
  const cacheableGet = Boolean(cacheActor);
  const cacheKey = getApiCacheKey(endpoint, cacheActor?.farmId ?? null);

  // En modo offline para GET: responder inmediatamente desde IndexedDB si existe copia local
  if (cacheableGet && localOnly) {
    const cached = await getCachedRecords(cacheKey).catch(() => null);
    if (cached !== null && isCurrentScope()) {
      return buildJsonResponse(cached, 200, { "X-Gallinero-Offline-Cache": "1" });
    }
  }

  // En modo offline para mutaciones generales (POST/PUT/DELETE): encolar en Outbox
  const queueableMutation = Boolean(
    isSameOriginApi && parsedUrl && shouldQueueApiMutation(parsedUrl.pathname, method) && !headers.has("X-Skip-Offline-Queue")
  );
  const actor = queueableMutation ? readOfflineActor() : null;
  if (queueableMutation && !actor) {
    return buildJsonResponse({ error: "Vuelve a abrir tu sesión antes de registrar cambios." }, 409, {});
  }
  // Only mutations are offline replays. Live GETs are authorized by the session;
  // cached actor headers can be stale after account or farm changes.
  const requestActor = actor;
  if (requestActor) {
    headers.set(OFFLINE_ORIGIN_FARM_HEADER, requestActor.farmId);
    headers.set(OFFLINE_ORIGIN_USER_HEADER, requestActor.id);
    headers.set("X-Farm-Lifecycle-Epoch", requestActor.lifecycleEpoch);
  }
  const enqueueOfflineAndRespond = async (): Promise<Response | null> => {
    if (!queueableMutation || !parsedUrl) return null;
    const parsedBody = parseJsonBody(options?.body);
    if (!parsedBody.valid) return null;
    const stored = await syncManager.enqueueOfflineMutation({
      id: clientMutationId,
      farmId: actor?.farmId,
      userId: actor?.id,
      endpoint,
      method: method as "POST" | "PUT" | "DELETE",
      entity: "general",
      description: describeOfflineMutation(method, parsedUrl.pathname),
      payload: parsedBody.data,
    });
    return buildJsonResponse(
      { ...parsedBody.data, ok: true, offline: true, queued: true, mutationId: stored.id, id: stored.id },
      202,
      { "X-Gallinero-Offline-Queued": "1" }
    );
  };

  if (queueableMutation && localOnly) {
    const queuedRes = await enqueueOfflineAndRespond();
    if (queuedRes) return queuedRes;
  }

  if (recovery) {
    return buildJsonResponse({ error: "Este dato no está disponible en la copia sin conexión." }, 503);
  }

  try {
    const res = await fetch(url, {
      ...options,
      cache: "no-store",
      credentials: cookies ? "omit" : "include", // Use omit when manually providing cookies
      headers,
    });

    if (scopedRequest && !isCurrentScope()) {
      return buildJsonResponse({ error: "La sesión de esta pestaña cambió." }, 409);
    }

    if (res.status === 401) {
      if (typeof window !== "undefined") {
        const loginUrl = getPaymentReturnLoginUrl(new URL(window.location.href)) ?? new URL("/login", window.location.origin);
        window.location.assign(loginUrl.toString());
      }
      throw new SessionExpiredError();
    }

    // Persistir respuesta JSON exitosa de consultas GET para disponibilidad offline
    if (cacheableGet && res.ok) {
      const contentType = res.headers.get("content-type") || "";
      if (contentType.includes("application/json")) {
        try {
          const clonedData = await res.clone().json();
          const currentActor = readOfflineActor();
          if (isCurrentScope() && currentActor?.lifecycleEpoch === cacheActor?.lifecycleEpoch) {
            await setCachedRecords(cacheKey, clonedData, cacheActor?.farmId);
          }
        } catch {
          // Ignorar errores al parsear o persistir caché
        }
      }
      return res;
    }

    // Si el servidor o proxy respondió 5xx de disponibilidad, servir caché local o encolar mutación
    if (res.status >= 502) {
      if (cacheableGet) {
        const cached = await getCachedRecords(cacheKey).catch(() => null);
        if (cached !== null && isCurrentScope()) {
          return buildJsonResponse(cached, 200, { "X-Gallinero-Offline-Cache": "1" });
        }
      }
      const queuedRes = await enqueueOfflineAndRespond();
      if (queuedRes) return queuedRes;
    }

    if (isBrowser && res.ok && res.status !== 202 && method === "POST" && requestActor && parsedUrl) {
      const step = confirmedHabitStep(parsedUrl.pathname);
      if (step) {
        const data = await res.clone().json().catch(() => null);
        const persistedId = persistedResponseId(data);
        const currentActor = readOfflineActor();
        if (
          persistedId &&
          currentActor?.id === requestActor.id &&
          currentActor?.farmId === requestActor.farmId
        ) {
          recordDailyHabitStep(step, undefined, {
            farmId: requestActor.farmId,
            userId: requestActor.id,
            confirmedOperationId: persistedId,
          });
        }
      }
    }

    return res;
  } catch (err) {
    if (err instanceof SessionExpiredError) {
      throw err;
    }

    // Fallback offline para GET cuando la red falla en caliente
    if (cacheableGet) {
      const cached = await getCachedRecords(cacheKey).catch(() => null);
      if (cached !== null && isCurrentScope()) {
        return buildJsonResponse(cached, 200, { "X-Gallinero-Offline-Cache": "1" });
      }
    }

    // Fallback offline para mutaciones cuando la red falla en caliente
    const queuedRes = await enqueueOfflineAndRespond();
    if (queuedRes) return queuedRes;

    throw err;
  }
}

// Server-side version that accepts cookies from the request
export async function apiFetchServer(url: string, cookieHeader: string | null, options?: RequestInit) {
  return apiFetch(url, options, cookieHeader || undefined);
}
