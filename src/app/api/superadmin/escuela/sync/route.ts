import { NextRequest, NextResponse } from "next/server";
import { safeParseJson, withApiHandler } from "@/lib/api-handler";
import { getSessionUser } from "@/lib/auth";
import { forbiddenResponse } from "@/lib/rbac";
import { canManagePlatformTenants } from "@/lib/superadmin-tenants";
import {
  seedSchoolCatalogIfEmpty,
  syncSchoolCatalogFromPayload,
  type RemoteCatalogPayload,
} from "@/lib/school-catalog-repository";

export const dynamic = "force-dynamic";

/**
 * POST /api/superadmin/escuela/sync
 * Sincroniza los 14 módulos y microlecciones publicadas desde Formación (`GET /api/public/biocorral/catalogo`)
 * o desde payload JSON explícito (solo superadmin de la plataforma).
 */
export const POST = withApiHandler(async (req: NextRequest) => {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  }
  if (!canManagePlatformTenants(user)) {
    return forbiddenResponse("Acceso exclusivo para Super-Administración de la plataforma Iwagé.");
  }

  const body = await safeParseJson(req).catch(() => ({}));
  if (body && Array.isArray((body as RemoteCatalogPayload).microlessons)) {
    const result = await syncSchoolCatalogFromPayload(body as RemoteCatalogPayload);
    return NextResponse.json({
      ok: true,
      mode: "direct_payload",
      ...result,
    });
  }

  const mode = typeof (body as Record<string, unknown>)?.mode === "string"
    ? String((body as Record<string, unknown>).mode)
    : "remote";

  if (mode === "seed_local") {
    const seeded = await seedSchoolCatalogIfEmpty();
    return NextResponse.json({
      ok: true,
      mode: "seed_local",
      ...seeded,
    });
  }

  const baseUrl = (process.env.FORMACION_API_URL || "http://formacion_app:80").replace(/\/+$/, "");
  const upstreamRes = await fetch(`${baseUrl}/api/public/biocorral/catalogo`, {
    method: "GET",
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(8000),
  });
  const parsed = (await upstreamRes.json().catch(() => null)) as
    | (RemoteCatalogPayload & { ok?: boolean; catalogVersion?: string; source?: string })
    | null;

  if (!upstreamRes.ok || !parsed?.ok || !Array.isArray(parsed.modules) || !Array.isArray(parsed.microlessons)) {
    return NextResponse.json(
      { ok: false, error: `No se pudo leer catálogo desde Formación (HTTP ${upstreamRes.status}).` },
      { status: 502 },
    );
  }

  const syncRes = await syncSchoolCatalogFromPayload(parsed);
  return NextResponse.json({
    ok: true,
    mode: "remote_formacion",
    upstreamSource: parsed.source || null,
    catalogVersion: parsed.catalogVersion || null,
    ...syncRes,
  });
});
