/**
 * GET /api/formulador/dieta — la calculadora de raciones como servicio.
 *
 * No hay matemática acá: `calcularRacion` ensambla los datos de la granja y `diet-formulator`/`diet-conversion`
 * calculan. La lectura de la consulta la comparte con la ruta pública en `diet-query.ts`, porque las dos
 * calculadoras formulan con el mismo motor y deben rechazar lo mismo (especie inexistente, gramos negativos,
 * fecha mal formada): un argumento mal formado haría que la pantalla mostrara una mezcla calculada sobre un
 * supuesto que nadie escribió.
 *
 * Los costos viajan como `costoKgTalCual`, `costoKgMateriaSeca`, `costoPorKilogramoMateriaSeca` y
 * `costoKiloProducto`; `withApiHandler` los retira cuando el rol no lee finanzas (ver FINANCE_ONLY_FIELDS en
 * `src/lib/api-handler.ts`), así que un operario ve la mezcla sin los precios de compra.
 */
import { NextRequest, NextResponse } from "next/server";
import { withApiHandler } from "@/lib/api-handler";
import { calcularRacion } from "@/lib/feeding/diet-calculator";
import { leerConsultaRacion } from "@/lib/feeding/diet-query";

export const dynamic = "force-dynamic";

export const GET = withApiHandler(async (req: NextRequest) => {
  const leida = leerConsultaRacion(new URL(req.url).searchParams, { precioObligatorio: false });
  if (!leida.ok) {
    return NextResponse.json({ error: leida.mensaje }, { status: 400 });
  }
  const consulta = leida.consulta;

  const resultado = await calcularRacion({
    especie: consulta.especie,
    stageKey: consulta.stageKey,
    // El LP trabaja con fracciones; los gramos solo pesan en `gramosPorAnimal` y en el control de ingesta.
    consumoDiarioGTalCual: consulta.gramos,
    frescoMaxPct: consulta.fresco,
    precioReferenciaKg: consulta.precio,
    // Lo que la granja cría y no tiene registro en bodega: sin este precio se valoraría como si hubiera que comprarlo.
    precioFincaKg: consulta.finca,
    fecha: consulta.fecha,
    sinReferencia: consulta.sinReferencia,
  });

  return NextResponse.json(resultado, { headers: { "Cache-Control": "no-store" } });
});
