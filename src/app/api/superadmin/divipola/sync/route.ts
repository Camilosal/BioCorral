import { NextRequest, NextResponse } from "next/server";
import { safeParseJson, withApiHandler } from "@/lib/api-handler";
import { getSessionUser } from "@/lib/auth";
import { forbiddenResponse } from "@/lib/rbac";
import { canManagePlatformTenants } from "@/lib/superadmin-tenants";
import {
  seedDivipolaIfEmpty,
  syncDivipolaFromPayload,
} from "@/lib/divipola-catalog-repository";

export const dynamic = "force-dynamic";

/**
 * POST /api/superadmin/divipola/sync
 * Siembra o actualiza el catálogo DIVIPOLA de municipios desde payload JSON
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

  if (Array.isArray(body.municipalities)) {
    const result = await syncDivipolaFromPayload({
      municipalities: body.municipalities as never[],
    });
    return NextResponse.json({ ok: true, mode: "direct_payload", ...result });
  }

  if (body.mode === "seed_local") {
    const seeded = await seedDivipolaIfEmpty();
    return NextResponse.json({ ok: true, mode: "seed_local", ...seeded });
  }

  return NextResponse.json(
    { error: "Payload requerido: { municipalities? } o { mode: \"seed_local\" }." },
    { status: 400 },
  );
});