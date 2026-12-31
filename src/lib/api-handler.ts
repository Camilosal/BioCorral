import { commitOfflineMutation } from "@/lib/offline/receipts";
import { matchesOfflineOrigin, OFFLINE_ORIGIN_FARM_HEADER, OFFLINE_ORIGIN_USER_HEADER, TAB_FARM_HEADER, TAB_USER_HEADER } from "@/lib/offline/origin";
import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { isFarmId, runWithFarmContext } from "@/db/tenant-context";
import { canPerformAction, forbiddenResponse, isReadOnlyRole } from "@/lib/rbac";
import { canReadApi, getApiPermission, hasApiPermission } from "@/lib/api-rbac";

type Handler = (req: NextRequest, ...args: any[]) => Promise<NextResponse>;

class OfflineHandlerRejected extends Error {
  constructor(readonly response: NextResponse) {
    super("La operación no se confirmó");
  }
}

export class ApiHttpError extends Error {
  statusCode: number;
  details?: Record<string, unknown>;
  constructor(statusCode: number, message: string, details?: Record<string, unknown>) {
    super(message);
    this.name = "ApiHttpError";
    this.statusCode = statusCode;
    this.details = details;
  }
}

export function operationalDayConflict(error: unknown): ApiHttpError | undefined {
  let current = error;
  while (current instanceof Error) {
    const dbError = current as Error & { constraint?: string; detail?: string };
    if (dbError.constraint === "daily_closure_write_guard") {
      const date = dbError.detail;
      return new ApiHttpError(
        409, `La fecha ${date} ya tiene cierre diario bloqueado. Reábrela antes de registrar cambios.`,
        { code: "DAILY_CLOSURE_LOCK", closureDate: date },
      );
    }
    current = current.cause;
  }
}

const FINANCE_ONLY_FIELDS = new Set([
  "acquisitioncost", "totalproductioncost", "cost", "costperunit", "unitcost", "totalcost",
  "estimatedvalue", "totalvalue", "foodvalue", "eggvalue", "birdsvalue", "suppliesvalue",
  "meatvalue", "manurevalue", "maintenancecost", "estimatedfeedcost", "weightedcostperkg",
  "costperkggain", "costperegg", "costperkgmeat", "costperlivkgmeat", "totalexpenses",
  "proratedcostsinperiod", "expensebycategory", "operatingcontext", "operatingnetprofitcop",
  "accruedoperatingexpensecop", "cashnetflowcop", "warehousefeedassetcop", "netequipmentbookvaluecop",
  "biologicalportfoliovaluecop", "totalproductivewealthcop", "capexrecoverypct",
  "totalcapex", "roiannualizedpct", "paybackmonths", "costlast30d", "payroll", "payrollcost",
  "salary", "wage", "withholding", "taxamount", "subtotalamount", "income", "expenses", "profit", "netprofit",
  "feedcostperkgcop", "initialunitcostcop", "pointoflayunitvaluecop", "breederunitvaluecop",
  "acquisitioncostcop", "costoalimentototal", "costoalimentoporcabeza", "costototal", "margenneto", "margenporcentaje",
  // Salidas del formulador de raciones (/api/formulador/dieta): la mezcla se puede ver sin leer finanzas, el
  // precio de compra no. `producto` se quita entero porque lleva adentro el $/kilo de huevo o de canal que se
  // derivó de ese precio; sin precios no hay conversión que afirmar.
  "costokgtalcual", "costokgmateriaseca", "costoporkilogramomateriaseca", "costokiloproducto", "preciokgtalcual",
  // Dinero por animal y día: es un costo, no una métrica de mezcla. Sin esto, un operario lo vería.
  "costoanimaldia",
  "producto",
]);

const SALES_OR_FINANCE_FIELDS = new Set([
  "amount", "totalamount", "totalrevenue", "priceperkg", "priceperunit", "unitprice",
  "buyer", "saleshistory",
  "saleslast30d", "eggrevenue", "sales",
]);

function redactRoleFinancialFields(value: unknown, canReadFinance: boolean, canReadSales: boolean): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => redactRoleFinancialFields(item, canReadFinance, canReadSales));
  }
  if (!value || typeof value !== "object") return value;

  const safe: Record<string, unknown> = {};
  for (const [key, fieldValue] of Object.entries(value as Record<string, unknown>)) {
    const normalizedKey = key.toLowerCase().replace(/[_-]/g, "");
    if (!canReadFinance && FINANCE_ONLY_FIELDS.has(normalizedKey)) continue;
    if (!canReadFinance && !canReadSales && SALES_OR_FINANCE_FIELDS.has(normalizedKey)) continue;
    safe[key] = redactRoleFinancialFields(fieldValue, canReadFinance, canReadSales);
  }
  return safe;
}

async function redactApiResponseForRole(response: NextResponse, role: string | null, pathname: string): Promise<NextResponse> {
  if (!response.ok || !role) return response;
  // These endpoints build their own role-aware aggregate projection.
  if (pathname === "/api/dashboard" || pathname === "/api/finanzas/resumen" || pathname.startsWith("/api/analisis/")) {
    return response;
  }
  if (!response.headers.get("content-type")?.includes("application/json")) return response;

  const canReadFinance = canPerformAction(role, "finance:read");
  const canReadSales = canPerformAction(role, "sales:read");
  if (canReadFinance && canReadSales) return response;

  const payload = await response.clone().json().catch(() => undefined);
  if (payload === undefined) return response;
  const headers = new Headers(response.headers);
  headers.delete("content-length");
  return NextResponse.json(redactRoleFinancialFields(payload, canReadFinance, canReadSales), {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

/** Paths that do not require authentication */
const PUBLIC_PREFIXES = [
  "/api/auth/login",
  "/api/auth/logout",
  "/api/auth/register",
  "/api/auth/me",
  "/api/billing/webhook",
  "/api/billing/reservas",
  "/api/contacto",
  "/api/health",
];

/**
 * Wraps an API handler with authentication + centralized error handling.
 * All data routes should use this wrapper.
 * Auth/public routes use `withErrorHandler` with `{ requireAuth: false }` instead.
 */
export function withApiHandler(handler: Handler): Handler {
  return async (req: NextRequest, ...args: any[]) => {
    // ─── Authentication gate ───
    const pathname = req?.nextUrl?.pathname ?? (req?.url ? new URL(req.url).pathname : "");
    const isPublic = PUBLIC_PREFIXES.includes(pathname);
    let sessionFarmId: string | null = null;
    let sessionRole: string | null = null;
    let sessionUserId: string | null = null;
    if (!isPublic) {
      try {
        const user = await getSessionUser();
        if (!user || !isFarmId(user.farmId)) {
          return NextResponse.json(
            { error: "No autenticado" },
            { status: 401 },
          );
        }
        const method = req?.method?.toUpperCase?.() ?? "GET";
        const lifecycleManagement = pathname === "/api/farm/lifecycle" && ["GET", "POST"].includes(method);
        const exportDuringGrace = pathname === "/api/export" && ["GET", "HEAD"].includes(method);
        const lifecycleState = user.lifecycleState ?? "active";
        if (lifecycleState !== "active" && !lifecycleManagement && !exportDuringGrace) {
          return NextResponse.json(
            { code: "FARM_LIFECYCLE_BLOCKED", error: lifecycleState === "deletion_pending" ? "La granja está en proceso de baja. Restaura el servicio desde su flujo de cancelación." : "La granja ya no está disponible." },
            { status: 410, headers: { "Cache-Control": "no-store" } },
          );
        }

        const tabFarmId = req.headers.get(TAB_FARM_HEADER);
        const tabUserId = req.headers.get(TAB_USER_HEADER);
        if ((tabFarmId !== null || tabUserId !== null) &&
            !matchesOfflineOrigin({ farmId: tabFarmId, userId: tabUserId }, user)) {
          return NextResponse.json({ code: "TAB_SESSION_CHANGED", error: "La sesión de esta pestaña cambió." }, { status: 409 });
        }

        const originFarmId = req.headers.get(OFFLINE_ORIGIN_FARM_HEADER);
        const originUserId = req.headers.get(OFFLINE_ORIGIN_USER_HEADER);
        const isOfflineReplay = originFarmId !== null || originUserId !== null || req.headers.has("X-Client-Timestamp");
        if (isOfflineReplay && !matchesOfflineOrigin({ farmId: originFarmId, userId: originUserId }, user)) {
          return forbiddenResponse("La captura no corresponde a la cuenta y granja de la sesión");
        }
        if (isOfflineReplay) {
          const mutationEpoch = req.headers.get("X-Farm-Lifecycle-Epoch");
          if (!mutationEpoch && (user.lifecycleGeneration ?? 0) > 0) {
            return NextResponse.json({ code: "FARM_LIFECYCLE_EPOCH_REQUIRED", error: "La captura offline no tiene una versión de ciclo de vida verificable y requiere revisión." }, { status: 409 });
          }
          if (mutationEpoch && user.lifecycleEpoch && mutationEpoch !== user.lifecycleEpoch) {
            return NextResponse.json({ code: "FARM_LIFECYCLE_EPOCH_STALE", error: "La captura se creó antes de un cambio en el ciclo de vida de la granja y requiere revisión." }, { status: 409 });
          }
        }

        sessionUserId = user.id;
        sessionFarmId = user.farmId;
        sessionRole = user.role;
      } catch (error) {
        // Authentication failures must fail closed. A missing request context or
        // an unavailable session store must never grant access to a data route.
        console.error("API authentication check failed:", error);
        return NextResponse.json(
          { error: "No se pudo validar la sesión" },
          { status: 503 },
        );
      }
    }

    const executeInFarmScope = async () => {
      // ─── Idempotencia para mutaciones offline (X-Client-Mutation-Id) ───
      const method = req?.method?.toUpperCase?.() ?? "GET";
      if (!isPublic) {
        if (["GET", "HEAD", "OPTIONS"].includes(method)) {
          if (!canReadApi(sessionRole, pathname)) {
            return forbiddenResponse("Tu rol solo puede consultar el tablero y los análisis agregados");
          }
          const permission = getApiPermission(pathname, method);
          if (!hasApiPermission(sessionRole, permission)) {
            return forbiddenResponse();
          }
        }

        if (!["GET", "HEAD", "OPTIONS"].includes(method)) {
          const isBugReport = pathname === "/api/soporte/fallas" && method === "POST";
          if (isReadOnlyRole(sessionRole) && !isBugReport) {
            return forbiddenResponse("El rol Directivo es de solo consulta");
          }

          let requestBody: unknown;
          if (
            (pathname === "/api/pagos" ||
              pathname === "/api/produccion/alimentacion/movimientos" ||
              (pathname === "/api/onboarding" && method === "PATCH")) &&
            method !== "DELETE"
          ) {
            requestBody = await req.clone().json().catch(() => undefined);
          }
          const permission = getApiPermission(pathname, method, requestBody);
          const lifecycleManagement = pathname === "/api/farm/lifecycle" && sessionRole === "propietario";
          if (!hasApiPermission(sessionRole, permission) && !lifecycleManagement) {
            return forbiddenResponse();
          }
        }
      }

      const mutationHeader = req?.headers?.get?.("x-client-mutation-id");
      const rawMutationId = mutationHeader?.trim() ?? "";
      const receiptEligible =
        !isPublic &&
        (method === "POST" || method === "PUT" || method === "PATCH" || method === "DELETE") &&
        !pathname.startsWith("/api/sync/") &&
        !pathname.startsWith("/api/superadmin/") &&
        !pathname.startsWith("/api/billing/") &&
        !pathname.startsWith("/api/asistente/");
      if (receiptEligible && mutationHeader != null && (!rawMutationId || rawMutationId.length > 100)) {
        return NextResponse.json({ error: "Identificador de operación inválido" }, { status: 400 });
      }
      const shouldDedupe = receiptEligible && Boolean(rawMutationId);

      try {
        if (!shouldDedupe || !sessionFarmId || !sessionUserId) {
          return await redactApiResponseForRole(await handler(req, ...args), sessionRole, pathname);
        }

        const url = new URL(req.url);
        const rawBody = await req.clone().text();
        let payload: unknown = rawBody || {};
        if (rawBody && req.headers.get("content-type")?.includes("application/json")) {
          payload = JSON.parse(rawBody);
        }
        const result = await commitOfflineMutation({
          actorId: sessionUserId,
          farmId: sessionFarmId,
          mutationId: rawMutationId,
          method,
          path: pathname + url.search,
          payload,
        }, async () => {
          const response = await handler(req, ...args);
          if (!response.ok) throw new OfflineHandlerRejected(response);
          const responseBody = await response.clone().json().catch(() => null);
          return { response, responseBody, statusCode: response.status };
        });

        const replayHeaders = { "X-Idempotent-Replay": "1" };
        const response = result.outcome?.response ?? (
          result.receipt.statusCode === 204 || result.receipt.statusCode === 205
            ? new NextResponse(null, { status: result.receipt.statusCode, headers: replayHeaders })
            : NextResponse.json(result.receipt.responseBody ?? { ok: true }, {
                status: result.receipt.statusCode,
                headers: replayHeaders,
              })
        );
        response.headers.set("X-Mutation-Receipt", "1");
        return await redactApiResponseForRole(response, sessionRole, pathname);
      } catch (error: any) {
        const e = operationalDayConflict(error) ?? error;
        if (e instanceof OfflineHandlerRejected) {
          return await redactApiResponseForRole(e.response, sessionRole, pathname);
        }
        if (e instanceof ApiHttpError || typeof e?.statusCode === "number") {
          return NextResponse.json(
            { error: e.message, ...(e.details || {}) },
            { status: e.statusCode },
          );
        }

        // Malformed JSON
        if (e instanceof SyntaxError) {
          return NextResponse.json(
            { error: "JSON inválido en el cuerpo de la petición" },
            { status: 400 },
          );
        }

        // PostgreSQL error codes
        const code = e.code as string | undefined;
        if (code === "P0001" && typeof e.message === "string" && e.message.startsWith("FARM_LIFECYCLE_")) {
          const blocked = e.message === "FARM_LIFECYCLE_BLOCKED" || e.message === "FARM_LIFECYCLE_NOT_PURGING";
          return NextResponse.json(
            { code: e.message, error: blocked ? "La granja no admite escrituras durante su proceso de baja." : "No se pudo completar el proceso de baja de forma segura." },
            { status: blocked ? 410 : 409 },
          );
        }

        if (code === "23503") {
          return NextResponse.json(
            { error: "Referencia a registro inexistente" },
            { status: 400 },
          );
        }

        if (code === "23505") {
          return NextResponse.json(
            { error: "Registro duplicado" },
            { status: 409 },
          );
        }

        if (code === "23502") {
          return NextResponse.json(
            { error: "Campo requerido faltante" },
            { status: 400 },
          );
        }

        // Known application errors (thrown from within transactions)
        const msg: string = e.message || "";
        if (msg.toLowerCase().includes("duplicado")) {
          return NextResponse.json({ error: msg }, { status: 409 });
        }
        if (msg.includes("ya tiene una incubación activa") || msg.includes("ya completada")) {
          return NextResponse.json({ error: msg }, { status: 409 });
        }
        if (msg.includes("pagos o cobros registrados") || msg.includes("pagos registrados") || msg.includes("cobros registrados")) {
          return NextResponse.json({ error: msg }, { status: 409 });
        }
        if (msg.startsWith("Transacción vinculada")) {
          return NextResponse.json({ error: msg }, { status: 409 });
        }
        if (msg.startsWith("Registro ligado a control sanitario")) {
          return NextResponse.json({ error: msg }, { status: 409 });
        }
        if (msg.includes("El registro cambió mientras se")) {
          return NextResponse.json({ error: msg }, { status: 409 });
        }
        if (
          msg.includes("no encontrad") ||
          msg === "No encontrado" ||
          msg === "No encontrada"
        ) {
          return NextResponse.json({ error: msg }, { status: 404 });
        }
        if (
          msg.startsWith("Stock insuficiente") ||
          msg.includes("excede") ||
          msg.includes("no puede quedar por debajo") ||
          msg.includes("No hay suficientes huevos") ||
          msg.includes("No se puede convertir a contado") ||
          msg.startsWith("No se puede reducir") ||
          msg.startsWith("No se puede eliminar") ||
          msg.includes("Cantidad inválida") ||
          msg.includes("cantidad nacida") ||
          msg.includes("Cantidad de machos inválida") ||
          msg.includes("Cantidad de hembras inválida") ||
          msg.includes("suma de machos y hembras") ||
          msg.includes("Fecha inválida") ||
          msg.includes("Fecha de nacimiento inválida") ||
          msg.includes("Tipo de adquisición inválido") ||
          msg.includes("Tipo de ave inválido") ||
          msg.includes("Costo unitario inválido") ||
          msg.includes("costo unitario debe ser mayor") ||
          msg.includes("Código requerido") ||
          msg.includes("La cantidad de huevos") ||
          msg.includes("Estado de eclosión inválido") ||
          msg.toLowerCase().includes("capacidad") ||
          msg.toLowerCase().includes("lugar de destino") ||
          msg.toLowerCase().includes("lugar seleccionado") ||
          msg.includes("no está disponible")
        ) {
          return NextResponse.json({ error: msg }, { status: 400 });
        }

        // Generic error
        console.error("API error:", e);
        return NextResponse.json(
          { error: msg || "Error interno del servidor" },
          { status: 500 },
        );
      }
    };

    if (isPublic) return executeInFarmScope();
    if (!sessionFarmId) return forbiddenResponse();
    return runWithFarmContext(sessionFarmId, executeInFarmScope);
  };
}

/**
 * Wraps an API handler with error handling only (no auth).
 * Use this for auth endpoints (login, logout, me) and health checks.
 */
export function withErrorHandler(handler: Handler): Handler {
  return async (req: NextRequest, ...args: any[]) => {
    try {
      return await handler(req, ...args);
    } catch (e: any) {
      const msg: string = e.message || "";
      console.error("API error:", e);
      return NextResponse.json(
        { error: msg || "Error interno del servidor" },
        { status: 500 },
      );
    }
  };
}

/**
 * Safely parse JSON body from request. Throws SyntaxError on invalid JSON.
 */
export async function safeParseJson(req: NextRequest): Promise<any> {
  try {
    return await req.json();
  } catch {
    throw new SyntaxError("JSON inválido");
  }
}
