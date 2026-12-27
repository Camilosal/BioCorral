/**
 * Edición del maestro global de alimentos (`PATCH /api/superadmin/maestro-alimentos/[ig]`).
 *
 * Los contratos, en este orden y no en otro (spec B0 §4): `aplicarEdicionMaestro` —que es la transacción
 * completa: leer la fila bajo candado → validar con el guard compartido → comprobar el token del cliente →
 * calcular el diff → `UPDATE` con ese token en el `WHERE` → escribir la historia por celda después de que el
 * UPDATE confirme— → invalidar la caché luego del commit → propagar a las bodegas solo si el diff no fue
 * vacío. La transacción se fue a `feed-master-editable.ts` cuando la curación en masa necesitó el mismo
 * camino: dejarla acá habría sido dos copias del candado y la historia, y el historial auditable pasaría a
 * depender de que las dos copias sigan parecidas. Aquí quedan el guard de sesión, la forma del cuerpo, el 409
 * con `actualizadoEn`, la propagación y el JSON.
 */
import { NextRequest, NextResponse } from "next/server";
import { ApiHttpError, safeParseJson, withApiHandler } from "@/lib/api-handler";
import { dbRowToStandardFeedItem, filaPlataforma, invalidateFeedMasterCache } from "@/lib/feeding/feed-master-repository";
import { propagarCambioAlMaestro } from "@/lib/feeding/feed-master-propagation";
import {
  aplicarEdicionMaestro, ConflictoMaestro, guardarMaestro,
  type EdicionAplicada, type GuardMaestro,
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

  let resultado: EdicionAplicada;
  try {
    resultado = await aplicarEdicionMaestro({ ig, enviado, esperado, curadorId: curador.id });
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
