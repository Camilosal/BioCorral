/**
 * POST /api/public/racion/guardar — el visitante sin cuenta guarda su mezcla y recibe un enlace.
 *
 * No pasa por `withApiHandler`: no hay sesión que consultar, y la protección es la de la calculadora pública —
 * límite por IP dentro de la ruta y un payload que no trae bodega. Cinco enlaces por hora por IP: lo que hace
 * alguien que prueba y compara, no lo que hace un lote de scrapers.
 */
import { NextRequest, NextResponse } from "next/server";
import { getClientIp, rateLimitResponse } from "@/lib/rate-limit";
import { crearBorrador } from "@/lib/feeding/ration-drafts";

export const dynamic = "force-dynamic";

const MAX_CONSULTA = 4000;

export async function POST(req: NextRequest) {
  const limitado = await rateLimitResponse(req, {
    namespace: "public-racion-draft",
    windowMs: 60 * 60_000,
    maxAttempts: 5,
    message: "Guardaste muchas mezclas seguidas. Espera una hora antes de guardar otra.",
  });
  if (limitado) return limitado;

  try {
    const body = await req.json().catch(() => null) as { consulta?: unknown; nombre?: unknown } | null;
    const consulta = typeof body?.consulta === "string" ? body.consulta.trim() : "";
    // El `check` de la tabla tope el nombre en 120 y el `varchar` tronaría antes: se recorta acá, no se rechaza,
    // porque el nombre es una etiqueta del visitante y no un dato de cálculo.
    const nombre = typeof body?.nombre === "string" && body.nombre.trim() ? body.nombre.trim().slice(0, 120) : null;
    if (consulta.length === 0 || consulta.length > MAX_CONSULTA) {
      return NextResponse.json({ error: "Falta la consulta de la calculadora." }, { status: 400 });
    }

    const r = await crearBorrador({ consulta, nombre, ip: getClientIp(req) });
    if (!r.ok) return NextResponse.json({ error: r.error }, { status: 400 });
    return NextResponse.json(r, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json(
      { error: "No pudimos guardar tu mezcla. Intenta de nuevo en unos minutos." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
