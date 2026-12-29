/**
 * Cuántas bodegas tienen comprada una fila del maestro, para el diálogo de baja lógica.
 *
 * Se cuenta **antes** de retirar: después daría 0 y el diálogo confirmaría a ciegas.
 *
 * Exige `guardarMaestro()` porque recorre todas las granjas; sin ese guard, cualquier propietario —que sí tiene
 * `settings:manage`— leería cuántas bodegas tienen las demás. El recorrido va por `controlDb` porque `farms`
 * fuerza RLS y desde el contexto de una granja solo devuelve su propia fila. El conteo de bodegas, en cambio, sí
 * se hace dentro de cada contexto de granja: el rol de plataforma no tiene SELECT sobre `feed_inventory`.
 */
import { count, eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { controlDb } from "@/db/control";
import { feedInventory, farms } from "@/db/schema";
import { DEFAULT_FARM_ID, runWithFarmContext } from "@/db/tenant-context";
import { withApiHandler } from "@/lib/api-handler";
import { guardarMaestro } from "@/lib/feeding/feed-master-editable";

export const dynamic = "force-dynamic";

/** Mismo predicado de forma que el CHECK de `feed_master_items.id`: `hola` no puede casar con ninguna fila. */
const IG_OK = /^IG-\d{3}$/;

export const GET = withApiHandler(async (req: NextRequest) => {
  const ig = req.nextUrl.searchParams.get("ig");
  const guard = await guardarMaestro();
  if (guard.denied) return guard.denied;
  if (ig === null || !IG_OK.test(ig)) {
    return NextResponse.json({ error: "El identificador del maestro no tiene la forma IG-###." }, { status: 400 });
  }
  const registradas = await controlDb.select({ id: farms.id }).from(farms);
  const farmIds = [...new Set([DEFAULT_FARM_ID, ...registradas.map((f) => f.id)])];
  let bodegas = 0;
  let granjas = 0;
  for (const farmId of farmIds) {
    const [fila] = await runWithFarmContext(farmId, async () =>
      db.select({ n: count() }).from(feedInventory).where(eq(feedInventory.standardCatalogId, ig)));
    const valor = Number(fila?.n ?? 0);
    if (valor > 0) granjas += 1;
    bodegas += valor;
  }
  return NextResponse.json({ medicion: { bodegas, granjas } });
});
