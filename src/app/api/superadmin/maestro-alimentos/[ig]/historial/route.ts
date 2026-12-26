/**
 * Historia curada de una fila del maestro: `GET /api/superadmin/maestro-alimentos/[ig]/historial`.
 *
 * La pantalla ya tenía el lector escrito (tarea 5): `MaestroAlimentosTable.tsx:736-743` exige
 * `Array.isArray(json.cambios)` y pasa cada elemento por `normalizarCambio` (`:667`), que lee **solo** nombres
 * camel — `columnName`, `valueBefore`, `valueAfter`, `createdAt`, `curator`. Una lectura cruda por SQL devolvería
 * snake_case y la ficha pintaría `(campo): vacío → vacío` sin curator ni fecha; por eso se selecciona con drizzle
 * sobre las columnas tipadas y no con `sql.raw`.
 *
 * Va protegido con `guardarMaestro()`, no solo con RBAC: `feed_master_edits` es una tabla global sin `farm_id`
 * que dice quién cambió qué número, y `settings:manage` lo tiene el propietario de cualquier granja. El prefijo
 * `/api/superadmin/maestro-alimentos` (`api-rbac.ts:99` y `:211`, ambos con `startsWithPath`) ya cubre esta ruta
 * sin editar el archivo — eso, y no asumirlo, es lo que ancla el test.
 */
import { desc, eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { controlDb } from "@/db/control";
import { feedMasterEdits, feedMasterItems, users } from "@/db/schema";
import { withApiHandler } from "@/lib/api-handler";
import { guardarMaestro } from "@/lib/feeding/feed-master-editable";

export const dynamic = "force-dynamic";

/** Techo del panel: la historia completa queda en la tabla, la ficha muestra los cambios más recientes. */
const LIMITE = 50;

export const GET = withApiHandler(async (
  _req: NextRequest,
  { params }: { params: Promise<{ ig: string }> },
) => {
  const guard = await guardarMaestro();
  if (guard.denied) return guard.denied;
  const { ig } = await params;
  // Forma antes de consultar: `feed_master_items.id` tiene CHECK `^IG-[0-9]{3}$`, así que otra cosa es un id
  // imposible y no «una fila sin historia».
  if (!/^IG-\d{3}$/.test(ig)) {
    return NextResponse.json({ error: `Identificador de maestro inválido: ${ig}` }, { status: 404 });
  }

  // `users` por `LEFT JOIN` y no `INNER`: `feed_master_edits.edited_by` no tiene FK a propósito (un alta sin
  // usuario, o un usuario borrado, no puede borrar la historia de quién curó un número). Sin el izquierdo, esa
  // fila perdería su cambio en la pantalla.
  const cambios = await controlDb
    .select({
      columnName: feedMasterEdits.columnName,
      valueBefore: feedMasterEdits.valueBefore,
      valueAfter: feedMasterEdits.valueAfter,
      createdAt: feedMasterEdits.createdAt,
      curator: users.name,
      sourceCited: feedMasterEdits.sourceCited,
    })
    .from(feedMasterEdits)
    .leftJoin(users, eq(users.id, feedMasterEdits.editedBy))
    .where(eq(feedMasterEdits.masterId, ig))
    .orderBy(desc(feedMasterEdits.createdAt))
    .limit(LIMITE);

  if (cambios.length === 0) {
    // Distinguir «sin historia» de «esa fila no existe»: la primera es estado vacío legítimo de la ficha, la
    // segunda es un id mal escrito y la pantalla debe decir que no puede leer, no que no hay cambios.
    const [existe] = await controlDb.select({ id: feedMasterItems.id })
      .from(feedMasterItems).where(eq(feedMasterItems.id, ig)).limit(1);
    if (!existe) return NextResponse.json({ error: `No existe la fila ${ig} del maestro.` }, { status: 404 });
  }
  return NextResponse.json({ cambios });
});
