/**
 * POST /api/formulador/dietas — guardar la mezcla elegida y activarla como programa de su etapa.
 *
 * El cuerpo trae la consulta, no las filas: `guardarYActivar` recalcula y por eso el plato guardado es el que
 * el motor puede servir, no el que el navegador dice que vio (docs/plan-dietas-guardadas.md §4.1). El permiso
 * lo decide `getApiPermission` por prefijo —no un argumento del envoltorio—: escribir el programa de la etapa
 * es `production:write`.
 */
import { NextRequest, NextResponse } from "next/server";
import { safeParseJson, withApiHandler } from "@/lib/api-handler";
import { guardarYActivar, parsearPlato } from "@/lib/feeding/saved-diets";

export const dynamic = "force-dynamic";

export const POST = withApiHandler(async (req: NextRequest) => {
  const plato = parsearPlato(await safeParseJson(req));
  if (!plato.ok) return NextResponse.json({ error: plato.error }, { status: 400 });

  const resultado = await guardarYActivar(plato.input);
  if (!resultado.ok) return NextResponse.json(resultado, { status: resultado.status });
  return NextResponse.json(resultado, { status: 201 });
});
