/**
 * Curación escrita del maestro de alimentos: la whitelist de columnas editables, la validación de celda y
 * el guard de plataforma que comparten `GET`, `POST` y `PATCH` de `/api/superadmin/maestro-alimentos`.
 * Vive fuera de `route.ts` para que la pantalla (tarea 5) y los tests validen contra el mismo código sin
 * construir un `NextRequest`.
 */
import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { controlDb } from "@/db/control";
import { getSessionUser } from "@/lib/auth";
import { FEED_CURRENT_CATEGORIES, FEED_CURRENT_TYPES } from "@/lib/feed-classification";
import { canManagePlatformTenants } from "@/lib/superadmin-tenants";
import { parseOptionalNutrientDecimal, parseOptionalPercent } from "@/lib/feeding/ration";
import { normalizeFeedImageUrl, round2 } from "@/lib/feeding/standard-feed-catalog";
import {
  FEED_FRACTION_VALUES, FEED_ROW_ROLE_VALUES, FEED_SANITARY_VALUES, FEED_STATE_VALUES, FEED_STATUS_VALUES,
  esVocabulario,
} from "@/lib/feeding/feed-master-vocab";
import type { feedMasterItems } from "@/db/schema";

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

/** Clave de `field_sources` que documenta cada columna nutricional del maestro. */
export const CELDA_NUTRICIONAL = [
  "dryMatterPct", "crudeProteinDmPct", "energyKcalKgDm", "calciumDmPct", "availablePhosphorusDmPct",
  "totalPhosphorusDmPct", "lysineDigDmPct", "metCysDigDmPct", "fatDmPct", "crudeFiberDmPct",
] as const;

/**
 * Mapeo columna → clave de `field_sources`. Las diez claves son las medidas en las 48 filas del maestro que
 * tienen fuente por campo (`psql`: jsonb_object_keys → crude_protein 48, calcium 47, dry_matter 47, …); hasta
 * ahora eran costumbre del curador, no un contrato, y la regla de fuente las necesita nombrables.
 */
export const CLAVE_DE_FUENTE: Record<(typeof CELDA_NUTRICIONAL)[number], string> = {
  dryMatterPct: "dry_matter",
  crudeProteinDmPct: "crude_protein",
  energyKcalKgDm: "energy",
  calciumDmPct: "calcium",
  availablePhosphorusDmPct: "available_phosphorus",
  totalPhosphorusDmPct: "total_phosphorus",
  lysineDigDmPct: "lysine",
  metCysDigDmPct: "met_cys",
  fatDmPct: "fat",
  crudeFiberDmPct: "crude_fiber",
};

/**
 * Whitelist de la tarea 2 del spec §4, en los nombres camelCase que ya usan `StandardFeedItem` y la
 * pantalla: una sola puerta de nombres entre lo que se envía, lo que se valida y lo que se pinta.
 * `presentation` y `priority` quedan fuera a propósito; no las consume ningún cálculo y abrirlas sería
 * ampliar el alcance del spec sin pedirlo.
 */
export const CAMPOS_EDITABLES = [
  ...CELDA_NUTRICIONAL,
  "publishedRange", "fieldVerdict", "fieldSources", "compositionReviewedAt", "evidenceQuality",
  "sourceUrl", "compositionNotes", "preparation", "risks", "stateNote", "sanitaryStatus",
  "defaultCategory", "defaultFeedType", "targetSpeciesJson", "regionalNamesJson", "description",
  "imageUrl", "baseLabel", "fraction", "state", "rowRole", "group", "name", "botanicalName", "origin",
  "status",
] as const;

export type CampoEditable = (typeof CAMPOS_EDITABLES)[number];

const NUMERICOS_PERCENT = new Set<string>([
  "dryMatterPct", "crudeProteinDmPct", "calciumDmPct", "availablePhosphorusDmPct", "totalPhosphorusDmPct",
  "lysineDigDmPct", "metCysDigDmPct", "fatDmPct", "crudeFiberDmPct",
]);
export const VOCABULARIOS: Partial<Record<CampoEditable, readonly string[]>> = {
  fraction: FEED_FRACTION_VALUES,
  state: FEED_STATE_VALUES,
  rowRole: FEED_ROW_ROLE_VALUES,
  status: FEED_STATUS_VALUES,
  sanitaryStatus: FEED_SANITARY_VALUES,
  // Las dos columnas de clasificación entran porque `buildStandardFeedItem` las compara **exactas** contra el
  // vocabulario actual (`curatedEnumOrNull`, `standard-feed-catalog.ts:186-194`): un `granja_procesado`
  // guardado se lee como «sin curar» y cae a la inferencia, o sea que el curador ve en la pantalla un valor
  // que la granja nunca usa — curación fantasma, alcanzable desde que el payload de plataforma devuelve la
  // columna cruda. Ninguna de las dos tiene CHECK (medido: las 126 filas del dump caen dentro de los dos
  // vocabularios), así que esta lista es la única puerta. No se normaliza acentos ni se reescribe con
  // `trim` antes de comparar: rechazar es el contrato, y la lectura no puede arreglar en secreto lo que la
  // escritura dejó pasar.
  defaultCategory: FEED_CURRENT_CATEGORIES,
  defaultFeedType: FEED_CURRENT_TYPES,
};
const TEXTILES = new Set<string>(CAMPOS_EDITABLES.filter((c) => !NUMERICOS_PERCENT.has(c) && !VOCABULARIOS[c]
  && !["energyKcalKgDm", "fieldSources", "targetSpeciesJson", "regionalNamesJson",
      "compositionReviewedAt"].includes(c)));

/**
 * Longitud de las columnas `varchar` editables y cuáles no admiten vacío: transcripción de la tabla en
 * `src/db/schema.ts`, contrastada contra `information_schema.columns` por la prueba de catálogo de
 * `tests/feed-master-write-route.test.ts`. Leer el catálogo dentro del guard era la alternativa, pero
 * volvería asíncrona una validación que la pantalla llama campo por campo. Sin estos números, un `name` de
 * 250 caracteres pasaba el guard y el INSERT devolvía 500 con `22001`, y un `sanitaryStatus` vacío 500 con
 * `23502`, en vez de un 400 que nombre el campo a arreglar.
 */
// Siete columnas `varchar` acotadas. `defaultCategory` y `defaultFeedType` siguen listadas como copia del
// `varchar(40)`, aunque la puerta viva de esas dos es ahora `VOCABULARIOS`: la lista las frena antes de
// llegar acá y la prueba de catálogo salta los campos vocabulares, así que el número ya no decide nada — se
// conserva porque es el ancho real de la columna. Regla general: para todo campo de `VOCABULARIOS` el techo
// efectivo es la lista, no este número, y la entrada queda solo como referencia del ancho de la columna.
// Las texto libres del maestro (`description`, `preparation`,
// `risks`, `compositionNotes`, `stateNote`, `publishedRange`, `fieldVerdict`, `evidenceQuality`) son `text`
// en la BD: no admiten un 500 por longitud, así que quedan sin techo declarado a propósito — una cita larga
// o una advertencia de uso no se recortan. El costo es que un envío abusivo se almacena y se propaga a todas
// las granjas; se acepta porque el escriba es plataforma autenticada, no la bodega.
export const LIMITE_TEXTO: Record<string, number> = {
  name: 200, group: 80, botanicalName: 200, origin: 40, baseLabel: 120,
  defaultCategory: 40, defaultFeedType: 40,
};

/**
 * Editables `NOT NULL`: el vacío nunca es un valor almacenable, así que se rechaza en vez de dejar que el
 * INSERT reviente con `23502`. Las tres columnas de vocabulario cerrado (`sanitaryStatus`, `rowRole`,
 * `status`) entran también: para ellas el vacío se rechaza antes de mirar la lista, porque «""» no es uno de
 * sus valores y la columna no admite NULL. `fraction`, `state` y las dos de clasificación
 * (`defaultCategory`, `defaultFeedType`) son las vocabulares nullable: ahí el vacío significa «sin curar» y
 * sí es un estado legítimo del alta.
 */
export const OBLIGATORIAS = new Set<string>(["name", "group", "sanitaryStatus", "rowRole", "status"]);

/**
 * Cita de la fuente: la interfaz la convierte en `<a href>`, así que admite solo esquemas que un navegador
 * pueda seguir (medido: las 126 filas sembradas de `source_url` son http/https). No comparte regla con
 * `imageUrl` porque las formas legítimas de una imagen del maestro son otras y ya tienen validador propio.
 */
const URL_DE_CITA = new Set<string>(["sourceUrl"]);

/** Las tres columnas jsonb del maestro: la forma que cada una almacena. */
const FORMA_JSON: Partial<Record<CampoEditable, "objeto" | "arreglo">> = {
  fieldSources: "objeto", targetSpeciesJson: "arreglo", regionalNamesJson: "arreglo",
};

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
 * Las diez columnas `numeric` del maestro: las que se comparan por valor y no por texto. La decisión se toma
 * por el NOMBRE del campo, no por el tipo del valor, porque `numeric` llega como string de node-postgres y
 * crudo a crudo «86.3» contra «86.30» diría que cambió.
 */
const CAMPOS_NUMERICOS = new Set<string>(CELDA_NUTRICIONAL);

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
