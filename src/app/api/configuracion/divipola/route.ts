import { NextResponse } from "next/server";
import { withApiHandler } from "@/lib/api-handler";
import { getSessionUser } from "@/lib/auth";
import { getDivipolaSnapshot } from "@/lib/divipola-catalog-repository";

export const dynamic = "force-dynamic";

/** GET /api/configuracion/divipola — snapshot del catálogo DIVIPOLA (BD con fallback semilla). */
export const GET = withApiHandler(async () => {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  const snapshot = await getDivipolaSnapshot();
  return NextResponse.json({ ok: true, ...snapshot });
});