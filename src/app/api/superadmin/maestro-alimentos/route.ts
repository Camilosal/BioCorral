import { NextRequest, NextResponse } from "next/server";
import { asc, sql } from "drizzle-orm";
import { controlDb } from "@/db/control";
import { feedMasterItems } from "@/db/schema";
import { safeParseJson, withApiHandler } from "@/lib/api-handler";
import { dbRowToStandardFeedItem, invalidateFeedMasterCache } from "@/lib/feeding/feed-master-repository";
import { guardarMaestro, siguienteIdMaestro, validarEnvioMaestro } from "@/lib/feeding/feed-master-editable";

export const dynamic = "force-dynamic";

export const GET = withApiHandler(async () => {
  const { denied } = await guardarMaestro();
  if (denied) return denied;
  // Lee la tabla directa, no el snapshot: el snapshot filtra status='published' y la pantalla de
  // curación tiene que poder re-activar una fila retirada.
  const rows = await controlDb.select().from(feedMasterItems).orderBy(asc(feedMasterItems.id));
  return NextResponse.json({
    items: rows.map((row) => ({
      ...dbRowToStandardFeedItem(row),
      // `StandardFeedItem` tampoco trae `status` (es el contrato de granja, donde una retirada no existe):
      // sin él la pantalla no puede distinguir published de retirada ni re-activar la fila.
      status: row.status,
      // El token del candado optimista. `StandardFeedItem` NO tiene `updatedAt` (es el contrato de granja,
      // 126 filas consumidas por catálogo y validaciones) y no se le añade: la ruta de plataforma, que es la
      // única que edita, es la que lo expone. Sin este campo la pantalla no tiene qué devolver en
      // `expectedUpdatedAt` y el candado de la tarea 4 queda decorativo.
      updatedAt: row.updatedAt.toISOString(),
    })),
  });
});

export const POST = withApiHandler(async (req: NextRequest) => {
  const { denied } = await guardarMaestro();
  if (denied) return denied;
  const body = await safeParseJson(req);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "Solicitud inválida" }, { status: 400 });
  }
  if (body.id !== undefined) {
    return NextResponse.json(
      { error: "El identificador IG lo asigna el servidor; no se envía en el alta." },
      { status: 400 },
    );
  }
  // `status` y `rowRole` los fija esta ruta más abajo, así que un select que el formulario de alta manda
  // vacío no debe rebotar contra `OBLIGATORIAS` por una columna que el servidor pisa de todos modos. En el
  // `PATCH` (tarea 4) no se recorta nada: ahí `status` sí es editable, porque retirar y reactivar es curación.
  const envio: Record<string, unknown> = { ...body };
  delete envio.status;
  delete envio.rowRole;
  const { patch, errores } = validarEnvioMaestro(envio, null);
  if (Object.keys(errores).length > 0) {
    return NextResponse.json({ error: "Revisa los campos marcados.", errores }, { status: 400 });
  }
  const nombre = String(patch.name ?? "").trim();
  const grupo = String(patch.group ?? "").trim();
  if (!nombre) return NextResponse.json({ errores: { name: "El nombre es obligatorio." } }, { status: 400 });
  if (!grupo) return NextResponse.json({ errores: { group: "El grupo es obligatorio." } }, { status: 400 });

  // El siguiente IG se calcula DENTRO de la transacción y bajo LOCK: dos altas concurrentes que leyeran el
  // máximo por fuera elegirían el mismo id y la segunda reventaría contra la PRIMARY KEY.
  //
  // `EXCLUSIVE`, no `SHARE`: medido con dos sesiones concurrentes, SHARE MODE deja que ambas tomen el candado
  // (SHARE es compatible con SHARE) y luego el INSERT de cada una pide ROW EXCLUSIVE, que choca con el SHARE
  // de la otra → `deadlock detected` (40P01) y una de las dos altas muere rebotada. Con EXCLUSIVE la segunda
  // espera en el LOCK: cuatro altas simultáneas repartieron IG-127, 128, 129 y 130 sin errores. EXCLUSIVE sí
  // bloquea escrituras y deja pasar las lecturas (`ACCESS SHARE`), que es lo que quiere un catálogo curado
  // por una persona a la vez.
  const resultado = await controlDb.transaction(async (tx) => {
    await tx.execute(sql.raw("LOCK TABLE feed_master_items IN EXCLUSIVE MODE"));
    const nuevo = await siguienteIdMaestro(tx);
    if (!nuevo) return { agotado: true as const, insertada: null };
    // `name` y `group` van explícitos porque son las dos NOT NULL que el alta exige arriba; el resto del
    // patch ya pasó por la whitelist y por `validarCelda`, que devuelve para cada columna un valor del
    // tipo que la columna almacena (numeric como texto con dos decimales, date como AAAA-MM-DD).
    const valores: typeof feedMasterItems.$inferInsert = {
      ...(patch as Partial<typeof feedMasterItems.$inferInsert>),
      id: nuevo,
      name: nombre,
      group: grupo,
      status: "published",
      rowRole: "alimento",
      updatedAt: new Date(),
    };
    const [insertada] = await tx.insert(feedMasterItems).values(valores).returning();
    return { agotado: false as const, insertada };
  });
  if (resultado.agotado) {
    return NextResponse.json({
      error: "El maestro llegó a la IG-999: la numeración de tres dígitos está agotada y hay que ampliarla "
        + "en una migración antes de dar de alta otra fila.",
    }, { status: 409 });
  }
  const fila = resultado.insertada;
  if (!fila) return NextResponse.json({ error: "No se pudo crear la fila." }, { status: 500 });

  invalidateFeedMasterCache();
  return NextResponse.json({
    ok: true,
    id: fila.id,
    // Mismo cuerpo que el `GET`: la pantalla reusa la fila para pintar el alta sin recargar la lista.
    item: { ...dbRowToStandardFeedItem(fila), status: fila.status, updatedAt: fila.updatedAt.toISOString() },
  }, { status: 201 });
});
