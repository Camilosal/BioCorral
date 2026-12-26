/**
 * GET /api/formulador/dieta — la calculadora de raciones como servicio.
 *
 * No hay matemática acá: `calcularRacion` ensambla los datos de la granja y `diet-formulator`/`diet-conversion`
 * calculan. Esta capa solo traduce la consulta del usuario a argumentos y rechaza lo que no puede significar
 * nada (especie inexistente, gramos negativos, fecha mal formada), porque un argumento mal formado haría que la
 * pantalla mostrara una mezcla calculada sobre un supuesto que nadie escribió.
 *
 * Los costos viajan como `costoKgTalCual`, `costoKgMateriaSeca`, `costoPorKilogramoMateriaSeca` y
 * `costoKiloProducto`; `withApiHandler` los retira cuando el rol no lee finanzas (ver FINANCE_ONLY_FIELDS en
 * `src/lib/api-handler.ts`), así que un operario ve la mezcla sin los precios de compra.
 */
import { NextRequest, NextResponse } from "next/server";
import { withApiHandler } from "@/lib/api-handler";
import { calcularRacion } from "@/lib/feeding/diet-calculator";
import { NUTRITION_STAGES } from "@/lib/configuration/nutrition-master";
import { isFeedingSpecies, SPECIES_LABELS } from "@/lib/species";

export const dynamic = "force-dynamic";

const FECHA = /^\d{4}-\d{2}-\d{2}$/;

/** `undefined` = no viene; `null` = viene inválido. El handler distingue los dos casos. */
function leerNumero(params: URLSearchParams, clave: string, min: number, max: number): number | null | undefined {
  const crudo = params.get(clave);
  if (crudo === null || crudo.trim() === "") return undefined;
  const valor = Number(crudo);
  return Number.isFinite(valor) && valor >= min && valor <= max ? valor : null;
}

export const GET = withApiHandler(async (req: NextRequest) => {
  const params = new URL(req.url).searchParams;
  const especie = params.get("especie");
  if (!especie) {
    return NextResponse.json({ error: "Di qué especie vas a formular (gallina, pollo, codorniz, pato, conejo, cuy o gallo)." }, { status: 400 });
  }
  if (!isFeedingSpecies(especie)) {
    return NextResponse.json({ error: `«${especie}» no es una especie formulable.` }, { status: 400 });
  }

  const etapa = params.get("etapa");
  if (etapa && !NUTRITION_STAGES.some((s) => s.stageKey === etapa && s.species === especie)) {
    const validas = NUTRITION_STAGES.filter((s) => s.species === especie).map((s) => s.stageKey).join(", ");
    return NextResponse.json({ error: `La ${SPECIES_LABELS[especie].singular} no tiene la etapa «${etapa}». Etapas: ${validas}.` }, { status: 400 });
  }

  const gramos = leerNumero(params, "gramos", 1, 5000);
  if (gramos === null) return NextResponse.json({ error: "La ración diaria debe ser un número entre 1 y 5000 gramos." }, { status: 400 });

  const fresco = leerNumero(params, "fresco", 0, 100);
  if (fresco === null) return NextResponse.json({ error: "El tope de fresco es un porcentaje entre 0 y 100." }, { status: 400 });

  const precio = leerNumero(params, "precio", 1, 100000);
  if (precio === null) return NextResponse.json({ error: "El precio de referencia debe ser un valor entre $1 y $100.000 por kilo." }, { status: 400 });

  const fecha = params.get("fecha");
  if (fecha !== null && fecha !== "" && !FECHA.test(fecha)) {
    return NextResponse.json({ error: "La fecha debe tener el formato AAAA-MM-DD." }, { status: 400 });
  }

  const resultado = await calcularRacion({
    especie,
    stageKey: etapa ?? undefined,
    // El LP trabaja con fracciones; los gramos solo pesan en `gramosPorAnimal` y en el control de ingesta.
    consumoDiarioGTalCual: gramos ?? undefined,
    frescoMaxPct: fresco ?? undefined,
    precioReferenciaKg: precio ?? undefined,
    fecha: fecha || undefined,
    sinReferencia: params.get("sinReferencia") === "1",
  });

  return NextResponse.json(resultado, { headers: { "Cache-Control": "no-store" } });
});
