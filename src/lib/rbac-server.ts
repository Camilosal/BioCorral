import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { canManagePlatformTenants } from "@/lib/superadmin-tenants";
import { canPerformAction, forbiddenResponse, type RbacPermission } from "@/lib/rbac";

export async function requirePermission(
  permission: RbacPermission | RbacPermission[],
  message?: string,
): Promise<NextResponse | null> {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  }
  const allowed = Array.isArray(permission) ? permission : [permission];
  if (!allowed.some((candidate) => canPerformAction(user.role, candidate))) {
    return forbiddenResponse(message);
  }
  return null;
}

/**
 * Gate de curaduría de referencia compartida (patrón de /api/superadmin/conceptos-maestros).
 *
 * Se necesita además del RBAC de granja: `catalogs:write` lo tiene el propietario de cualquier
 * tenant, y aquí lo que se edita es una tabla GLOBAL sin farm_id que leen todas las granjas.
 * Devuelve la respuesta de rechazo o null si la sesión es de plataforma.
 */
export async function requirePlatformCurator(
  message = "Lo cura la plataforma: es referencia compartida por todas las granjas",
): Promise<NextResponse | null> {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  }
  if (!canManagePlatformTenants(user)) {
    return forbiddenResponse(message);
  }
  return null;
}
