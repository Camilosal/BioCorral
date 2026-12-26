/**
 * Avisos del maestro a la granja y medición del impacto de una baja (spec B0 §6, tarea 8).
 *
 * Tres ramas con permisos distintos, y la diferencia no es cosmética:
 *
 * - `GET` pelado y `POST` (acuse) los llama **la granja** desde `/inicio`, así que corren con el contexto de
 *   granja que `withApiHandler` ya instaló (`api-handler.ts:393`) y con la política `tenant_isolation_policy`
 *   de `feed_master_notices`. Aquí no hay guard de plataforma: ponérselo mataría el acuse.
 * - `GET ?medir=<IG>` recorre todas las granjas para contar bodegas, así que exige `guardarMaestro()`. Sin ese
 *   guard, cualquier propietario —que sí tiene `settings:manage`, medido en `tests/feed-master-write-route.test.ts:623`—
 *   leería cuántas bodegas tienen las demás granjas.
 *
 * El recorrido de granjas va por `controlDb` y no por `db`: `farms` tiene RLS forzado y la política del rol de
 * granja es `id = app.current_farm_id`, así que desde el contexto de una sesión `db.select().from(farms)`
 * devuelve **una** fila (medido con `SET ROLE gallinero_tenant_role` sobre `gallinero_ci`: 0 sin contexto, 1 con
 * contexto). En CI ese bug no se ve porque el rol del pool es superusuario y salta RLS; en producción —dos
 * granjas— el curador leería «1 bodega en 1 granja» y daría de baja creyendo que no hubo impacto. El recuento
 * de bodegas, en cambio, sí tiene que hacerse **dentro** de cada contexto de granja: medido
 * `has_table_privilege('gallinero_control_role', 'feed_inventory', 'SELECT')` = `false`.
 */
import { and, count, desc, eq, isNull } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { controlDb } from "@/db/control";
import { feedInventory, feedMasterNotices, farms } from "@/db/schema";
import { DEFAULT_FARM_ID, runWithFarmContext } from "@/db/tenant-context";
import { safeParseJson, withApiHandler } from "@/lib/api-handler";
import { guardarMaestro } from "@/lib/feeding/feed-master-editable";

export const dynamic = "force-dynamic";

/** Mismo predicado de forma que el CHECK de `feed_master_items.id`: `hola` no puede casar con ninguna fila. */
const IG_OK = /^IG-\d{3}$/;

/** `feed_master_notices.id` es uuid: sin este filtro, un `?id=abc` es 22P02 de Postgres → 500 con texto interno. */
const UUID_OK = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const GET = withApiHandler(async (req: NextRequest) => {
  const medir = req.nextUrl.searchParams.get("medir");
  if (medir !== null) {
    const guard = await guardarMaestro();
    if (guard.denied) return guard.denied;
    // Formato antes de abrir 132 contextos: un `?medir=hola` no casa con ninguna fila, y devolver
    // `{bodegas: 0, granjas: 0}` sería un «sin impacto» falso en el diálogo que decide la baja.
    if (!IG_OK.test(medir)) {
      return NextResponse.json({ error: "El identificador del maestro no tiene la forma IG-###." }, { status: 400 });
    }
    // Medición pedida ANTES de confirmar la baja (spec §6): contar después de retirar daría 0 y mentiría.
    const registradas = await controlDb.select({ id: farms.id }).from(farms);
    const farmIds = [...new Set([DEFAULT_FARM_ID, ...registradas.map((f) => f.id)])];
    let bodegas = 0;
    let granjas = 0;
    for (const farmId of farmIds) {
      const [fila] = await runWithFarmContext(farmId, async () =>
        db.select({ n: count() }).from(feedInventory).where(eq(feedInventory.standardCatalogId, medir)));
      const valor = Number(fila?.n ?? 0);
      if (valor > 0) granjas += 1;
      bodegas += valor;
    }
    return NextResponse.json({ medicion: { bodegas, granjas } });
  }

  // Solo pendientes, del más nuevo al más viejo: `/inicio` es una pantalla de arranque, no un archivo histórico.
  const avisos = await db.select().from(feedMasterNotices)
    .where(isNull(feedMasterNotices.ackAt))
    .orderBy(desc(feedMasterNotices.createdAt))
    .limit(20);
  return NextResponse.json({ avisos });
});

export const POST = withApiHandler(async (req: NextRequest) => {
  const body = await safeParseJson(req) as { id?: unknown } | null;
  const id = typeof body?.id === "string" ? body.id.trim() : "";
  if (!UUID_OK.test(id)) {
    return NextResponse.json({ error: "El identificador del aviso no es válido." }, { status: 400 });
  }
  // `isNull(ackAt)` en el WHERE es el candado: dos clics (o dos dispositivos) sobre el mismo aviso y el segundo
  // no encuentra fila que actualizar → 404, y la fila sigue intacta con su `ack_at` original. No se borra:
  // el registro de cuándo la granja se enteró es parte de la auditoría.
  const [fila] = await db.update(feedMasterNotices)
    .set({ ackAt: new Date() })
    .where(and(eq(feedMasterNotices.id, id), isNull(feedMasterNotices.ackAt)))
    .returning({ id: feedMasterNotices.id });
  if (!fila) return NextResponse.json({ error: "Aviso no encontrado o ya acusado" }, { status: 404 });
  return NextResponse.json({ ok: true });
});
