/**
 * `/api/formulador/dietas/[id]` — retirar una mezcla del historial.
 *
 * `production:write` (lo resuelve `getApiPermission` por prefijo): la activa sigue alimentando mañana hasta que
 * otra la reemplace, así que quitarla es manejar el programa de la etapa, no borrar un apunte.
 */
import { NextRequest, NextResponse } from "next/server";
import { withApiHandler } from "@/lib/api-handler";
import { borrarDieta, ES_UUID, NO_EXISTE } from "@/lib/feeding/saved-diets";

export const dynamic = "force-dynamic";

export const DELETE = withApiHandler(async (
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) => {
  const { id } = await params;
  // `feed_diets.id` es uuid: sin este filtro, un id malformado sería un 500 con el mensaje crudo de Postgres.
  // Para el productor un id imposible y uno que no es suyo son la misma noticia.
  if (!ES_UUID.test(id)) return NextResponse.json(NO_EXISTE, { status: 404 });

  const r = await borrarDieta(id);
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status });
  return new NextResponse(null, { status: 204 });
});
