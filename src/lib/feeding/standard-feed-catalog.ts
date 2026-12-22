import { FEED_CURRENT_CATEGORIES, FEED_CURRENT_TYPES } from "@/lib/feed-classification";
import type { FeedingSpecies } from "@/lib/species";
import {
  inferDefaultImageByFeed,
  inferDefaultSpeciesByFeed,
  normalizeFeedSpeciesList,
  normalizeRegionalNamesList,
  resolveStandardFeedEnrichment,
} from "./feed-catalog-metadata";

export type SanitaryStatus = "CONDICIONAL" | "RESTRINGIDO" | "NO USAR";

// Re-export de los helpers puros del catálogo que consumen los componentes
// client (normalizadores, opciones de especie, presets de imagen). Así ningún
// componente importa feed-catalog-metadata directamente; cuando ese archivo se
// elimine, sus definiciones se mueven aquí y este re-export desaparece.
export {
  FEED_IMAGE_PRESETS,
  FEED_SPECIES_SELECTOR_OPTIONS,
  isFeedCompatibleWithSpecies,
  normalizeFeedSpeciesList,
  normalizeRegionalNamesList,
} from "./feed-catalog-metadata";

/**
 * Shape de entrada de los builders puros del catálogo: una fila cruda del
 * maestro global de alimentos. No es dato quemado — el contenido vive en la
 * tabla de control feed_master_items (BD) y llega aquí mapeado desde
 * feed-master-repository.ts.
 */
export interface RawStandardFeedEntry {
  id: string;
  group: string;
  name: string;
  botanicalName: string | null;
  presentation: string | null;
  origin: "comprado" | "finca" | string;
  sanitaryStatus: SanitaryStatus;
  preparation: string | null;
  dryMatterPct: number | null;
  crudeProteinDmPct: number | null;
  energyKcalKgDm: number | null;
  calciumDmPct: number | null;
  lysineDigDmPct: number | null;
  metCysDigDmPct: number | null;
  availablePhosphorusDmPct: number | null;
  totalPhosphorusDmPct: number | null;
  fatDmPct: number | null;
  crudeFiberDmPct: number | null;
  evidenceQuality: string | null;
  risks: string | null;
  sourceUrl: string | null;
  compositionNotes: string | null;
  formulationStatus: string | null;
  priority: string | null;
}

export type FeedCategoryCurrent = (typeof FEED_CURRENT_CATEGORIES)[number];
export type FeedTypeCurrent = (typeof FEED_CURRENT_TYPES)[number];

export interface StandardFeedItem extends RawStandardFeedEntry {
  defaultCategory: FeedCategoryCurrent;
  defaultFeedType: FeedTypeCurrent;
  defaultUnit: "kg";
  crudeProteinAsFedPct: number | null;
  missingCriticalFields: string[];
  isBlocked: boolean;
  targetSpecies: FeedingSpecies[];
  regionalNames: string[];
  description: string;
  imageUrl: string;
}

const round2 = (value: number) => Math.round(value * 100) / 100;

// Exportadas para el loader CSV → BD del maestro de alimentos
// (scripts/load-feed-master-csv.ts): el enriquecimiento persistido en
// feed_master_items debe reproducir exactamente estas inferencias.
export function inferDefaultCategory(entry: RawStandardFeedEntry): FeedCategoryCurrent {
  if (entry.group === "Balanceados") return "Concentrado";

  const pres = (entry.presentation || "").toLocaleLowerCase("es");
  const name = entry.name.toLocaleLowerCase("es");

  if (
    entry.group === "Hojas y forrajes" ||
    entry.group === "Hortalizas y verduras" ||
    entry.group === "Frutas"
  ) {
    if (pres.includes("deshidratad") || pres.includes("seca") || pres.includes("seco") || pres.includes("hojuelas") || name.includes("deshidratad") || name.includes("seco")) {
      return "Preparados";
    }
    return "En Fresco";
  }

  if (entry.group === "Insectos y anélidos") {
    return pres.includes("fresca") || pres.includes("viva") || name.includes("fresc") || name.includes("roja fresca")
      ? "En Fresco"
      : "Preparados";
  }

  if (entry.group === "Raíces y tubérculos") {
    return pres.includes("harina") || pres.includes("seco") || pres.includes("deshidratad") || name.includes("harina")
      ? "Preparados"
      : "En Fresco";
  }

  return "Preparados";
}

export function inferDefaultFeedType(entry: RawStandardFeedEntry): FeedTypeCurrent {
  const name = entry.name.toLocaleLowerCase("es");
  const group = entry.group;

  if (group === "Balanceados") {
    if (name.includes("conejo") && name.includes("cuy")) return "Concentrado Multiespecie";
    if (name.includes("conej")) return "Concentrado Conejos";
    if (name.includes("cuy") || name.includes("curí")) return "Concentrado Cuyes";
    if (name.includes("codorniz")) return "Concentrado Codorniz";
    if (name.includes("pato")) return "Concentrado Patos";
    if (name.includes("pollo")) return "Concentrado Pollo Engorde";
    return "Concentrado Aves";
  }
  if (group === "Insectos y anélidos" && (name.includes("bsf") || name.includes("mosca"))) {
    return "Mosca Soldado";
  }
  if (group === "Cereales y semillas") {
    if (name.includes("germinado") || name.includes("hidropónico")) return "Maíz Germinado";
    if (name.includes("maíz") && !name.includes("germinado")) return "Maiz en Grano";
    return "Purinas";
  }
  if (group === "Raíces y tubérculos") return "Bore o Raices";
  if (group === "Hojas y forrajes") {
    return name.includes("pasto") || name.includes("alfalfa") ? "Pastos y gramíneas" : "Forraje Verde";
  }
  return "Otro";
}

function collectMissingCriticalFields(entry: RawStandardFeedEntry): string[] {
  const missing: string[] = [];
  if (entry.dryMatterPct === null) missing.push("MS %");
  if (entry.crudeProteinDmPct === null) missing.push("PB % MS");
  if (entry.energyKcalKgDm === null) missing.push("EM kcal/kg MS");
  if (entry.calciumDmPct === null) missing.push("Ca % MS");
  if (entry.availablePhosphorusDmPct === null) missing.push("P disp % MS");
  return missing;
}

/** Construye el item completo del catálogo desde una fila cruda del maestro:
 *  inferencias + enriquecimiento + métricas derivadas (PB tal-cual, campos
 *  críticos faltantes, bloqueo sanitario). Público: lo consume
 *  feed-master-repository.ts para mapear las filas de feed_master_items. */
export function buildStandardFeedItem(row: RawStandardFeedEntry): StandardFeedItem {
  const defaultFeedType = inferDefaultFeedType(row);
  const enrichment = resolveStandardFeedEnrichment({
    id: row.id,
    group: row.group,
    name: row.name,
    botanicalName: row.botanicalName,
    presentation: row.presentation,
    origin: row.origin,
    sanitaryStatus: row.sanitaryStatus,
    preparation: row.preparation,
    risks: row.risks,
    compositionNotes: row.compositionNotes,
    defaultFeedType,
  });
  return {
    ...row,
    defaultCategory: inferDefaultCategory(row),
    defaultFeedType,
    defaultUnit: "kg" as const,
    crudeProteinAsFedPct:
      row.dryMatterPct !== null && row.crudeProteinDmPct !== null
        ? round2((row.crudeProteinDmPct * row.dryMatterPct) / 100)
        : null,
    missingCriticalFields: collectMissingCriticalFields(row),
    isBlocked: row.sanitaryStatus === "NO USAR",
    targetSpecies: enrichment.targetSpecies,
    regionalNames: enrichment.regionalNames,
    description: enrichment.description,
    imageUrl: enrichment.imageUrl,
  };
}

/** Grupos únicos del catálogo pasado, en orden de primera aparición. */
export function deriveFeedGroups(
  catalog: ReadonlyArray<StandardFeedItem>,
): ReadonlyArray<string> {
  return Array.from(new Set(catalog.map((item) => item.group)));
}

export function findByIdInCatalog(
  catalog: ReadonlyArray<StandardFeedItem>,
  id: string | null | undefined,
): StandardFeedItem | null {
  if (!id) return null;
  const normalized = id.trim().toUpperCase();
  return catalog.find((item) => item.id === normalized) ?? null;
}

function normalizeSearch(value: string): string {
  return value.trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("es");
}

export function searchStandardFeedItems(
  query = "",
  options: {
    group?: string;
    species?: string;
    includeBlocked?: boolean;
    sanitaryStatus?: SanitaryStatus;
  } = {},
  catalog: ReadonlyArray<StandardFeedItem>,
): StandardFeedItem[] {
  const normalizedQuery = normalizeSearch(query);
  const normalizedSpecies = options.species && options.species !== "all"
    ? normalizeFeedSpeciesList([options.species])[0]
    : undefined;
  return catalog.filter((item) => {
    if (options.includeBlocked === false && item.isBlocked) return false;
    if (options.group && options.group !== "all" && item.group !== options.group) return false;
    if (options.sanitaryStatus && item.sanitaryStatus !== options.sanitaryStatus) return false;
    if (normalizedSpecies && !item.targetSpecies.includes(normalizedSpecies)) return false;
    if (!normalizedQuery) return true;
    const haystack = normalizeSearch(
      [
        item.id,
        item.name,
        item.botanicalName || "",
        item.group,
        item.presentation || "",
        item.defaultFeedType,
        item.description,
        item.regionalNames.join(" "),
        item.targetSpecies.join(" "),
      ].join(" "),
    );
    return haystack.includes(normalizedQuery);
  });
}

export interface StoredNutritionProfile {
  group?: string | null;
  botanicalName?: string | null;
  presentation?: string | null;
  origin?: string | null;
  preparation?: string | null;
  evidenceQuality?: string | null;
  risks?: string | null;
  sourceUrl?: string | null;
  compositionNotes?: string | null;
  crudeProteinDmPct?: number | null;
  fatDmPct?: number | null;
  totalPhosphorusDmPct?: number | null;
  formulationStatus?: string | null;
}

export interface FeedNutritionSourceInput {
  name?: string | null;
  feedType?: string | null;
  category?: string | null;
  catalogGroup?: string | null;
  standardCatalogId?: string | null;
  sanitaryStatus?: string | null;
  dryMatterPct?: string | number | null;
  crudeProteinPct?: string | number | null;
  energyKcalKgDm?: string | number | null;
  calciumDmPct?: string | number | null;
  availablePhosphorusDmPct?: string | number | null;
  lysineDigDmPct?: string | number | null;
  metCysDigDmPct?: string | number | null;
  crudeFiberDmPct?: string | number | null;
  nutritionProfile?: StoredNutritionProfile | null;
  allowedSpecies?: string[] | null;
  regionalNames?: string[] | null;
  description?: string | null;
  imageUrl?: string | null;
}

function toNumberOrNull(value: unknown): number | null {
  if (value === undefined || value === null || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Combina datos guardados del inventario con el catálogo estándar IG-xxx para evaluación nutricional.
 * Prioriza los valores ingresados por el productor sobre la referencia base.
 * El catálogo se pasa explícitamente (snapshot de feed-master-repository.ts).
 */
export function resolveEffectiveFeedProfile(
  feed: FeedNutritionSourceInput,
  catalog: ReadonlyArray<StandardFeedItem>,
) {
  const std = findByIdInCatalog(catalog, feed.standardCatalogId);
  const profile = (feed.nutritionProfile ?? {}) as StoredNutritionProfile;

  const dryMatterPct = toNumberOrNull(feed.dryMatterPct) ?? std?.dryMatterPct ?? null;
  const crudeProteinAsFedPct = toNumberOrNull(feed.crudeProteinPct);
  const crudeProteinDmPct =
    crudeProteinAsFedPct !== null && dryMatterPct && dryMatterPct > 0
      ? round2((crudeProteinAsFedPct / dryMatterPct) * 100)
      : toNumberOrNull(profile.crudeProteinDmPct) ?? std?.crudeProteinDmPct ?? null;

  const sanitaryStatus =
    (feed.sanitaryStatus as SanitaryStatus | undefined) ??
    std?.sanitaryStatus ??
    null;

  const resolvedGroup = profile.group ?? std?.group ?? feed.catalogGroup ?? null;
  const normalizedSpecies = normalizeFeedSpeciesList(feed.allowedSpecies);
  const effectiveAllowedSpecies =
    normalizedSpecies.length > 0
      ? normalizedSpecies
      : std?.targetSpecies ??
        inferDefaultSpeciesByFeed({
          standardCatalogId: feed.standardCatalogId,
          group: resolvedGroup,
          feedType: feed.feedType,
          name: feed.name,
          sanitaryStatus,
        });
  const normalizedRegional = normalizeRegionalNamesList(feed.regionalNames);
  const effectiveRegionalNames =
    normalizedRegional.length > 0 ? normalizedRegional : std?.regionalNames ?? [];
  const effectiveDescription =
    (typeof feed.description === "string" && feed.description.trim()) ||
    std?.description ||
    profile.compositionNotes ||
    null;
  const effectiveImageUrl =
    (typeof feed.imageUrl === "string" && feed.imageUrl.trim()) ||
    std?.imageUrl ||
    inferDefaultImageByFeed({
      standardCatalogId: feed.standardCatalogId,
      group: resolvedGroup,
      feedType: feed.feedType,
      name: feed.name,
    });

  return {
    standardCatalogId: std?.id ?? (feed.standardCatalogId || null),
    standardItem: std,
    sanitaryStatus,
    dryMatterPct,
    crudeProteinAsFedPct:
      crudeProteinAsFedPct ??
      (crudeProteinDmPct !== null && dryMatterPct !== null
        ? round2((crudeProteinDmPct * dryMatterPct) / 100)
        : null),
    crudeProteinDmPct,
    energyKcalKgDm: toNumberOrNull(feed.energyKcalKgDm) ?? std?.energyKcalKgDm ?? null,
    calciumDmPct: toNumberOrNull(feed.calciumDmPct) ?? std?.calciumDmPct ?? null,
    availablePhosphorusDmPct:
      toNumberOrNull(feed.availablePhosphorusDmPct) ?? std?.availablePhosphorusDmPct ?? null,
    lysineDigDmPct: toNumberOrNull(feed.lysineDigDmPct) ?? std?.lysineDigDmPct ?? null,
    metCysDigDmPct: toNumberOrNull(feed.metCysDigDmPct) ?? std?.metCysDigDmPct ?? null,
    crudeFiberDmPct: toNumberOrNull(feed.crudeFiberDmPct) ?? std?.crudeFiberDmPct ?? null,
    preparation: profile.preparation ?? std?.preparation ?? null,
    risks: profile.risks ?? std?.risks ?? null,
    sourceUrl: profile.sourceUrl ?? std?.sourceUrl ?? null,
    allowedSpecies: effectiveAllowedSpecies,
    regionalNames: effectiveRegionalNames,
    description: effectiveDescription,
    imageUrl: effectiveImageUrl,
  };
}
