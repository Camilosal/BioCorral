/**
 * Agrupación del catálogo de alimentos por alimento padre y estado, y procedencia
 * de cada valor nutricional (sub-proyecto A de
 * docs/plan-formulador-dietas-a-catalogo.md).
 *
 * Las 126 filas del maestro son presentaciones, no 126 alimentos: quien elige un alimento piensa
 * en "Maíz" y después en si lo tiene seco, molido o germinado. El recuento de alimentos sale de la
 * columna `Base` del maestro, curada fila por fila junto con su procedencia; una fila sin `Base`
 * forma su propio grupo (el nombre de la fila hace de padre), así que contar cubos mientras queden
 * filas sin curar inflaría el número de alimentos. Por eso la palabra «alimentos» en la página se
 * puerta por `allFoodRowsHaveBaseLabel`. Este
 * módulo es puro para que el selector, la ficha y el explorador del catálogo compartan un solo
 * criterio en vez de tres ordenamientos distintos.
 */
import {
  findByIdInCatalog,
  normalizeSearch,
  type RowRole,
  type StandardFeedItem,
} from "@/lib/feeding/standard-feed-catalog";
import type { FeedFraction, FeedState } from "@/lib/feeding/feed-master-vocab";

/**
 * Unica fuente visual del vocabulario cerrado de `src/lib/feeding/feed-master-vocab.ts`. El tipo
 * `Record<FeedFraction, string>` es el candado: una fracción nueva del vocabulario no compila
 * hasta que tenga etiqueta, así que el picker no puede pintar la clave cruda («insecto») en una
 * pantalla que se vende de curada. Los conteos mágicos que hacían de ancla aquí ya no hacen falta.
 */
export const FEED_FRACTION_LABELS: Record<FeedFraction, string> = {
  grano: "Grano",
  plántula: "Plántula",
  harina: "Harina",
  torta: "Torta",
  salvado: "Salvado",
  semilla: "Semilla",
  raíz: "Raíz",
  tubérculo: "Tubérculo",
  rizoma: "Rizoma",
  cormo: "Cormo",
  hoja: "Hoja",
  tallo: "Tallo",
  larva: "Larva",
  prepupa: "Prepupa",
  lombriz: "Lombriz",
  pulpa: "Pulpa",
  fruto: "Fruto",
  insecto: "Insecto",
  inflorescencia: "Inflorescencia",
  "parte aérea": "Parte aérea",
};

export const FEED_STATE_LABELS: Record<FeedState, string> = {
  fresco: "Fresco",
  seco: "Seco",
  molido: "Molido",
  partido: "Partido",
  germinado: "Germinado",
  cocido: "Cocido",
  crudo: "Crudo",
  deshidratado: "Deshidratado",
  desgrasado: "Desgrasado",
  integral: "Integral",
  pelado: "Pelado",
  tratado: "Tratado",
  sin_tratar: "Sin tratar",
  hidropónico: "Hidropónico",
  ensilado: "Ensilado",
  peletizado: "Peletizado",
};

/** Claves del JSON de la columna "Fuente por campo": conjunto cerrado. */
export type FeedProvenanceField =
  | "dry_matter"
  | "crude_protein"
  | "energy"
  | "calcium"
  | "available_phosphorus"
  | "total_phosphorus"
  | "lysine"
  | "met_cys"
  | "fat"
  | "crude_fiber";

export const FEED_PROVENANCE_FIELDS: readonly FeedProvenanceField[] = [
  "dry_matter",
  "crude_protein",
  "energy",
  "calcium",
  "available_phosphorus",
  "total_phosphorus",
  "lysine",
  "met_cys",
  "fat",
  "crude_fiber",
];

export interface GroupableFeed {
  id: string;
  name: string;
  standardCatalogId?: string | null;
  /** Estado sanitario de la fila: la tarjeta del grid ya lo pinta y el bloque de descarte lo necesita para que la fila se identifique. */
  sanitaryStatus?: string | null;
}

export interface ResolvedFeedBase {
  baseLabel: string;
  fractionLabel: string;
  stateLabel: string;
  stateNote: string | null;
  /** `null` cuando la fila declara un IG que no está en el catálogo recibido. */
  rowRole: RowRole | null;
  selectable: boolean;
}

/**
 * Etiqueta visible de un valor del vocabulario. La celda puede traer una palabra aún no listada
 * (el CSV se cura antes de que la lista crezca): entonces se muestra el valor crudo, que es lo
 * que hace visible el hueco en vez de ocultarlo. El tipo de `etiquetas` es lo que obliga a que
 * toda fracción o estado del vocabulario cerrado tenga la suya.
 */
function etiquetaDe<T extends string>(etiquetas: Readonly<Record<T, string | undefined>>, valor: string): string {
  return etiquetas[valor as T] ?? valor;
}

/**
 * Alimento padre y estado de una fila.
 *
 * `catalog` debe ser el maestro completo: si se pasa una lista filtrada, una fila que declara
 * IG no resuelve y queda **no seleccionable** a propósito — el spec §6 no permite ofrecer un
 * alimento cuyo rol no se conoce.
 */
export function resolveFeedBase(
  entry: GroupableFeed,
  catalog: readonly StandardFeedItem[],
): ResolvedFeedBase {
  const ig = entry.standardCatalogId?.trim() || null;
  const item = findByIdInCatalog(catalog, ig ?? entry.id);
  if (!item) {
    if (ig) {
      return {
        baseLabel: entry.name,
        fractionLabel: "",
        stateLabel: "",
        stateNote: null,
        rowRole: null,
        selectable: false,
      };
    }
    return {
      baseLabel: entry.name,
      fractionLabel: "",
      stateLabel: "",
      stateNote: null,
      rowRole: "alimento",
      selectable: true,
    };
  }
  return {
    baseLabel: item.baseLabel?.trim() || item.name,
    fractionLabel: item.fraction ? etiquetaDe(FEED_FRACTION_LABELS, item.fraction) : "",
    stateLabel: item.state ? etiquetaDe(FEED_STATE_LABELS, item.state) : "",
    stateNote: item.stateNote,
    rowRole: item.rowRole,
    selectable: item.rowRole === "alimento",
  };
}

export interface FeedBaseNote {
  id: string;
  name: string;
  /** Razón curada (`state_note` → `risks` → `composition_notes`); `null` = falta curar el motivo. */
  texto: string | null;
}

export interface FeedBaseBucket<T extends GroupableFeed> {
  baseLabel: string;
  opciones: Array<{ feed: T; stateLabel: string; stateNote: string | null }>;
  notas: FeedBaseNote[];
}

/**
 * Agrupa por alimento padre. Los grupos salen ordenados alfabéticamente en español; las
 * opciones dentro de un grupo conservan el orden en que llegaron, que es el orden en que la
 * pantalla ya muestra la bodega o el catálogo.
 *
 * La clave del grupo ignora acentos, espacios y mayúsculas, porque «Maíz» curado en una fila
 * y «maiz » en otra son el mismo alimento. Las filas con rol `condicion` o `referencia` no son
 * opciones: salen como nota del grupo que comparta su clave, y si no hay grupo, se pierden —
 * la nota la aporta el catálogo, no la bodega.
 */
export function groupFeedsByBase<T extends GroupableFeed>(
  feeds: readonly T[],
  catalog: readonly StandardFeedItem[],
): Array<FeedBaseBucket<T>> {
  const buckets = new Map<string, FeedBaseBucket<T>>();

  for (const feed of feeds) {
    const base = resolveFeedBase(feed, catalog);
    if (!base.selectable) continue;
    const clave = normalizeSearch(base.baseLabel);
    let cubo = buckets.get(clave);
    if (!cubo) {
      cubo = { baseLabel: base.baseLabel, opciones: [], notas: [] };
      buckets.set(clave, cubo);
    }
    cubo.opciones.push({ feed, stateLabel: base.stateLabel, stateNote: base.stateNote });
  }

  for (const item of catalog) {
    if (item.rowRole === "alimento") continue;
    const cubo = buckets.get(normalizeSearch(item.baseLabel?.trim() || item.name));
    if (!cubo) continue;
    cubo.notas.push({
      id: item.id,
      name: item.name,
      texto: item.stateNote?.trim() || item.risks?.trim() || item.compositionNotes?.trim() || null,
    });
  }

  return [...buckets.values()].sort((a, b) => a.baseLabel.localeCompare(b.baseLabel, "es"));
}

/**
 * Lo que le queda al bloque «No se ofrecen como alimento» (spec §6, cierre de A): las filas del
 * filtro que el maestro no ofrece **y** cuyo alimento padre no tiene cubo en la pantalla.
 *
 * Con cubo, la razón ya se dice en la nota del padre, que es la superficie canónica; volver a
 * nombrar la misma fila abajo daba dos textos distintos para un mismo motivo. Sin cubo no hay
 * nota posible, así que el bloque es lo único donde la fila se nombra: es el caso de las dos bases
 * huérfanas (`Alimento alterado`, `Cacao y café`), que no se ofrecen precisamente porque nada
 * seleccionable las comparte.
 */
export function filasNoOfrecidasSinGrupo<T extends GroupableFeed>(
  grupos: ReadonlyArray<Pick<FeedBaseBucket<T>, "notas">>,
  items: readonly T[],
  catalog: readonly StandardFeedItem[],
): T[] {
  const yaEnNota = new Set(grupos.flatMap((grupo) => grupo.notas.map((nota) => nota.id)));
  return items.filter((feed) => {
    const base = resolveFeedBase(feed, catalog);
    if (base.selectable) return false;
    // La nota del padre se identifica con la fila del maestro: en bodega esa fila se llama por su IG.
    const identidad = feed.standardCatalogId?.trim() || feed.id;
    return !yaEnNota.has(identidad);
  });
}

/**
 * ¿Se puede afirmar el recuento de alimentos? `groupFeedsByBase` agrupa por `Base` y cae al
 * nombre de la fila cuando el padre no está curado, así que **cada fila sin curar forma su propio
 * alimento**: con `some` bastaba una sola fila curada para inflar el conteo que la cabecera y la
 * ficha prometen. La condición honesta es que *todas* las filas de alimento tengan padre; las de
 * condición y referencia no cuentan como alimento y no necesitan uno.
 */
export function allFoodRowsHaveBaseLabel(items: readonly StandardFeedItem[]): boolean {
  return items.every((item) => item.rowRole !== "alimento" || Boolean(item.baseLabel?.trim()));
}

export interface FeedValueProvenance {
  /** Nombre corto de la fuente, para mostrar en la ficha. */
  fuente: string;
  /** `"campo"`: la fuente se declaró para este campo; `"fila"`: es la URL de la fila. */
  origen: "campo" | "fila";
  /** Enlace propio de la cita. `null` cuando la fuente por campo no es una URL. */
  url: string | null;
  /** Fecha de consulta de la **fila**, no del campo. */
  fecha: string | null;
  /** Veredicto de la **fila** (texto libre que cubre varios campos). */
  veredicto: string | null;
  /** Rango publicado de la **fila**. */
  rango: string | null;
}

/** Qué propiedad del ítem sostiene cada campo. El `satisfies` ata las diez claves a la interfaz. */
const PROPIEDAD_DEL_CAMPO = {
  dry_matter: "dryMatterPct",
  crude_protein: "crudeProteinDmPct",
  energy: "energyKcalKgDm",
  calcium: "calciumDmPct",
  available_phosphorus: "availablePhosphorusDmPct",
  total_phosphorus: "totalPhosphorusDmPct",
  lysine: "lysineDigDmPct",
  met_cys: "metCysDigDmPct",
  fat: "fatDmPct",
  crude_fiber: "crudeFiberDmPct",
} as const satisfies Record<FeedProvenanceField, keyof StandardFeedItem>;

/**
 * De dónde sale un valor. Sin valor no hay cita: devuelve `null` para que la ficha muestre la
 * razón de la ausencia (`reasonForMissingValue`) en lugar de atribuir una fuente a un hueco.
 */
export function describeValueProvenance(
  item: StandardFeedItem,
  field: FeedProvenanceField,
): FeedValueProvenance | null {
  const valor = item[PROPIEDAD_DEL_CAMPO[field]];
  if (valor === null || valor === undefined) return null;
  const porCampo = item.fieldSources?.[field]?.trim() || null;
  const urlFila = item.sourceUrl?.trim() || null;
  const fecha = item.compositionReviewedAt;
  const veredicto = item.fieldVerdict;
  const rango = item.publishedRange;
  if (porCampo) {
    const esUrl = /^https?:\/\//i.test(porCampo);
    return {
      fuente: esUrl ? nombreCortoDe(porCampo) : porCampo,
      origen: "campo",
      url: esUrl ? porCampo : null,
      fecha,
      veredicto,
      rango,
    };
  }
  if (!urlFila) return null;
  return { fuente: nombreCortoDe(urlFila), origen: "fila", url: urlFila, fecha, veredicto, rango };
}

/** "https://www.feedtables.com/content/maize" → "feedtables.com/content/maize". */
function nombreCortoDe(url: string): string {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, "");
    return `${host}${parsed.pathname.replace(/\/$/, "")}`;
  } catch {
    return url;
  }
}

/**
 * Por qué un valor está ausente. El catálogo ya lo pide en sus propias notas
 * («no generalizar MS, aminoácidos ni calcio; confirmar etiqueta»), así que la ficha
 * muestra la razón en vez de un guion mudo.
 */
export function reasonForMissingValue(item: StandardFeedItem): string | null {
  return item.fieldVerdict?.trim() || item.compositionNotes?.trim() || null;
}
