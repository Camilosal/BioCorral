import {
  canPerformAction,
  isReadOnlyRole,
  type RbacPermission,
} from "@/lib/rbac";

const SALES_ENDPOINTS = [
  "/api/finanzas/finanzas/ventas",
  "/api/finanzas/finanzas/ventas-aves",
  "/api/produccion/carne/ventas",
  "/api/produccion/gallinaza/ventas",
  "/api/cuentas-cobrar",
];

function startsWithPath(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

function isSalesEndpoint(pathname: string): boolean {
  return SALES_ENDPOINTS.some((prefix) => startsWithPath(pathname, prefix));
}

function isFinancialEndpoint(pathname: string): boolean {
  return [
    "/api/finanzas",
    "/api/presupuestos",
    "/api/cuentas-pagar",
    "/api/purchase-products",
  ].some((prefix) => startsWithPath(pathname, prefix));
}

function isInventoryEndpoint(pathname: string): boolean {
  return startsWithPath(pathname, "/api/inventarios") || pathname === "/api/produccion/huevos/inventario";
}

function isAnalysisEndpoint(pathname: string): boolean {
  return startsWithPath(pathname, "/api/analisis");
}

function isReadRequest(verb: string): boolean {
  return verb === "GET" || verb === "HEAD" || verb === "OPTIONS";
}

const AUTHENTICATED = "authenticated";
type ApiPermission = RbacPermission | RbacPermission[] | typeof AUTHENTICATED;

const AUTHENTICATED_READ_ROUTES = new Set([
  "/api/adjuntos",
  "/api/asistente/briefings",
  "/api/asistente/conversaciones",
  "/api/asistente/cuota",
  "/api/asistente/estado",
  "/api/asistente/memoria",
  "/api/dashboard",
  "/api/dashboard/tareas-pendientes",
  "/api/escuela/catalogo",
  "/api/escuela/leccion",
  "/api/farm/lifecycle",
  // The handler checks the permission for the particular document.
  "/api/operaciones/entregables-ruta2",
]);

const AUTHENTICATED_POST_ROUTES = new Set([
  "/api/analisis/kpis-adopcion",
  "/api/asistente/briefings",
  "/api/asistente/chat",
  "/api/asistente/conversaciones",
  "/api/asistente/memoria",
  "/api/asistente/ocr",
  "/api/asistente/transcribir",
  "/api/busqueda/sugerir",
  "/api/onboarding/proyecto",
  "/api/soporte/fallas",
  // Each included operation is authorized independently by the batch handler.
  "/api/sync/batch",
]);

const CONVERSATION_DETAIL = /^\/api\/asistente\/conversaciones\/[^/]+$/;
const ACTION_DECISION = /^\/api\/asistente\/acciones\/[^/]+\/(?:confirmar|cancelar)$/;

/** Permission checked for an API request before its handler runs. */
export function getApiPermission(
  pathname: string,
  method: string,
  body?: unknown,
): ApiPermission | null {
  const verb = method.toUpperCase();

  if (isReadRequest(verb)) {
    if (AUTHENTICATED_READ_ROUTES.has(pathname) || CONVERSATION_DETAIL.test(pathname)) {
      return AUTHENTICATED;
    }
    if (pathname === "/api/billing/checkout") return "settings:manage";
    if (pathname === "/api/telegram/vincular") return "integrations:manage";
    if (pathname === "/api/superadmin/granjas") return "settings:manage";
    if (startsWithPath(pathname, "/api/superadmin/conceptos-maestros")) return "settings:manage";
    // El maestro de alimentos es tabla GLOBAL sin farm_id: la lectura ya es curatoría de plataforma,
    // porque expone las filas `retirada` que el catálogo de granja no ve.
    if (startsWithPath(pathname, "/api/superadmin/maestro-alimentos")) return "settings:manage";

    // Financial summaries are available to management and executives, while
    // raw ledgers, accounts, payroll, and supplier prices stay finance-only.
    if (pathname === "/api/finanzas/resumen") return "finance_summary:read";
    if (pathname === "/api/especies/params") return "inventory:read";
    if (pathname === "/api/onboarding") return "inventory:read";
    if (isSalesEndpoint(pathname) || pathname === "/api/pagos") return "sales:read";
    if (pathname === "/api/contactos") return "contacts:read";

    if (pathname === "/api/analisis/kpis/config") return "analytics:read";
    if (pathname === "/api/analisis/pesos") return "animal_metrics:write";
    if (isAnalysisEndpoint(pathname)) return "analytics:read";

    if (pathname === "/api/export/token") return "settings:manage";
    if (pathname === "/api/export") return "export:read";
    if (pathname === "/api/asistente/delegacion") return "assistant:manage";
    if (pathname === "/api/billing/payments") return "settings:manage";
    if (pathname === "/api/billing/history") return "settings:manage";
    if (pathname === "/api/superadmin/billing/reconciliation") return "settings:manage";
    if (pathname === "/api/configuracion/usuarios") return "users:manage";

    if (startsWithPath(pathname, "/api/configuracion/fuentes-externas") || pathname === "/api/configuracion/integraciones") {
      return "integrations:manage";
    }
    if (startsWithPath(pathname, "/api/configuracion/estandares-peso")) return ["animal_metrics:write", "catalogs:write"];
    if (startsWithPath(pathname, "/api/configuracion/vacunas")) return ["sanitary:write", "catalogs:write"];
    if (pathname === "/api/configuracion/programas-alimentacion" || pathname === "/api/configuracion/factores-gallinaza") {
      return ["production:write", "catalogs:write"];
    }
    if (pathname === "/api/configuracion/catalogos") return "catalogs:write";
    // Los pickers de gasto/CapEx leen estas etiquetas personalizadas al registrar un egreso.
    if (pathname === "/api/configuracion/conceptos") return "finance:read";
    // Conceptos propios (LOC) de la granja: lectura para quien consulta gasto/CapEx o gestiona catálogos.
    if (pathname === "/api/configuracion/conceptos-propios") return ["finance:read", "catalogs:write"];
    if (pathname === "/api/configuracion/parametros" || startsWithPath(pathname, "/api/configuracion/plan") || pathname === "/api/configuracion/modulos") {
      return "settings:manage";
    }

    if (pathname === "/api/sync/bootstrap") return "inventory:read";
    if (startsWithPath(pathname, "/api/inventarios/insumos")) return "inventory:read";
    if (isInventoryEndpoint(pathname)) return "inventory:read";

    if (pathname === "/api/ubicaciones/sin-asignar") return "animal:manage";
    if (startsWithPath(pathname, "/api/ubicaciones")) return "animal_metrics:write";
    if (startsWithPath(pathname, "/api/produccion/peso")) return "animal_metrics:write";
    if (startsWithPath(pathname, "/api/produccion/adquisiciones")) return "animal:manage";
    if (startsWithPath(pathname, "/api/produccion/gallinas") || startsWithPath(pathname, "/api/produccion/gallos") || startsWithPath(pathname, "/api/produccion/pollos")) {
      return "animal_metrics:write";
    }
    if (startsWithPath(pathname, "/api/produccion/plan-parvada")) return "planning:write";
    if (pathname === "/api/produccion/alimentacion/catalogo-estandar") return "inventory:read";
    // La calculadora es herramienta de quien gestiona alimento: lee el maestro, los precios de bodega y la
    // conversión medida de la granja. El redactor del handler retira los costos a quien no lee finanzas, así que
    // un operario ve la mezcla sin precios de compra. No se abre a `directivo` porque `canReadApi` reserva ese
    // rol a los agregados de análisis: la página (`canAccessAppRoute`) usa el mismo predicado.
    if (startsWithPath(pathname, "/api/formulador")) return "inventory:read";
    if (startsWithPath(pathname, "/api/produccion/etapas")) return "production:write";
    if (startsWithPath(pathname, "/api/produccion/incubacion") || startsWithPath(pathname, "/api/produccion/reproduccion")) {
      return "production:write";
    }
    if (startsWithPath(pathname, "/api/produccion")) return "production:write";
    if (startsWithPath(pathname, "/api/perdidas-huevos")) return "production:write";

    if (pathname === "/api/sanidad/bioseguridad" || startsWithPath(pathname, "/api/operaciones/compostaje")) return "biosecurity:write";
    if (
      startsWithPath(pathname, "/api/sanidad") ||
      startsWithPath(pathname, "/api/calendario-sanitario") ||
      pathname === "/api/dashboard/setup/sanitary-review"
    ) return "sanitary:write";

    if (pathname === "/api/operaciones/cierre-diario") return "closure:close";
    if (pathname === "/api/operaciones/sensores/token") return ["operations:manage", "settings:manage"];
    if (pathname === "/api/operaciones/activos/catalogo-capex") return ["operations:manage", "inventory:read", "finance:read", "catalogs:write"];
    if (
      startsWithPath(pathname, "/api/operaciones/activos") ||
      startsWithPath(pathname, "/api/operaciones/mantenimiento") ||
      startsWithPath(pathname, "/api/operaciones/kit-campo") ||
      pathname === "/api/operaciones/sensores"
    ) return "operations:manage";
    if (startsWithPath(pathname, "/api/operaciones/gallinaza")) return "production:write";
    if (startsWithPath(pathname, "/api/operaciones")) return "operations:manage";

    if (startsWithPath(pathname, "/api/planeacion/calendario") || startsWithPath(pathname, "/api/soberania")) return "planning:write";
    if (pathname === "/api/dashboard/setup/feeding-review") return "production:write";
    if (pathname === "/api/soporte/fallas") return "operations:manage";

    if (pathname === "/api/finanzas/catalogo-egresos") return ["inventory:read", "finance:read", "catalogs:write"];
    if (isFinancialEndpoint(pathname)) return "finance:read";
    return null;
  }

  if (
    (verb === "POST" && (AUTHENTICATED_POST_ROUTES.has(pathname) || ACTION_DECISION.test(pathname))) ||
    (verb === "DELETE" && (pathname === "/api/asistente/memoria" || CONVERSATION_DETAIL.test(pathname)))
  ) return AUTHENTICATED;
  if (pathname === "/api/superadmin/granjas" && (verb === "POST" || verb === "PATCH")) {
    return "settings:manage";
  }
  if (pathname === "/api/superadmin/escuela/sync" && verb === "POST") {
    return "settings:manage";
  }
  if (pathname === "/api/superadmin/ica-vademecum/sync" && verb === "POST") {
    return "settings:manage";
  }
  if (pathname === "/api/superadmin/normativa/sync" && verb === "POST") {
    return "settings:manage";
  }
  if (pathname === "/api/superadmin/divipola/sync" && verb === "POST") {
    return "settings:manage";
  }
  if (startsWithPath(pathname, "/api/superadmin/conceptos-maestros")) {
    return "settings:manage";
  }
  // Alta y edición del maestro (POST/PATCH) solo desde plataforma; el guard del handler repite el
  // predicado porque RBAC de granja no alcanza: `settings:manage` lo tiene el propietario de cualquier
  // granja y aquí se escribe una tabla global sin `farm_id` que leen todas.
  if (startsWithPath(pathname, "/api/superadmin/maestro-alimentos")) {
    return "settings:manage";
  }

  // Sales are separate from the general ledger, payroll, and supplier payments.
  if (isSalesEndpoint(pathname)) return "sales:write";
  if (pathname === "/api/contactos") return "contacts:write";
  if (pathname === "/api/pagos") {
    const paymentType = body && typeof body === "object" && "type" in body
      ? String((body as { type?: unknown }).type)
      : "";
    return paymentType === "cobro" && verb !== "DELETE" ? "sales:write" : "finance:write";
  }
  if (pathname === "/api/produccion/alimentacion/programa/ejecutar" && verb === "POST") return "production:write";
  if (pathname === "/api/produccion/alimentacion/movimientos") {
    const isPurchase = body && typeof body === "object" && "isEntry" in body && (body as { isEntry?: unknown }).isEntry === true;
    return verb === "POST" && !isPurchase ? "production:write" : "finance:write";
  }
  if (pathname === "/api/produccion/alimentacion") return "finance:write";
  if (pathname === "/api/produccion/alimentacion/alinear-catalogo") return ["catalogs:write", "finance:write"];
  if (pathname === "/api/perdidas-huevos") return "production:write";
  if (pathname === "/api/onboarding" && verb === "PATCH") {
    const bodyRecord = body && typeof body === "object" ? body as Record<string, unknown> : {};
    const hasUnsupportedSharedPurpose = Object.prototype.hasOwnProperty.call(bodyRecord, "projectPurposes") ||
      Object.prototype.hasOwnProperty.call(bodyRecord, "acceptedSharedPurposes");
    if (hasUnsupportedSharedPurpose) return AUTHENTICATED;
    const hasPersonalPurpose = Object.prototype.hasOwnProperty.call(bodyRecord, "purposes") ||
      Object.prototype.hasOwnProperty.call(bodyRecord, "primaryPurpose");
    const allowedPersonalKeys = new Set(["purposes", "primaryPurpose", "expectedPurposeVersion"]);
    if (hasPersonalPurpose && Object.keys(bodyRecord).every((key) => allowedPersonalKeys.has(key))) {
      return AUTHENTICATED;
    }
    return "settings:manage";
  }
  if (pathname === "/api/onboarding" || pathname === "/api/onboarding/sugerir") return "settings:manage";
  if (startsWithPath(pathname, "/api/inventarios/insumos")) return "finance:write";
  if (pathname === "/api/finanzas/alinear-egresos") return ["catalogs:write", "finance:write"];
  if (isFinancialEndpoint(pathname)) return "finance:write";

  if (pathname === "/api/configuracion/usuarios") return "users:manage";
  if (
    pathname === "/api/configuracion/catalogos" ||
    pathname === "/api/configuracion/conceptos" ||
    pathname === "/api/configuracion/conceptos-propios" ||
    startsWithPath(pathname, "/api/configuracion/estandares-peso") ||
    startsWithPath(pathname, "/api/configuracion/factores-gallinaza") ||
    startsWithPath(pathname, "/api/configuracion/vacunas") ||
    startsWithPath(pathname, "/api/configuracion/programas-alimentacion") ||
    pathname === "/api/configuracion/parametros"
  ) return "catalogs:write";
  if (startsWithPath(pathname, "/api/configuracion/fuentes-externas") || pathname === "/api/configuracion/integraciones") {
    return "integrations:manage";
  }
  if (pathname === "/api/configuracion" || pathname === "/api/configuracion/plan" || pathname === "/api/configuracion/modulos") {
    return "settings:manage";
  }
  if (pathname === "/api/export/token") return "settings:manage";
  if (pathname === "/api/export") return "export:read";
  if (pathname === "/api/asistente/delegacion") return "assistant:manage";
  if (pathname === "/api/billing/checkout" || pathname === "/api/billing/renewal/verify") return "settings:manage";

  if (pathname === "/api/sanidad/bioseguridad") return verb === "DELETE" ? "sanitary:write" : "biosecurity:write";
  if (startsWithPath(pathname, "/api/sanidad") || startsWithPath(pathname, "/api/calendario-sanitario")) return "sanitary:write";

  if (pathname === "/api/produccion/peso/seed" || pathname === "/api/produccion/etapas/seed-defaults") return "catalogs:write";
  if (startsWithPath(pathname, "/api/ubicaciones/sin-asignar")) return "animal:manage";
  if (startsWithPath(pathname, "/api/ubicaciones")) return "animal:manage";
  if (
    startsWithPath(pathname, "/api/produccion/adquisiciones") ||
    startsWithPath(pathname, "/api/produccion/gallinas") ||
    startsWithPath(pathname, "/api/produccion/gallos") ||
    startsWithPath(pathname, "/api/produccion/pollos") ||
    startsWithPath(pathname, "/api/produccion/incubacion") ||
    startsWithPath(pathname, "/api/produccion/reproduccion")
  ) return "animal:manage";
  if (startsWithPath(pathname, "/api/produccion/peso") || pathname === "/api/analisis/pesos") return "animal_metrics:write";
  if (startsWithPath(pathname, "/api/produccion/plan-parvada")) return "planning:write";
  if (startsWithPath(pathname, "/api/produccion/etapas")) return "catalogs:write";
  if (pathname === "/api/operaciones/activos/alinear-catalogo") return ["operations:manage", "catalogs:write", "finance:write"];
  if (pathname === "/api/operaciones/sensores/token") return ["operations:manage", "settings:manage"];
  if (pathname === "/api/operaciones/sensores" && verb === "POST") return "production:write";
  if (startsWithPath(pathname, "/api/operaciones/activos") || startsWithPath(pathname, "/api/operaciones/mantenimiento") || startsWithPath(pathname, "/api/operaciones/kit-campo")) return "operations:manage";
  if (pathname === "/api/operaciones/compostaje") return verb === "DELETE" ? "sanitary:write" : "biosecurity:write";
  if (startsWithPath(pathname, "/api/operaciones/gallinaza") || startsWithPath(pathname, "/api/produccion/gallinaza/ajustes")) return "production:write";
  if (startsWithPath(pathname, "/api/planeacion/calendario") || startsWithPath(pathname, "/api/soberania")) return "planning:write";
  if (pathname === "/api/operaciones/cierre-diario") return "closure:close";
  if (pathname === "/api/dashboard/setup/feeding-review") return "production:write";
  if (pathname === "/api/dashboard/setup/sanitary-review") return "sanitary:write";
  if (pathname === "/api/telegram/vincular") return "integrations:manage";
  if (pathname === "/api/analisis/kpis/config") return "analytics:read";
  if (pathname === "/api/finanzas/prorrateo") return "finance:write";
  if (pathname === "/api/adjuntos") return "production:write";
  // Guardar una mezcla escribe el programa de la etapa: `production:write`, el mismo predicado que la ruta de
  // programas. Mirar un plato no es gestionar producción, por eso la lectura quedó en `inventory:read` arriba.
  if (startsWithPath(pathname, "/api/formulador")) return "production:write";
  if (pathname === "/api/soporte/fallas" && verb !== "POST") return "operations:manage";
  if (startsWithPath(pathname, "/api/produccion")) return "production:write";

  return null;
}

export function hasApiPermission(
  role: string | null | undefined,
  permission: ApiPermission | null,
): boolean {
  if (role == null || !permission) return false;
  if (permission === AUTHENTICATED) return true;
  const allowedPermissions = Array.isArray(permission) ? permission : [permission];
  return allowedPermissions.some((candidate) => canPerformAction(role, candidate));
}

/**
 * Directivos get dashboard metrics and aggregate analysis only. These explicit
 * routes exclude raw records, configuration endpoints, and operational data.
 */
export function canReadApi(role: string | null | undefined, pathname: string): boolean {
  if (!isReadOnlyRole(role)) return true;
  if (pathname === "/api/dashboard" || pathname === "/api/escuela/catalogo" || pathname === "/api/escuela/leccion") return true;
  if (pathname === "/api/finanzas/resumen") return canPerformAction(role, "finance_summary:read");
  if (
    pathname === "/api/analisis/kpis-adopcion" ||
    pathname === "/api/analisis/curvas" ||
    pathname === "/api/analisis/resumen" ||
    startsWithPath(pathname, "/api/analisis/reportes")
  ) return canPerformAction(role, "analytics:read");
  return false;
}
