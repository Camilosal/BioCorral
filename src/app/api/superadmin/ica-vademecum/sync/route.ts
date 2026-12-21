import { NextRequest, NextResponse } from "next/server";
import { safeParseJson, withApiHandler } from "@/lib/api-handler";
import { getSessionUser } from "@/lib/auth";
import { forbiddenResponse } from "@/lib/rbac";
import { canManagePlatformTenants } from "@/lib/superadmin-tenants";
import {
  seedIcaVademecumIfEmpty,
  syncIcaVademecumFromPayload,
} from "@/lib/ica-vademecum-repository";

export const dynamic = "force-dynamic";

/**
 * POST /api/superadmin/ica-vademecum/sync
 * Siembra o actualiza el vademécum ICA y el boletín epidemiológico desde payload JSON
 * (solo Super-Administración de la plataforma).
 */
export const POST = withApiHandler(async (req: NextRequest) => {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  }
  if (!canManagePlatformTenants(user)) {
    return forbiddenResponse("Acceso exclusivo para Super-Administración de la plataforma Iwagé.");
  }

  const body = (await safeParseJson(req).catch(() => ({}))) as Record<string, unknown>;

  if (Array.isArray(body.items) || Array.isArray(body.alerts)) {
    const result = await syncIcaVademecumFromPayload({
      items: body.items as never[],
      alerts: body.alerts as never[],
    });
    return NextResponse.json({ ok: true, mode: "direct_payload", ...result });
  }

  if (body.mode === "seed_local") {
    const seeded = await seedIcaVademecumIfEmpty();
    return NextResponse.json({ ok: true, mode: "seed_local", ...seeded });
  }

  return NextResponse.json(
    { error: "Payload requerido: { items?, alerts? } o { mode: \"seed_local\" }." },
    { status: 400 },
  );
});