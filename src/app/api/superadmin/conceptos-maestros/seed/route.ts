import { NextResponse } from "next/server";
import { withApiHandler } from "@/lib/api-handler";
import { canManagePlatformTenants } from "@/lib/superadmin-tenants";
import { getSessionUser } from "@/lib/auth";
import { runWithoutFarmContext } from "@/db/tenant-context";
import { seedFinanceMasters } from "@/lib/finance/concepts-db";

export const dynamic = "force-dynamic";

/**
 * POST /api/superadmin/conceptos-maestros/seed
 * Re-ejecuta el volcado idempotente del maestro hardcodeado a BD (filas farm_id NULL)
 * y retorna el summary de filas nuevas por tipo. Corre sin contexto de granja: las
 * filas del maestro las escribe el rol de conexión de la plataforma, no el tenant.
 */
export const POST = withApiHandler(async () => {
  const user = await getSessionUser();
  if (!canManagePlatformTenants(user)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }

  const summary = await runWithoutFarmContext(() => seedFinanceMasters());
  return NextResponse.json({ ok: true, ...summary });
});