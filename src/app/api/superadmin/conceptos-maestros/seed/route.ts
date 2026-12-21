import { NextResponse } from "next/server";
import { withApiHandler } from "@/lib/api-handler";
import { canManagePlatformTenants } from "@/lib/superadmin-tenants";
import { getSessionUser } from "@/lib/auth";
import { controlDb } from "@/db/control";
import { seedFinanceMasters } from "@/lib/finance/concepts-db";

export const dynamic = "force-dynamic";

/**
 * POST /api/superadmin/conceptos-maestros/seed
 * Re-ejecuta el volcado idempotente del maestro hardcodeado a BD (filas farm_id NULL)
 * y retorna el summary de filas nuevas por tipo. Corre en el pool de control
 * (controlDb / gallinero_control_role): el pool de tenant exige contexto de granja y
 * sus policies RLS (mig 0048) no permiten escribir filas del maestro.
 */
export const POST = withApiHandler(async () => {
  const user = await getSessionUser();
  if (!canManagePlatformTenants(user)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }

  const summary = await seedFinanceMasters(controlDb);
  return NextResponse.json({ ok: true, ...summary });
});