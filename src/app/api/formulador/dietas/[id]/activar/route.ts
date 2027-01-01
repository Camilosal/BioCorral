/**
 * `/api/formulador/dietas/[id]/activar` — volver a servir una mezcla ya guardada.
 *
 * Reaplica la instantánea de `feed_diet_items` y reemplaza el programa de la etapa: no recalcula, que es la
 * diferencia entre reactivar el plato que el productor eligió y servirle otro con el precio de hoy
 * (docs/plan-dietas-guardadas.md §4.4).
 */
import { NextRequest, NextResponse } from "next/server";
import { withApiHandler } from "@/lib/api-handler";
import { activarDieta, ES_UUID, NO_EXISTE } from "@/lib/feeding/saved-diets";

export const dynamic = "force-dynamic";

export const POST = withApiHandler(async (
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) => {
  const { id } = await params;
  if (!ES_UUID.test(id)) return NextResponse.json(NO_EXISTE, { status: 404 });

  const r = await activarDieta(id);
  return NextResponse.json(r, { status: r.ok ? 200 : r.status });
});
