/**
 * Edición del maestro global de alimentos (`PATCH /api/superadmin/maestro-alimentos/[ig]`).
 *
 * Los contratos, en este orden y no en otro (spec B0 §4): leer la fila bajo candado → validar el envío con el
 * guard compartido → comprobar el token del cliente → calcular el diff → `UPDATE` con ese token en el `WHERE`
 * → escribir la historia por celda **después** de que el UPDATE confirme que tocó la fila → invalidar la caché
 * luego del commit → propagar a las bodegas solo si el diff no fue vacío. Todo lo que sabe «qué cambió» vive en
 * `feed-master-editable.ts` (`diffDeCeldas`), que es puro y compartido con la tarea 7; aquí queda la
 * transacción, la firma del curador y el candado.
 */
import { NextRequest, NextResponse } from "next/server";
import { and, eq, sql } from "drizzle-orm";
import { controlDb } from "@/db/control";
import { feedMasterEdits, feedMasterItems } from "@/db/schema";
import { ApiHttpError, safeParseJson, withApiHandler } from "@/lib/api-handler";
import { dbRowToStandardFeedItem, filaPlataforma, invalidateFeedMasterCache } from "@/lib/feeding/feed-master-repository";
import { propagarCambioAlMaestro } from "@/lib/feeding/feed-master-propagation";
import {
  diffDeCeldas, guardarMaestro, validarEnvioMaestro, type GuardMaestro,
} from "@/lib/feeding/feed-master-editable";

export const dynamic = "force-dynamic";

/**
 * El cuerpo del `PATCH`: `{ patch: {...}, expectedUpdatedAt?: string }`. Las dos claves vienen de un cliente
 * que puede mandar cualquier JSON, así que se declaran `unknown` y se estilizan abajo en vez de prometer la
 * forma que la ruta esperaría.
 */
interface EnvioPatch {
  patch?: unknown;
  expectedUpdatedAt?: unknown;
}

type FilaMaestroBD = typeof feedMasterItems.$inferSelect;

/**
 * Conflicto de candado. Sale como excepción y no como valor devuelto porque **volver** (`return`) desde el
 * callback de `controlDb.transaction` COMMITEA: medido en `gallinero_ci`, la rama que devolvía
 * `{ conflicto: true }` dejaba persistida la fila de `feed_master_edits` describiendo un cambio que nunca
 * ocurrió, y `/historial` (tarea 8) mostraría cambios fantasma. Lo único que revoca aquí es lanzar. Llevar la
 * fila dentro del error evita una tercera lectura para armar el `actualizadoEn` del 409.
 */
class ConflictoMaestro extends Error {
  constructor(readonly fila: FilaMaestroBD) {
    super("conflicto");
  }
}

/**
 * `patch` admite un objeto de celdas, `null` o que no venga; nada más. Un arreglo cuenta como inválido: el
 * `typeof === "object"` pelado lo aceptaba, y el guard recorre `CAMPOS_EDITABLES` con `campo in body`, que
 * sobre una cadena o un número es `TypeError` → 500 con texto interno del runtime (medido:
 * `{patch:"dryMatterPct=1"}` devolvía `Cannot use 'in' operator to search for 'dryMatterPct' in …`). Un error
 * de cliente no puede ser 5xx ni puede describir cómo funciona el motor.
 */
function esObjetoDeCeldas(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === "object" && valor !== null && !Array.isArray(valor);
}

/**
 * Salida de la transacción. `errores` solo viene del rechazo del guard — rama que aún no ha escrito nada, por
 * eso devolver ahí es seguro y conserva el 400 —; `columnas` solo viene de una edición o de un no-op. Ya no
 * existe camino de conflicto por `return`: los dos lanzan.
 *
 * `antes` es la fila tal como se leyó bajo `FOR UPDATE`, **antes** del `UPDATE`. La propagación (tarea 7) lo
 * necesita: su candado 2 contrasta el número de bodega contra el valor que el maestro tenía antes del cambio,
 * y sin la fila previa habría que leer el maestro una tercera vez — ya fuera de la transacción, con otra
 * edición posible en medio.
 */
interface ResultadoEdicion {
  fila: FilaMaestroBD;
  antes: FilaMaestroBD;
  errores?: Record<string, string>;
  columnas?: string[];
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
  // El `patch` se filtra aquí, antes de tocar el guard, y con el mismo literal del cuerpo: lo no-objeto es un
  // envío corrupto (400) y lo vacío (`null`, ausente) es «no mandó celdas», que sigue siendo un no-op 200.
  if (body.patch !== null && body.patch !== undefined && !esObjetoDeCeldas(body.patch)) {
    return NextResponse.json({ error: "Solicitud inválida" }, { status: 400 });
  }
  const enviado = esObjetoDeCeldas(body.patch) ? body.patch : {};
  const esperado = typeof body.expectedUpdatedAt === "string" && body.expectedUpdatedAt.trim()
    ? body.expectedUpdatedAt.trim()
    : null;

  let resultado: ResultadoEdicion;
  try {
    resultado = await controlDb.transaction(async (tx) => {
      // Candado de fila: `FOR UPDATE` serializa a dos curadores sobre la misma IG durante la transacción. No
      // es el candado optimista — ese es el `WHERE` de abajo — y por eso quitarlo no rompe el test de 409.
      const [fila] = await tx.select().from(feedMasterItems).where(eq(feedMasterItems.id, ig)).for("update");
      if (!fila) throw new ApiHttpError(404, `No existe la fila ${ig} del maestro.`);

      const { patch, errores } = validarEnvioMaestro(enviado, fila);
      if (Object.keys(errores).length > 0) return { errores, fila, antes: fila };

      // Comprobación en JS, inmune a los microsegundos que `toISOString()` trunca (ver el `WHERE` de abajo).
      if (esperado && new Date(esperado).getTime() !== new Date(fila.updatedAt).getTime()) {
        throw new ConflictoMaestro(fila);
      }

      const diff = diffDeCeldas(fila, patch);
      const columnas = Object.keys(diff);
      // Nada cambió: no hay UPDATE ni historia, y tampoco se mueve `updated_at`, que es lo que hace que este
      // envío sea reenviable. El candado ya se cobró arriba, así que un token viejo sigue siendo 409 aquí.
      if (columnas.length === 0) return { fila, antes: fila, columnas };

      const actualizados = await tx.update(feedMasterItems)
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
        .returning();
      if (actualizados.length === 0) {
        // La base de datos no tocó filas: otro escribió entre la lectura y el UPDATE. Se relée para devolver
        // el valor vigente, y si la fila ya no está (la borraron) es 404, no el `TypeError` de leer
        // `updatedAt` de `undefined` más abajo.
        const [actual] = await tx.select().from(feedMasterItems).where(eq(feedMasterItems.id, ig));
        if (!actual) throw new ApiHttpError(404, `No existe la fila ${ig} del maestro.`);
        throw new ConflictoMaestro(actual);
      }
      // Orden del spec §4 con la dependencia volteada: la historia se escribe cuando el UPDATE **confirmó**
      // que tocó la fila, no antes. Sigue dentro de la misma transacción, así que o se commitean el cambio y
      // su historia juntos, o no se commitea ninguno; lo que ya no puede pasar es quedar historia sin
      // cambio, que era el efecto de insertarla antes y devolver en la rama de conflicto.
      await tx.insert(feedMasterEdits).values(columnas.map((columna) => ({
        masterId: ig,
        columnName: columna,
        valueBefore: diff[columna][0],
        valueAfter: diff[columna][1],
        editedBy: curador.id,
        // Presencia de clave, no coalescencia: borrar la cita manda `null`, y un `?? fila.sourceUrl` escribiría
        // en cada fila de historia la URL que el curador acaba de eliminar.
        sourceCited: String(("sourceUrl" in patch ? patch.sourceUrl : fila.sourceUrl) ?? "").trim() || null,
      })));
      return { fila: actualizados[0], antes: fila, columnas };
    });
  } catch (e) {
    if (e instanceof ConflictoMaestro) {
      // `withApiHandler` convertiría este texto en 409 por la heurística del mensaje (api-handler.ts:339-341);
      // se lanza explícito para no depender de ella, y `details` lleva el valor actual para que la pantalla
      // muestre el ajeno al lado del intentado.
      throw new ApiHttpError(409, "El registro cambió mientras se editaba.", {
        actualizadoEn: e.fila.updatedAt.toISOString(),
      });
    }
    throw e;
  }

  if (resultado.errores) {
    return NextResponse.json(
      { error: "Revisa los campos marcados.", errores: resultado.errores },
      { status: 400 },
    );
  }

  // Después del commit: invalidar antes devolvería la fila vieja con cara de nueva.
  invalidateFeedMasterCache();
  const cambiadas = resultado.columnas ?? [];
  const cuerpo: Record<string, unknown> = {
    ok: true,
    item: filaPlataforma(resultado.fila),
    cambiadas,
    historial: cambiadas.length,
  };
  // Sin diff no hay nada que propagar: el reenvío de la pantalla (un no-op reintentable) no puede generar
  // avisos ni tocar bodegas. Anidado y no en la raíz, porque `cambiadas` ya cuenta celdas del maestro y
  // mezclar planos haría que `propagadas` se leyera como «celdas cambiadas».
  if (cambiadas.length > 0) {
    cuerpo.propagacion = await propagarCambioAlMaestro({
      ig,
      columnas: cambiadas,
      // `dbRowToStandardFeedItem`, no el catálogo cacheado: `getFeedMasterSnapshot` filtra `status='published'`
      // y una fila recién retirada es justamente la que hay que saber propagar.
      itemAntes: dbRowToStandardFeedItem(resultado.antes),
      itemDespues: dbRowToStandardFeedItem(resultado.fila),
      retirado: cambiadas.includes("status") && resultado.fila.status === "retirada",
      noUsar: cambiadas.includes("sanitaryStatus") && resultado.fila.sanitaryStatus === "NO USAR",
    });
  }
  return NextResponse.json(cuerpo);
});
