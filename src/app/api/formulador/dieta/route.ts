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
import { explorarOpciones, type RespuestaFormulador } from "@/lib/feeding/diet-options";
import { idsDelMaestro } from "@/lib/feeding/feed-master-repository";
import { leerConsultaRacion } from "@/lib/feeding/diet-query";

export const dynamic = "force-dynamic";

export const GET = withApiHandler(async (req: NextRequest) => {
  // Con `idsDelMaestro` el validador rechaza los códigos que no existen en el maestro; sin la lista, la
  // despensa prometería filas que nadie puede marcar.
  const leida = leerConsultaRacion(new URL(req.url).searchParams, {
    precioObligatorio: false,
    idsDelMaestro: await idsDelMaestro(),
  });
  if (!leida.ok) {
    return NextResponse.json({ error: leida.mensaje }, { status: 400 });
  }
  const consulta = leida.consulta;

  const base = {
    especie: consulta.especie,
    stageKey: consulta.stageKey,
    // El LP trabaja con fracciones; los gramos solo pesan en `gramosPorAnimal` y en el control de ingesta.
    consumoDiarioGTalCual: consulta.gramos,
    frescoMaxPct: consulta.fresco,
    // Tope de lo criado en la finca —seco o fresco—, declarado por la granja. No es el de fresco: ver `diet-query.ts`.
    fincaMaxPct: consulta.tope,
    // Marca explícita de origen, fila por fila. Sin ella el motor deduce, y la deducción se equivoca cuando el
    // forraje se compra en la plaza o el maíz se cría acá.
    producidos: consulta.producidos,
    comprados: consulta.comprados,
    precioReferenciaKg: consulta.precio,
    // Lo que la granja cría y no tiene registro en bodega: sin este precio se valoraría como si hubiera que comprarlo.
    precioFincaKg: consulta.finca,
    // Precio fila por fila escrito en la pantalla («Mis alimentos»): entra al objetivo del LP, no solo a la etiqueta.
    precioKgPorId: consulta.precios,
    fecha: consulta.fecha,
    sinReferencia: consulta.sinReferencia,
    // Lo que el productor tiene o quiere usar: sin esto, todas las filas formulables son candidatas.
    disponibles: consulta.disponibles,
    estacionales: consulta.estacionales,
    // «Quitar» de la mezcla: filas sacadas del pool a propósito, con la respuesta en `descartes`.
    excluidos: consulta.excluidos,
  };

  const resultado = await calcularRacion(base);

  // La capa de opciones es perezosa (`opciones=1`) y re-resuelve el mismo motor con otra restricción. Los
  // costos de cada variante viajan con las mismas claves que el perfil, así que el redactor por rol ya los
  // retira para quien no lee finanzas sin tocar `FINANCE_ONLY_FIELDS`.
  const opciones = consulta.opciones
    ? await explorarOpciones({
      base,
      mezcla: resultado.formulacion.lineas.map(({ ig, nombre }) => ({ ig, nombre })),
    })
    : [];

  const cuerpo: RespuestaFormulador = { ...resultado, opciones };
  return NextResponse.json(cuerpo, { headers: { "Cache-Control": "no-store" } });
});
