/**
 * Agrupación del catálogo de alimentos por alimento padre y estado, y procedencia
 * de cada valor nutricional (sub-proyecto A de
 * docs/plan-formulador-dietas-a-catalogo.md).
 *
 * Las 126 filas del maestro son 85 bases distintas: quien elige un alimento piensa
 * en "Maíz" y después en si lo tiene seco, molido o germinado. Este módulo es puro
 * para que el selector, la ficha y el explorador del catálogo compartan un solo
 * criterio en vez de tres ordenamientos distintos.
 */
import { findByIdInCatalog, type RowRole, type StandardFeedItem } from "@/lib/feeding/standard-feed-catalog";

export const FEED_FRACTION_LABELS: Record<string, string> = {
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
};

export const FEED_STATE_LABELS: Record<string, string> = {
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
}

export interface ResolvedFeedBase {
  baseLabel: string;
  fractionLabel: string;
  stateLabel: string;
  stateNote: string | null;
  rowRole: RowRole;
  selectable: boolean;
}

/**
 * Alimento padre y estado de una fila. Un alimento propio de la granja (sin IG) no
 * tiene padre curado: su base es su propio nombre y sigue siendo seleccionable,
 * porque bloquearlo dejaría a la granja sin poder registrar lo que ya compró.
 */
export function resolveFeedBase(
  entry: GroupableFeed,
  catalog: readonly StandardFeedItem[],
): ResolvedFeedBase {
  const item = findByIdInCatalog(catalog, entry.standardCatalogId ?? entry.id);
  if (!item) {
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
    fractionLabel: item.fraction ? (FEED_FRACTION_LABELS[item.fraction] ?? item.fraction) : "",
    stateLabel: item.state ? (FEED_STATE_LABELS[item.state] ?? item.state) : "",
    stateNote: item.stateNote,
    rowRole: item.rowRole,
    selectable: item.rowRole === "alimento",
  };
}

export interface FeedBaseNote {
  id: string;
  name: string;
  texto: string;
}

export interface FeedBaseBucket<T extends GroupableFeed> {
  baseLabel: string;
  opciones: Array<{ feed: T; stateLabel: string; stateNote: string | null }>;
  notas: FeedBaseNote[];
}

/**
 * Agrupa por alimento padre. Los grupos salen ordenados alfabéticamente en español;
 * las opciones dentro de un grupo conservan el orden en que llegaron, que es el
 * orden en que la pantalla ya muestra la bodega o el catálogo.
 *
 * Las filas con rol `condicion` o `referencia` no son opciones: salen como nota del
 * grupo cuyo `base_label` coinciden, vengan o no de la lista de entrada (la nota la
 * aporta el catálogo, no la bodega).
 */
export function groupFeedsByBase<T extends GroupableFeed>(
  feeds: readonly T[],
  catalog: readonly StandardFeedItem[],
): Array<FeedBaseBucket<T>> {
  const buckets = new Map<string, FeedBaseBucket<T>>();
  const bucketOf = (baseLabel: string): FeedBaseBucket<T> => {
    const existente = buckets.get(baseLabel);
    if (existente) return existente;
    const nuevo: FeedBaseBucket<T> = { baseLabel, opciones: [], notas: [] };
    buckets.set(baseLabel, nuevo);
    return nuevo;
  };

  for (const feed of feeds) {
    const base = resolveFeedBase(feed, catalog);
    if (!base.selectable) continue;
    bucketOf(base.baseLabel).opciones.push({
      feed,
      stateLabel: base.stateLabel,
      stateNote: base.stateNote,
    });
  }

  const basesPresentes = new Set(buckets.keys());
  for (const item of catalog) {
    if (item.rowRole === "alimento") continue;
    const baseLabel = item.baseLabel?.trim() || item.name;
    if (!basesPresentes.has(baseLabel)) continue;
    bucketOf(baseLabel).notas.push({
      id: item.id,
      name: item.name,
      texto: item.stateNote?.trim() || item.risks?.trim() || item.compositionNotes?.trim() || item.name,
    });
  }

  return [...buckets.values()].sort((a, b) => a.baseLabel.localeCompare(b.baseLabel, "es"));
}

export interface FeedValueProvenance {
  /** Nombre corto de la fuente, para mostrar en la ficha. */
  fuente: string;
  url: string | null;
  fecha: string | null;
  veredicto: string | null;
  rango: string | null;
}

/** De dónde sale un valor: la fuente por campo manda sobre la URL de la fila. */
export function describeValueProvenance(
  item: StandardFeedItem,
  field: FeedProvenanceField,
): FeedValueProvenance | null {
  const porCampo = item.fieldSources?.[field]?.trim();
  const url = item.sourceUrl?.trim() || null;
  if (!porCampo && !url) return null;
  return {
    fuente: porCampo ?? nombreCortoDe(url as string),
    url,
    fecha: item.compositionReviewedAt,
    veredicto: item.fieldVerdict,
    rango: item.publishedRange,
  };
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
