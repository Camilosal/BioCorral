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
import { calcularRacionPublica } from "@/lib/feeding/public-ration";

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

    const resultado = await calcularRacionPublica({
      especie: leida.consulta.especie,
      stageKey: leida.consulta.stageKey,
      consumoDiarioGTalCual: leida.consulta.gramos,
      frescoMaxPct: leida.consulta.fresco,
      // Tope de lo criado acá, seco o fresco. Va aparte del de fresco: el forraje limita el agua, este limita la finca.
      fincaMaxPct: leida.consulta.tope,
      producidos: leida.consulta.producidos,
      comprados: leida.consulta.comprados,
      // Obligatorio en esta ruta: sin él no hay costo que calcular, y el validador ya lo rechazó.
      precioReferenciaKg: leida.consulta.precio!,
      // Opcional: lo que el visitante cría. Sin él, el forraje se valora al precio del saco y no entra.
      precioFincaKg: leida.consulta.finca,
      // Opcional: lo que le cuesta un alimento concreto, fila por fila. Entra al optimador, no solo a la etiqueta.
      precioKgPorId: leida.consulta.precios,
      disponibles: leida.consulta.disponibles,
      estacionales: leida.consulta.estacionales,
      // «Quitar» de la mezcla: filas que el visitante saca del plato antes de optimar.
      excluidos: leida.consulta.excluidos,
      opciones: leida.consulta.opciones,
    });
    return NextResponse.json(resultado, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json(
      { error: "No pudimos calcular la ración. Intenta de nuevo en unos minutos." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
