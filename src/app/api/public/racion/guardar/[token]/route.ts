/**
 * GET /api/public/racion/guardar/[token] — leer el enlace que se mandó a uno mismo.
 *
 * Público a propósito: el enlace ES la credencial. Se lee por hash del token y se limita por IP, y 404 y 410
 * responden con el mismo cuerpo para que una respuesta distinta no sirva para enumerar tokens vivos.
 */
import { NextRequest, NextResponse } from "next/server";
import { rateLimitResponse } from "@/lib/rate-limit";
import { leerBorrador } from "@/lib/feeding/ration-drafts";

export const dynamic = "force-dynamic";

const NO_DISPONIBLE = { error: "Ese enlace de mezcla no está disponible." };

export async function GET(req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const limitado = await rateLimitResponse(req, {
    namespace: "public-racion-draft",
    windowMs: 60 * 60_000,
    maxAttempts: 30,
    message: "Consultaste muchos enlaces seguidos. Espera una hora.",
  });
  if (limitado) return limitado;

  const { token } = await params;
  const r = await leerBorrador(token);
  if (!r.ok) return NextResponse.json(NO_DISPONIBLE, { status: r.status, headers: { "Cache-Control": "no-store" } });
  return NextResponse.json(r.borrador, { headers: { "Cache-Control": "no-store" } });
}
