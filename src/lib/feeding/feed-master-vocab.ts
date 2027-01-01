/**
 * Vocabularios cerrados del maestro de alimentos. Viven aquí, y no dentro del cargador del CSV, porque
 * desde B0 los valida también la ruta de escritura: el instrumento de curación pasó a ser la pantalla y
 * una ruta de plataforma no puede depender de un módulo que lee un archivo congelado.
 */

/**
 * Los tres vocabularios de las columnas de agrupación (spec §3 del sub-proyecto A) conservan la fuente
 * única: el cargador los valida al insertar, el instrumento de parcheo al escribir el CSV y, desde B0, la
 * ruta de plataforma al recibir el envío — para que un valor imposible se rompa contra quien lo escribe y
 * no contra la carga de las 126 filas. Vacío es válido en `Fracción` y `Estado` (el spec lo permite); en
 * `Rol` no: esa tolerancia la declara cada consumidor, no la lista.
 */
export const FEED_ROW_ROLE_VALUES = ["alimento", "condicion", "referencia"] as const;
export type FeedRowRole = (typeof FEED_ROW_ROLE_VALUES)[number];

export const FEED_FRACTION_VALUES = [
  "grano", "plántula", "harina", "torta", "salvado", "semilla", "raíz", "tubérculo",
  "rizoma", "cormo", "hoja", "tallo", "larva", "prepupa", "lombriz", "pulpa", "fruto",
  "insecto", "inflorescencia", "parte aérea",
] as const;
export type FeedFraction = (typeof FEED_FRACTION_VALUES)[number];

export const FEED_STATE_VALUES = [
  "fresco", "seco", "molido", "partido", "germinado", "cocido", "crudo", "deshidratado",
  "desgrasado", "integral", "pelado", "tratado", "sin_tratar", "hidropónico", "ensilado", "peletizado",
] as const;
export type FeedState = (typeof FEED_STATE_VALUES)[number];

/**
 * Ciclo de vida de la fila. `retirada` es baja lógica: `feed_inventory.standard_catalog_id` no tiene FK
 * (diferido de A), así que borrar la fila dejaría vínculos colgando sin historia; retirar la deja
 * existiendo y visible en la pantalla de curación. Coincide con el CHECK que fija
 * `drizzle/0061_feed_master_lifecycle_and_history.sql`.
 */
export const FEED_STATUS_VALUES = ["published", "retirada"] as const;
export type FeedStatus = (typeof FEED_STATUS_VALUES)[number];

/**
 * Estado sanitario. Lista del CHECK `feed_master_items_sanitary_check` y del `sanitary_status` de
 * `feed_inventory` (`src/db/schema.ts:408`), no una convención del cargador: medida antes de la validación,
 * un valor fuera de ella (p. ej. «Bueno») pasaba el guard y el INSERT devolvía 500 con `23514`.
 */
export const FEED_SANITARY_VALUES = ["CONDICIONAL", "RESTRINGIDO", "NO USAR"] as const;
export type FeedSanitaryValue = (typeof FEED_SANITARY_VALUES)[number];

/**
 * Escala de acceso del alimento para el productor (hoja maestra «escala_acceso», columna 2026-12-31).
 * Lista del CHECK `feed_master_items_access_scale_check` (`drizzle/0084_maestro_escala_acceso.sql`):
 * `facil_finca` = se cría o se consigue en la finca; `media_agropecuaria` = almacén agropecuario local;
 * `industrial_bulto` = se compra industrialmente por bulto. `null` = sin curar (la hoja no trae la fila).
 */
export const FEED_ACCESS_SCALE_VALUES = ["facil_finca", "media_agropecuaria", "industrial_bulto"] as const;
export type FeedAccessScale = (typeof FEED_ACCESS_SCALE_VALUES)[number];

/** Un valor enviado solo es válido si es uno de la lista, sin espacios ni mayúsculas de cortesía. */
export function esVocabulario<T extends string>(valores: readonly T[], valor: unknown): valor is T {
  return typeof valor === "string" && (valores as readonly string[]).includes(valor);
}
