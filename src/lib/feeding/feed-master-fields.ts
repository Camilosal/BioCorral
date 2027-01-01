/**
 * Declaración de las columnas curables del maestro de alimentos: la whitelist, las celdas nutricionales,
 * sus claves de fuente, los vocabularios cerrados y los techos de texto.
 *
 * Vive separada de `feed-master-editable.ts` por una razón medible y no estética: ese módulo importa
 * `NextResponse` de `next/server`, `controlDb` de `@/db/control` y `getSessionUser` de `@/lib/auth`, así que
 * **no puede entrar en el grafo de un client component** — la pantalla de curación (tarea 5) es `"use
 * client"` y tiene que armar el envío con esta misma lista, no con una copia. Copiar la lista en la pantalla
 * sería peor: cualquier columna que se sume a la whitelist del guard dejaría de viajar en silencio, que es el
 * defecto que la ronda 2 de la tarea 4 documentó en `filaPlataforma`. Acá solo hay datos y el vocabulario; la
 * validación, el diff y el guard siguen en `feed-master-editable.ts`, que reexporta todo esto para que los
 * consumidores ya escritos (rutas y pruebas) no cambien de import.
 */
import { FEED_CURRENT_CATEGORIES, FEED_CURRENT_TYPES } from "@/lib/feed-classification";
import {
  FEED_ACCESS_SCALE_VALUES, FEED_FRACTION_VALUES, FEED_ROW_ROLE_VALUES, FEED_SANITARY_VALUES,
  FEED_STATE_VALUES, FEED_STATUS_VALUES,
} from "@/lib/feeding/feed-master-vocab";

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
  "status", "accessScale",
] as const;

export type CampoEditable = (typeof CAMPOS_EDITABLES)[number];

/**
 * Etiqueta humana de cada columna curable. Obligatoria por tipo: una columna nueva no se queda sin nombre.
 *
 * Vive acá y no dentro de la pantalla porque la necesitan dos clientes con pesos muy distintos — la ficha de
 * curación y `/inicio`, que muestra los avisos del maestro y no puede arrastrar el grafo completo de la tabla
 * para decir «Materia seca» en vez de `dryMatterPct`.
 */
export const ETIQUETAS: Record<CampoEditable, string> = {
  dryMatterPct: "Materia seca", crudeProteinDmPct: "Proteína cruda", energyKcalKgDm: "Energía metabolizable",
  calciumDmPct: "Calcio", availablePhosphorusDmPct: "Fósforo disponible", totalPhosphorusDmPct: "Fósforo total",
  lysineDigDmPct: "Lisina digestible", metCysDigDmPct: "Metionina + cistina", fatDmPct: "Grasa",
  crudeFiberDmPct: "Fibra cruda",
  publishedRange: "Rango publicado", fieldVerdict: "Veredicto de campo", fieldSources: "Fuentes por campo",
  compositionReviewedAt: "Fecha de consulta", evidenceQuality: "Calidad de evidencia",
  sourceUrl: "URL de la fuente", compositionNotes: "Notas de composición", preparation: "Preparación",
  risks: "Riesgos", stateNote: "Nota del estado", sanitaryStatus: "Estado sanitario",
  defaultCategory: "Categoría curada", defaultFeedType: "Tipo curado",
  targetSpeciesJson: "Especies objetivo", regionalNamesJson: "Nombres regionales",
  description: "Descripción", imageUrl: "Imagen", baseLabel: "Alimento padre (Base)",
  fraction: "Fracción", state: "Estado", rowRole: "Rol de la fila", group: "Grupo", name: "Nombre",
  botanicalName: "Nombre botánico", origin: "Origen", status: "Ciclo de vida",
  accessScale: "Escala de acceso",
};

/**
 * Las diez columnas `numeric` del maestro: las que se comparan por valor y no por texto, y las que la
 * pantalla pinta con dos decimales (ruling D-15). Es exactamente `CELDA_NUTRICIONAL` — `energyKcalKgDm`
 * también es `numeric`, solo que su techo no es 100 sino 9000.
 */
export const CAMPOS_NUMERICOS = new Set<string>(CELDA_NUTRICIONAL);

export const VOCABULARIOS: Partial<Record<CampoEditable, readonly string[]>> = {
  fraction: FEED_FRACTION_VALUES,
  state: FEED_STATE_VALUES,
  rowRole: FEED_ROW_ROLE_VALUES,
  status: FEED_STATUS_VALUES,
  sanitaryStatus: FEED_SANITARY_VALUES,
  // Vocabulario nullable con CHECK en la BD (drizzle/0084): vacío = «sin curar», como `fraction` y `state`.
  accessScale: FEED_ACCESS_SCALE_VALUES,
  // Las dos columnas de clasificación entran porque `buildStandardFeedItem` las compara **exactas** contra el
  // vocabulario actual (`curatedEnumOrNull`, `standard-feed-catalog.ts:186-194`): un `granja_procesado`
  // guardado se lee como «sin curar» y cae a la inferencia, o sea que el curador ve en la pantalla un valor
  // que la granja nunca usa — curación fantasma, alcanzable desde que el payload de plataforma devuelve la
  // columna cruda. Ninguna de las dos tiene CHECK (medido: las 126 filas sembradas caen dentro de los dos
  // vocabularios), así que esta lista es la única puerta. No se normaliza acentos ni se reescribe con `trim`
  // antes de comparar: rechazar es el contrato, y la lectura no puede arreglar en secreto lo que la escritura
  // dejó pasar.
  defaultCategory: FEED_CURRENT_CATEGORIES,
  defaultFeedType: FEED_CURRENT_TYPES,
};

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

/** Las tres columnas jsonb del maestro: la forma que cada una almacena. */
export const FORMA_JSON: Partial<Record<CampoEditable, "objeto" | "arreglo">> = {
  fieldSources: "objeto", targetSpeciesJson: "arreglo", regionalNamesJson: "arreglo",
};
