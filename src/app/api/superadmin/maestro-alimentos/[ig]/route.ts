/**
 * Edición del maestro global de alimentos (`PATCH /api/superadmin/maestro-alimentos/[ig]`).
 *
 * Tres contratos, en este orden y no en otro (spec B0 §4): leer la fila bajo candado → validar el envío con
 * el guard compartido → calcular el diff → escribir la historia por celda → `UPDATE` con el token del cliente
 * en el `WHERE` → invalidar la caché **después** del commit. Todo lo que sabe «qué cambió» vive en
 * `feed-master-editable.ts` (`diffDeCeldas`), que es puro y compartido con la tarea 7; aquí queda la
 * transacción, la firma del curador y el candado.
 */
import { NextRequest, NextResponse } from "next/server";
import { and, eq, sql } from "drizzle-orm";
import { controlDb } from "@/db/control";
import { feedMasterEdits, feedMasterItems } from "@/db/schema";
import { ApiHttpError, safeParseJson, withApiHandler } from "@/lib/api-handler";
import { dbRowToStandardFeedItem, invalidateFeedMasterCache } from "@/lib/feeding/feed-master-repository";
import {
  diffDeCeldas, guardarMaestro, validarEnvioMaestro, type GuardMaestro,
} from "@/lib/feeding/feed-master-editable";

export const dynamic = "force-dynamic";

/** El cuerpo del `PATCH`: `{ patch: {...}, expectedUpdatedAt?: string }`. */
interface EnvioPatch {
  patch?: Record<string, unknown>;
  expectedUpdatedAt?: string;
}

/** Fila devuelta por la ruta: el contrato de granja más lo que solo la pantalla de curación necesita. */
function filaPlataforma(fila: typeof feedMasterItems.$inferSelect) {
  return {
    ...dbRowToStandardFeedItem(fila),
    status: fila.status,
    updatedAt: fila.updatedAt.toISOString(),
  };
}

export const PATCH = withApiHandler(async (
  req: NextRequest,
  { params }: { params: Promise<{ ig: string }> },
) => {
  // El guard es el mismo del alta (plataforma autenticada), y entrega la sesión ya leída: firmar el
  // historial con `user.id` no cuesta una segunda consulta. `GuardMaestro` jura que si `denied` es `null`
  // hay `user`, pero TypeScript no arrastra ese narrowing al closure de la transacción, así que se anota
  // el tipo por escrito en lugar de repetir un cast en cada uso dentro del callback.
  const guard = await guardarMaestro();
  if (guard.denied) return guard.denied;
  const curador = guard.user as NonNullable<GuardMaestro["user"]>;
  const { ig } = await params;
  const body = await safeParseJson(req) as EnvioPatch | null;
  // Mismo predicado que el alta (restricción 3): un arreglo pasaba el `typeof body === "object"` y caía en
  // un error de campo que no era el problema.
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "Solicitud inválida" }, { status: 400 });
  }
  const enviado = (body.patch ?? {}) as Record<string, unknown>;
  const esperado = typeof body.expectedUpdatedAt === "string" && body.expectedUpdatedAt.trim()
    ? body.expectedUpdatedAt.trim()
    : null;

  const resultado = await controlDb.transaction(async (tx) => {
    // Candado de fila: `FOR UPDATE` serializa a dos curadores sobre la misma IG durante la transacción. No
    // es el candado optimista — ese es el `WHERE` de abajo — y por eso quitarlo no rompe el test de 409.
    const [fila] = await tx.select().from(feedMasterItems).where(eq(feedMasterItems.id, ig)).for("update");
    if (!fila) throw new ApiHttpError(404, `No existe la fila ${ig} del maestro.`);

    const { patch, errores } = validarEnvioMaestro(enviado, fila);
    if (Object.keys(errores).length > 0) return { errores, fila };

    // Comprobación en JS, inmune a los microsegundos que `toISOString()` trunca (ver el `WHERE` de abajo).
    if (esperado && new Date(esperado).getTime() !== new Date(fila.updatedAt).getTime()) {
      return { conflicto: true, fila };
    }

    const diff = diffDeCeldas(fila, patch);
    const columnas = Object.keys(diff);
    // Orden del spec §4: leer → diff → historia → UPDATE con `updatedAt` en el `WHERE` → commit. La historia
    // se escribe dentro de la misma transacción que el cambio: si el `UPDATE` revoca, la historia también.
    if (columnas.length > 0) {
      await tx.insert(feedMasterEdits).values(columnas.map((columna) => ({
        masterId: ig,
        columnName: columna,
        valueBefore: diff[columna][0],
        valueAfter: diff[columna][1],
        editedBy: curador.id,
        sourceCited: String(patch.sourceUrl ?? fila.sourceUrl ?? "").trim() || null,
      })));
    }
    const actualizados = columnas.length > 0
      ? await tx.update(feedMasterItems)
          .set({ ...patch, updatedAt: new Date() })
          .where(and(
            eq(feedMasterItems.id, ig),
            // Segundo candado (el primero es el `getTime()` de arriba): la comprobación en JS pasó entre la
            // lectura y este `UPDATE`, así que la comparación se hace en la base sobre el valor que estaba
            // cuando se leyó. Se trunca a milisegundos porque la columna es `timestamp with time zone` con
            // microsegundos reales (medido: una fila sembrada con `now()` quedó en `07:54:22.172349+00`) y el
            // token que expone el `GET` es `toISOString()`, que corta en tres decimales. Un `eq` pelado contra
            // `new Date(esperado)` nunca casaría en esas filas y toda edición legítima devolvería 409.
            esperado
              ? sql`date_trunc('milliseconds', ${feedMasterItems.updatedAt}) = ${new Date(esperado)}`
              : undefined,
          ))
          .returning()
      : [fila];
    if (columnas.length > 0 && actualizados.length === 0) {
      // Doble candado: la comprobación de arriba y la de la base de datos. Si la BD no tocó filas, otro
      // escribió entre la lectura y el UPDATE. La historia insertada se revoca con la transacción.
      const [actual] = await tx.select().from(feedMasterItems).where(eq(feedMasterItems.id, ig));
      return { conflicto: true, fila: actual };
    }
    return { fila: actualizados[0] ?? fila, columnas, antes: fila };
  });

  if (resultado.errores) {
    return NextResponse.json(
      { error: "Revisa los campos marcados.", errores: resultado.errores },
      { status: 400 },
    );
  }
  if (resultado.conflicto) {
    // `withApiHandler` convertiría este texto en 409 por la heurística del mensaje (api-handler.ts:339-341);
    // se lanza explícito para no depender de ella, y `details` lleva el valor actual para que la pantalla
    // muestre el ajeno al lado del intentado.
    throw new ApiHttpError(409, "El registro cambió mientras se editaba.", {
      actualizadoEn: resultado.fila.updatedAt.toISOString(),
    });
  }

  // Después del commit: invalidar antes devolvería la fila vieja con cara de nueva.
  invalidateFeedMasterCache();
  return NextResponse.json({
    ok: true,
    item: filaPlataforma(resultado.fila),
    cambiadas: resultado.columnas ?? [],
    historial: (resultado.columnas ?? []).length,
  });
});
