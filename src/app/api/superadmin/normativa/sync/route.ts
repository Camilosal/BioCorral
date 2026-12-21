import { NextRequest, NextResponse } from "next/server";
import { safeParseJson, withApiHandler } from "@/lib/api-handler";
import { getSessionUser } from "@/lib/auth";
import { forbiddenResponse } from "@/lib/rbac";
import { canManagePlatformTenants } from "@/lib/superadmin-tenants";
import {
  seedNormativeCatalogIfEmpty,
  syncNormativeCatalogFromPayload,
} from "@/lib/normative-catalog-repository";

export const dynamic = "force-dynamic";

/**
 * POST /api/superadmin/normativa/sync
 * Siembra o actualiza el catálogo normativo desde payload JSON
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

  if (Array.isArray(body.items)) {
    const result = await syncNormativeCatalogFromPayload({
      items: body.items as never[],
    });
    return NextResponse.json({ ok: true, mode: "direct_payload", ...result });
  }

  if (body.mode === "seed_local") {
    const seeded = await seedNormativeCatalogIfEmpty();
    return NextResponse.json({ ok: true, mode: "seed_local", ...seeded });
  }

  return NextResponse.json(
    { error: "Payload requerido: { items? } o { mode: \"seed_local\" }." },
    { status: 400 },
  );
});