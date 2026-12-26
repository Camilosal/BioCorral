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
import { canManagePlatformTenants } from "@/lib/superadmin-tenants";
import { parseOptionalNutrientDecimal, parseOptionalPercent } from "@/lib/feeding/ration";
import {
  FEED_FRACTION_VALUES, FEED_ROW_ROLE_VALUES, FEED_SANITARY_VALUES, FEED_STATE_VALUES, FEED_STATUS_VALUES,
  esVocabulario,
} from "@/lib/feeding/feed-master-vocab";
import type { feedMasterItems } from "@/db/schema";

type FilaMaestro = typeof feedMasterItems.$inferSelect;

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
export const LIMITE_TEXTO: Record<string, number> = {
  name: 200, group: 80, botanicalName: 200, origin: 40, baseLabel: 120,
  defaultCategory: 40, defaultFeedType: 40,
};

/**
 * Editables `NOT NULL`: el vacío nunca es un valor almacenable, así que se rechaza en vez de dejar que el
 * INSERT reviente con `23502`. Las tres columnas de vocabulario cerrado (`sanitaryStatus`, `rowRole`,
 * `status`) entran también: para ellas el vacío se rechaza antes de mirar la lista, porque «""» no es uno de
 * sus valores y la columna no admite NULL. `fraction` y `state` son las únicas vocabulares nullable.
 */
export const OBLIGATORIAS = new Set<string>(["name", "group", "sanitaryStatus", "rowRole", "status"]);

/** Columnas que la interfaz convierte en enlaces: solo esquemas que un navegador pueda seguir. */
const URLS = new Set<string>(["sourceUrl", "imageUrl"]);

/** Las tres columnas jsonb del maestro: la forma que cada una almacena. */
const FORMA_JSON: Partial<Record<CampoEditable, "objeto" | "arreglo">> = {
  fieldSources: "objeto", targetSpeciesJson: "arreglo", regionalNamesJson: "arreglo",
};

/** Lo que el maestro no puede rechazar: una celda que una bodega aceptaría. */
function validarCelda(campo: string, valor: unknown): { value: unknown } | { error: string } {
  if (NUMERICOS_PERCENT.has(campo)) {
    const etiqueta = `${campo} (%)`;
    return campo === "dryMatterPct"
      ? parseOptionalPercent(valor, etiqueta, { positive: true })
      : parseOptionalPercent(valor, etiqueta);
  }
  if (campo === "energyKcalKgDm") {
    // Mismo helper y mismo tope que la ruta de bodegas (api/produccion/alimentacion/route.ts:42-60).
    return parseOptionalNutrientDecimal(valor, "Energía metabolizable (kcal/kg MS)", { max: 9000 });
  }
  const vocabulario = VOCABULARIOS[campo as CampoEditable];
  if (vocabulario) {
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
    return { value: dato };
  }
  if (URLS.has(campo)) {
    if (valor === undefined || valor === null || valor === "") return { value: null };
    if (typeof valor !== "string") return { error: "Debe ser texto." };
    const texto = valor.trim();
    if (texto === "") return { value: null };
    // Hoy `image_url` solo llega a un `<img src>` (`FeedFichaModal.tsx:872`), donde un `javascript:` no se
    // ejecuta. Pero la columna se reparte a todas las granjas y cualquier `<a href>` futuro sí lo haría: un
    // catálogo compartido no debe guardar un esquema que cada consumidor tenga que adivinar.
    return /^https?:\/\/\S+$/i.test(texto)
      ? { value: texto }
      : { error: "Debe empezar por http:// o https://." };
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
  if ("fieldSources" in patch) {
    const fuentes = rebanadaJson(patch.fieldSources);
    // «Sin fuentes por campo» tiene una sola representación: NULL. Dejar `{}` produciría dos (nunca llenado /
    // borrado) y el diff de la tarea 4 contaría `NULL → {}` como una celda modificada que nadie tocó, con
    // historia falsa y aviso a las bodegas. Las dos listas jsonb no colapsan igual: son NOT NULL con default
    // `[]`, así que su vacío legítimo es el arreglo vacío.
    patch.fieldSources = fuentes && typeof fuentes === "object" && !Array.isArray(fuentes)
      && Object.keys(fuentes).length === 0 ? null : fuentes;
  }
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
