/**
 * Curación escrita del maestro de alimentos: la whitelist de columnas editables, la validación de celda y
 * el guard de plataforma que comparten `GET`, `POST` y `PATCH` de `/api/superadmin/maestro-alimentos`.
 * Vive fuera de `route.ts` para que la pantalla (tarea 5) y los tests validen contra el mismo código sin
 * construir un `NextRequest`.
 */
import { NextResponse } from "next/server";
import { and, eq, sql } from "drizzle-orm";
import { controlDb } from "@/db/control";
import { feedMasterEdits, feedMasterItems } from "@/db/schema";
import { ApiHttpError } from "@/lib/api-handler";
import { getSessionUser } from "@/lib/auth";
import { canManagePlatformTenants } from "@/lib/superadmin-tenants";
import { parseOptionalNutrientDecimal, parseOptionalPercent } from "@/lib/feeding/ration";
import { normalizeFeedImageUrl, round2 } from "@/lib/feeding/standard-feed-catalog";
import { esVocabulario } from "@/lib/feeding/feed-master-vocab";
// La declaración de las columnas curables vive en un módulo sin servidor (`feed-master-fields.ts`) para que la
// pantalla de curación —que es `"use client"`— arme su envío con LA MISMA lista que valida este guard, en vez
// de una copia que se pudre el día que la whitelist crece. Se reexporta acá para que las rutas y las pruebas
// ya escritas sigan importando de este módulo.
import {
  CAMPOS_EDITABLES, CELDA_NUTRICIONAL, CLAVE_DE_FUENTE, CAMPOS_NUMERICOS, FORMA_JSON, LIMITE_TEXTO,
  OBLIGATORIAS, VOCABULARIOS, type CampoEditable,
} from "@/lib/feeding/feed-master-fields";
export {
  CAMPOS_EDITABLES, CELDA_NUTRICIONAL, CLAVE_DE_FUENTE, CAMPOS_NUMERICOS, FORMA_JSON, LIMITE_TEXTO,
  OBLIGATORIAS, VOCABULARIOS, type CampoEditable,
} from "@/lib/feeding/feed-master-fields";

/** Fila completa, tal como la devuelve el driver: lo que lee y escribe `aplicarEdicionMaestro`. */
export type FilaMaestroBD = typeof feedMasterItems.$inferSelect;

/**
 * Fila completa del maestro. Exportado porque la pantalla (tarea 5) y los tests arman un `filaActual` con las
 * columnas que les interesan: `diffDeCeldas` solo lee claves presentes, así que una fila parcial es válida por
 * contrato y no hay que fingir el registro entero con un cast.
 */
export type FilaMaestro = Omit<Partial<typeof feedMasterItems.$inferSelect>, "fieldSources"> & {
  // `jsonb` llega del driver como objeto **o** como la cadena cruda que se sembró (`'{}'::jsonb` escrito por
  // SQL directo). Ninguna llamada a `diffDeCeldas` puede prometer una sola de las dos formas, así que el
  // contrato acepta ambas y `valorComparable` las colapsa con `normalizarFuentesPorCampo`.
  fieldSources?: unknown;
};

// Las nueve columnas que `parseOptionalPercent` acota a 0-100. No es `CAMPOS_NUMERICOS` (las diez):
// `energyKcalKgDm` también es `numeric` pero su techo es 9000 y va por `parseOptionalNutrientDecimal`.
const NUMERICOS_PERCENT = new Set<string>([
  "dryMatterPct", "crudeProteinDmPct", "calciumDmPct", "availablePhosphorusDmPct", "totalPhosphorusDmPct",
  "lysineDigDmPct", "metCysDigDmPct", "fatDmPct", "crudeFiberDmPct",
]);
const TEXTILES = new Set<string>(CAMPOS_EDITABLES.filter((c) => !NUMERICOS_PERCENT.has(c) && !VOCABULARIOS[c]
  && !["energyKcalKgDm", "fieldSources", "targetSpeciesJson", "regionalNamesJson",
      "compositionReviewedAt"].includes(c)));

/**
 * Cita de la fuente: la interfaz la convierte en `<a href>`, así que admite solo esquemas que un navegador
 * pueda seguir (medido: las 126 filas sembradas de `source_url` son http/https). No comparte regla con
 * `imageUrl` porque las formas legítimas de una imagen del maestro son otras y ya tienen validador propio.
 */
const URL_DE_CITA = new Set<string>(["sourceUrl"]);

/** Lo que el maestro no puede rechazar: una celda que una bodega aceptaría. */
function validarCelda(campo: string, valor: unknown): { value: unknown } | { error: string } {
  if (NUMERICOS_PERCENT.has(campo) || campo === "energyKcalKgDm") {
    // «Sin dato» y «cero» no son lo mismo en una ración: `ration.ts` deriva proteína completa solo si la
    // celda existe, así que un `0.00` sembrado por error se lee como «analizado, sin proteína» (y en la
    // tarea 4 genera historia `86.30 → 0.00` más aviso a bodegas). Los helpers de la casa consideran vacío
    // solo `""`, y `Number("  ") === 0`, `Number([]) === 0`, `Number(true) === 1`: sin este filtro un
    // espacio en el input se almacenaba como cero legítimo.
    if (typeof valor !== "string" && typeof valor !== "number" && valor !== null && valor !== undefined) {
      return { error: "Debe ser un número." };
    }
    const numero = typeof valor === "string" ? valor.trim() : valor;
    if (campo === "energyKcalKgDm") {
      // Mismo helper y mismo tope que la ruta de bodegas (api/produccion/alimentacion/route.ts:42-60).
      return parseOptionalNutrientDecimal(numero, "Energía metabolizable (kcal/kg MS)", { max: 9000 });
    }
    const etiqueta = `${campo} (%)`;
    return campo === "dryMatterPct"
      ? parseOptionalPercent(numero, etiqueta, { positive: true })
      : parseOptionalPercent(numero, etiqueta);
  }
  const vocabulario = VOCABULARIOS[campo as CampoEditable];
  if (vocabulario) {
    // El envío de tipo equivocado no es «celda vacía»: tratarlo como vacío borra dato curado con historia
    // firmada. `null`, `undefined` y `""` siguen siendo «limpiar» porque ese es el contrato del modal
    // (ronda 3, ancla 3).
    if (valor !== null && valor !== undefined && typeof valor !== "string") {
      return { error: `Debe ser un valor del vocabulario o quedar vacío.` };
    }
    const texto = typeof valor === "string" ? valor.trim() : "";
    if (texto === "") {
      if (OBLIGATORIAS.has(campo)) return { error: "No puede quedar vacío: la columna es obligatoria." };
      return { value: null };
    }
    if (esVocabulario(vocabulario, texto)) return { value: texto };
    return { error: `Valor desconocido "${texto}". Permitidos: ${vocabulario.join(", ")}.` };
  }
  if (campo === "compositionReviewedAt") {
    const texto = typeof valor === "string" ? valor.trim() : "";
    if (texto === "") return { value: null };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(texto)) return { error: "La fecha de consulta debe ser AAAA-MM-DD." };
    // Sin «hoy» implícito: quien cura declara la fecha en que consultó. La forma no basta — `2026-02-31`
    // tiene la máscara correcta y Postgres la rechaza con `22007` dentro de la transacción (500 medido).
    const [anio, mes, dia] = texto.split("-").map(Number);
    // `Date.UTC` remapea los años 00-99 a 1900-1999, así que para ellos la comprobación de abajo siempre
    // casa y el mensaje sería mentira. La máscara exige cuatro dígitos; esto exige que el año lo sea.
    if (anio < 1000) return { error: "El año de consulta debe ser un año real (AAAA)." };
    const calendarizada = new Date(Date.UTC(anio, mes - 1, dia));
    return calendarizada.getUTCFullYear() === anio && calendarizada.getUTCMonth() === mes - 1
      && calendarizada.getUTCDate() === dia
      ? { value: texto }
      : { error: `El día ${dia} del mes ${mes} de ${anio} no existe en el calendario.` };
  }
  const forma = FORMA_JSON[campo as CampoEditable];
  if (forma) {
    if (valor === undefined || valor === null || valor === "") return { value: null };
    let dato = valor;
    if (typeof dato === "string") {
      try {
        dato = JSON.parse(dato);
      } catch {
        return { error: "No es JSON válido." };
      }
    }
    const esObjeto = typeof dato === "object" && dato !== null && !Array.isArray(dato);
    if (forma === "objeto" ? !esObjeto : !Array.isArray(dato)) {
      return { error: `Se espera ${forma === "objeto" ? 'un objeto {"clave": "cita"}' : "un arreglo de textos"}."` };
    }
    // `["Gallina", 5, {}]` es un arreglo y se almacenaba tal cual: la lectura lo contiene
    // (`normalizeFeedSpeciesList`), así que el daño no es un 500 sino un maestro con tipos mezclados que
    // cada consumidor tendría que defenderse de leer. Las claves de `fieldSources` son texto→cita.
    const elementos = esObjeto ? Object.values(dato as Record<string, unknown>) : (dato as unknown[]);
    if (!elementos.every((v) => typeof v === "string")) {
      return { error: esObjeto ? "Cada cita debe ser texto." : "Cada elemento debe ser texto." };
    }
    return { value: dato };
  }
  // `imageUrl` no tiene regla propia: la casa ya tiene `normalizeFeedImageUrl`, que es la puerta de la
  // lectura del catálogo (`standard-feed-catalog.ts:231`, dentro de `dbRowToStandardFeedItem`, o sea la que
  // alimenta el `GET` de esta misma ruta) y la de la escritura de bodega
  // (`api/produccion/alimentacion/route.ts:179`). Acepta preset local `/images/…`, adjunto
  // `/api/adjuntos?id=…`, `http(s)` y data URI acotado. Medido: las 126 filas del maestro guardan ruta
  // relativa; un regex propio más estrecho devolvería 400 en toda edición de la tarea 4 sobre un campo que
  // el curador no tocó, y dejaría a la plataforma con menos capacidad de curación que la bodega.
  if (campo === "imageUrl") return normalizeFeedImageUrl(valor);
  if (URL_DE_CITA.has(campo)) {
    if (valor === undefined || valor === null || valor === "") return { value: null };
    if (typeof valor !== "string") return { error: "Debe ser texto." };
    const texto = valor.trim();
    return texto === "" || /^https?:\/\/\S+$/i.test(texto)
      ? { value: texto === "" ? null : texto }
      : { error: "La fuente debe empezar por http:// o https://." };
  }
  if (TEXTILES.has(campo)) {
    if (valor === undefined || valor === null || valor === "") {
      if (OBLIGATORIAS.has(campo)) return { error: "No puede quedar vacío: la columna es obligatoria." };
      return { value: null };
    }
    if (typeof valor !== "string") return { error: "Debe ser texto." };
    const texto = valor.trim();
    const limite = LIMITE_TEXTO[campo];
    if (limite && texto.length > limite) return { error: `Máximo ${limite} caracteres.` };
    if (!texto && OBLIGATORIAS.has(campo)) return { error: "No puede quedar vacío: la columna es obligatoria." };
    return { value: texto };
  }
  return { value: valor };
}

function rebanadaJson(valor: unknown): unknown {
  if (valor === undefined || valor === null) return null;
  if (typeof valor === "string") return valor.trim() ? valor : null;
  return valor;
}

/**
 * Regla de decencia, no de bondad: una fila puede existir sin fuente; una celda curada no. Se cumple solo
 * si las tres piezas están y nombran **esa** columna: `field_sources[clave]`, `source_url` y
 * `composition_reviewed_at`. No basta con que la fila tenga fuente genérica, porque entonces una cita de
 * proteína taparía un fósforo inventado.
 */
function fuenteCubre(campo: string, fusion: Record<string, unknown>): boolean {
  const clave = CLAVE_DE_FUENTE[campo as (typeof CELDA_NUTRICIONAL)[number]];
  const fuentes = fusion.fieldSources;
  const porCampo = fuentes && typeof fuentes === "object"
    ? String((fuentes as Record<string, unknown>)[clave] ?? "").trim()
    : "";
  return Boolean(porCampo)
    && Boolean(String(fusion.sourceUrl ?? "").trim())
    && Boolean(fusion.compositionReviewedAt);
}

/**
 * «Sin fuentes por campo» tiene una sola representación: NULL. Se aplica a **los dos lados** de la
 * comparación, no solo al valor entrante — medido en `gallinero_ci`, 37 filas del maestro tienen
 * `field_sources = '{}'::jsonb` y 38 NULL, las dos representaciones conviven en el dato sembrado. Si el diff
 * de la tarea 4 compara en crudo, un `PATCH` que reenvíe una de esas 37 filas sin tocar nada produce
 * `{} → NULL`, inserta una fila en `feed_master_edits` que nadie provocó y activa el aviso a bodegas: el
 * mismo daño que la normalización quería evitar, cambiado de dirección. Las dos listas jsonb no colapsan
 * igual: son NOT NULL con default `[]`, así que su vacío legítimo es el arreglo vacío.
 */
export function normalizarFuentesPorCampo(valor: unknown): Record<string, string> | null {
  const dato = typeof valor === "string" ? (() => {
    try {
      return JSON.parse(valor) as unknown;
    } catch {
      return null;
    }
  })() : rebanadaJson(valor);
  if (typeof dato !== "object" || dato === null || Array.isArray(dato)) return null;
  return Object.keys(dato).length === 0 ? null : dato as Record<string, string>;
}

export interface ResultadoValidacion {
  patch: Record<string, unknown>;
  errores: Record<string, string>;
}

/**
 * Filtra a la whitelist, valida y contrasta la fuente. Las columnas fuera de la lista se **ignoran** (el
 * formulario no manda todo), no se rechazan. `filaActual` es `null` en el alta.
 */
export function validarEnvioMaestro(
  body: Record<string, unknown>,
  filaActual: FilaMaestro | null,
): ResultadoValidacion {
  const errores: Record<string, string> = {};
  const patch: Record<string, unknown> = {};
  const permitidos = new Set<string>(CAMPOS_EDITABLES);

  for (const campo of permitidos) {
    if (!(campo in body)) continue;
    const resultado = validarCelda(campo, body[campo]);
    if ("error" in resultado) {
      errores[campo] = resultado.error;
      continue;
    }
    patch[campo] = resultado.value;
  }

  // JSON de texto a valor almacenable en jsonb.
  if ("fieldSources" in patch) patch.fieldSources = normalizarFuentesPorCampo(patch.fieldSources);
  for (const campo of ["targetSpeciesJson", "regionalNamesJson"] as const) {
    if (!(campo in patch)) continue;
    // La columna es jsonb con default `[]`: borrar la marca no deja la celda en NULL, la deja vacía.
    const valor = rebanadaJson(patch[campo]);
    patch[campo] = valor === null ? [] : valor;
  }

  if (Object.keys(errores).length > 0) return { patch: {}, errores };

  for (const campo of CELDA_NUTRICIONAL) {
    if (!(campo in patch)) continue;
    const nuevo = patch[campo];
    if (nuevo === null || nuevo === undefined) continue; // vaciar siempre es legítimo
    const previo = filaActual ? (filaActual as unknown as Record<string, string | null>)[campo] : null;
    if (previo !== null && previo !== undefined && String(previo).trim() !== "") continue; // no nació acá
    const fusion: Record<string, unknown> = {
      ...(filaActual ? (filaActual as unknown as Record<string, unknown>) : {}),
      ...patch,
    };
    if (!fuenteCubre(campo, fusion)) {
      errores[campo] = `Sin fuente para ${CLAVE_DE_FUENTE[campo]}: completa «Fuente por campo» con la cita `
        + `de esta columna, más la URL de la fuente y la fecha de consulta.`;
    }
  }

  return Object.keys(errores).length > 0 ? { patch: {}, errores } : { patch, errores: {} };
}

/**
 * `IG-` + (máximo numérico + 1) con tres dígitos, o `null` si el maestro ya no cabe en el CHECK
 * `feed_master_items_id_check` (`^IG-[0-9]{3}$`, medido: con la IG-999 viva el alta devolvía 500 con
 * `23514` al intentar `IG-1000`). Recibe el ejecutor de la transacción: calcularlo con `controlDb` por
 * fuera dejaría el alta expuesta a dos lecturas simultáneas del mismo máximo.
 */
export async function siguienteIdMaestro(
  ejecutor: Pick<typeof controlDb, "execute"> = controlDb,
): Promise<string | null> {
  const res = await ejecutor.execute(sql.raw(
    `SELECT max(substr(id, 4)::int) AS n FROM feed_master_items WHERE id ~ '^IG-[0-9]{3}$'`,
  ));
  const max = Number((res as unknown as { rows: Array<{ n: number | string }> }).rows[0]?.n ?? 0) || 0;
  return max >= 999 ? null : `IG-${String(max + 1).padStart(3, "0")}`;
}


/**
 * Comparación estable para el diff, en la forma canónica con la que cada celda se escribe y se pinta: número
 * con dos decimales, jsonb con claves ordenadas, texto recortado, ausencia como `null`. Es la misma regla con
 * la que se fijó la procedencia en A, de ahí que redondee con el `round2` del catálogo y no con una copia.
 */
function valorComparable(campo: string, valor: unknown): string | null {
  // `fieldSources` no se compara en crudo: su forma canónica vive en `normalizarFuentesPorCampo` y hay que
  // aplicarla a los **dos** lados. Medido: 37 filas del maestro guardan `'{}'::jsonb` y 38 NULL, así que sin
  // esto cada `PATCH` sobre esas 37 contaría un diff `{} → NULL` que nadie escribió — historia falsa y aviso
  // a bodegas (tarea 7), el daño que la normalización entrante quería evitar, cambiado de dirección. El
  // `JSON.stringify` con claves ordenadas se conserva para las fuentes reales: jsonb no garantiza el orden.
  if (campo === "fieldSources") {
    const fuentes = normalizarFuentesPorCampo(valor);
    return fuentes === null ? null : JSON.stringify(fuentes, Object.keys(fuentes).sort());
  }
  if (valor === null || valor === undefined || String(valor).trim() === "") return null;
  if (valor instanceof Date) return valor.toISOString();
  if (typeof valor === "object") return JSON.stringify(valor, Object.keys(valor as object).sort());
  if (CAMPOS_NUMERICOS.has(campo) || typeof valor === "number") {
    const n = Number(valor);
    return Number.isFinite(n) ? round2(n).toFixed(2) : null;
  }
  return String(valor).trim();
}

/**
 * `Record<campo, [antes, después]>` de lo que realmente cambia, en valores comparables (y almacenable como
 * `text` en `feed_master_edits`). Es pura y es el contrato que consume la tarea 7 para decidir qué columnas
 * propagar a las bodegas: si aquí entra una celda que no cambió, allá se avisa por nada.
 */
export function diffDeCeldas(
  filaActual: FilaMaestro,
  patch: Record<string, unknown>,
): Record<string, [string | null, string | null]> {
  const diff: Record<string, [string | null, string | null]> = {};
  for (const [campo, nuevo] of Object.entries(patch)) {
    const previo = (filaActual as unknown as Record<string, unknown>)[campo];
    const antes = valorComparable(campo, previo);
    const despues = valorComparable(campo, nuevo);
    if (antes === despues) continue;
    diff[campo] = [antes, despues];
  }
  return diff;
}

type Sesión = Awaited<ReturnType<typeof getSessionUser>>;
export type GuardMaestro = { denied: NextResponse; user: null } | { denied: null; user: Sesión };

/**
 * Conflicto de candado. Sale como excepción y no como valor devuelto porque **volver** (`return`) desde el
 * callback de `controlDb.transaction` COMMITEA: medido en `gallinero_ci`, la rama que devolvía
 * `{ conflicto: true }` dejaba persistida la fila de `feed_master_edits` describiendo un cambio que nunca
 * ocurrió, y `/historial` mostraría cambios fantasma. Lo único que revoca acá es lanzar. Llevar la fila
 * dentro del error evita una tercera lectura para armar el `actualizadoEn` del 409.
 */
export class ConflictoMaestro extends Error {
  constructor(readonly fila: FilaMaestroBD) {
    super("conflicto");
  }
}

/**
 * Salida de `aplicarEdicionMaestro`. `errores` solo viene del rechazo del guard — rama que aún no ha escrito
 * nada, por eso devolver ahí es seguro y conserva el 400 —; `columnas` solo viene de una edición o de un
 * no-op. Ya no existe camino de conflicto por `return`: los dos lanzan.
 *
 * `antes` es la fila tal como se leyó bajo `FOR UPDATE`, **antes** del `UPDATE`. La propagación lo necesita:
 * su candado 2 contrasta el número de bodega contra el valor que el maestro tenía antes del cambio, y sin la
 * fila previa habría que leer el maestro una tercera vez — ya fuera de la transacción, con otra edición
 * posible en medio.
 */
export interface EdicionAplicada {
  fila: FilaMaestroBD;
  antes: FilaMaestroBD;
  errores?: Record<string, string>;
  columnas?: string[];
}

/**
 * La escritura de una edición del maestro, completa: candado de fila, validación, candado optimista, `UPDATE`
 * e historia en una sola transacción. La llaman los dos escribas legítimos — el `PATCH` de
 * `/api/superadmin/maestro-alimentos/[ig]` y la curación en masa de `scripts/curar-maestro-alimentos.ts` —, y
 * por eso vive acá y no dentro de la ruta: una tanda de 31 filas curadas por script con su propio `UPDATE`
 * sería una segunda copia del candado, y la evidencia de que un cambio quedó historiado pasaría a depender de
 * que las dos copias sigan parecidas. La ruta conserva lo suyo (guard de sesión, forma del cuerpo, 409 con
 * `actualizadoEn`, invalidación de caché, propagación y JSON); acá no hay `NextResponse`.
 *
 * No propaga ni invalida la caché: quien llama sabe si va a seguir escribiendo filas.
 */
export async function aplicarEdicionMaestro(args: {
  ig: string;
  enviado: Record<string, unknown>;
  esperado: string | null;
  curadorId: string;
}): Promise<EdicionAplicada> {
  const { ig, enviado, esperado } = args;
  return controlDb.transaction(async (tx) => {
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
      editedBy: args.curadorId,
      // Presencia de clave, no coalescencia: borrar la cita manda `null`, y un `?? fila.sourceUrl` escribiría
      // en cada fila de historia la URL que el curador acaba de eliminar.
      sourceCited: String(("sourceUrl" in patch ? patch.sourceUrl : fila.sourceUrl) ?? "").trim() || null,
    })));
    return { fila: actualizados[0], antes: fila, columnas };
  });
}

/** 401/403 de plataforma, con la sesión a mano para quien tiene que firmar el historial. */
export async function guardarMaestro(): Promise<GuardMaestro> {
  const user = await getSessionUser();
  if (!user) {
    return { denied: NextResponse.json({ error: "No autenticado" }, { status: 401 }), user: null };
  }
  if (!canManagePlatformTenants(user)) {
    return {
      denied: NextResponse.json(
        { error: "Lo cura la plataforma: el maestro de alimentos es compartido." },
        { status: 403 },
      ),
      user: null,
    };
  }
  return { denied: null, user };
}
