/**
 * GET /api/public/racion — la calculadora de raciones abierta a quien no tiene cuenta.
 *
 * Devuelve el subconjunto de `calcularRacion` que tiene sentido sin granja: la mezcla y su costo al precio que
 * el visitante declara. No pasa por `withApiHandler` porque no hay sesión que consultar, así que la protección
 * es otra: límite por IP y un DTO que se arma campo por campo en `public-ration.ts` (los nutrientes del
 * maestro y los precios de bodega nunca llegan a entrar en la respuesta).
 */
import { NextRequest, NextResponse } from "next/server";
import { rateLimitResponse } from "@/lib/rate-limit";
import { leerConsultaRacion } from "@/lib/feeding/diet-query";
import { idsDelMaestro } from "@/lib/feeding/feed-master-repository";
import { argsPublicosDesde, calcularRacionPublica } from "@/lib/feeding/public-ration";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const rateLimited = await rateLimitResponse(req, {
    namespace: "public-racion",
    windowMs: 15 * 60 * 1000,
    maxAttempts: 60,
    message: "Demasiadas raciones calculadas desde aquí en pocos minutos. Espera un rato e inténtalo de nuevo.",
  });
  if (rateLimited) return rateLimited;

  try {
    // Con `idsDelMaestro` el validador rechaza los códigos que no existen en el maestro; sin la lista, IG-999
    // pasaría por formato válido y la despensa prometería filas que nadie puede marcar.
    const leida = leerConsultaRacion(new URL(req.url).searchParams, {
      precioObligatorio: true,
      idsDelMaestro: await idsDelMaestro(),
    });
    if (!leida.ok) {
      return NextResponse.json({ error: leida.mensaje }, { status: 400, headers: { "Cache-Control": "no-store" } });
    }

    const resultado = await calcularRacionPublica(argsPublicosDesde(leida.consulta));
    return NextResponse.json(resultado, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json(
      { error: "No pudimos calcular la ración. Intenta de nuevo en unos minutos." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
