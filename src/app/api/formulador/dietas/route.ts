/**
 * `/api/formulador/dietas` — las mezclas guardadas de la finca: `POST` guarda y activa, `GET` lista.
 *
 * Guardar la mezcla elegida y activarla como programa de su etapa.
 *
 * El cuerpo trae la consulta, no las filas: `guardarYActivar` recalcula y por eso el plato guardado es el que
 * el motor puede servir, no el que el navegador dice que vio (docs/plan-dietas-guardadas.md §4.1). El permiso
 * lo decide `getApiPermission` por prefijo —no un argumento del envoltorio—: escribir el programa de la etapa
 * es `production:write`.
 */
import { NextRequest, NextResponse } from "next/server";
import { safeParseJson, withApiHandler } from "@/lib/api-handler";
import { ES_UUID, guardarYActivar, listarDietas, parsearPlato } from "@/lib/feeding/saved-diets";

export const dynamic = "force-dynamic";

export const POST = withApiHandler(async (req: NextRequest) => {
  const plato = parsearPlato(await safeParseJson(req));
  if (!plato.ok) return NextResponse.json({ error: plato.error }, { status: 400 });

  const resultado = await guardarYActivar(plato.input);
  if (!resultado.ok) return NextResponse.json(resultado, { status: resultado.status });
  return NextResponse.json(resultado, { status: 201 });
});

/**
 * GET /api/formulador/dietas — las mezclas de la finca (o de una etapa) con el día desde el que cobran.
 *
 * Lee `inventory:read`, el mismo predicado que el resto del formulador: quien gestiona alimento consulta qué se
 * está dando. El dinero lo retira el envoltorio para quien no lee finanzas (`FINANCE_ONLY_FIELDS`).
 */
export const GET = withApiHandler(async (req: NextRequest) => {
  const p = new URL(req.url).searchParams;
  const lote = p.get("lote");
  if (lote !== null && !ES_UUID.test(lote)) {
    return NextResponse.json({ error: "`lote` debe ser un identificador válido." }, { status: 400 });
  }
  const cuerpo = await listarDietas({ stageKey: p.get("etapa") ?? undefined, loteId: lote ?? undefined });
  return NextResponse.json(cuerpo, { headers: { "Cache-Control": "no-store" } });
});
