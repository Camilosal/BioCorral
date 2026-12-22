export const NORMATIVE_CATALOG_VERSION = "2026.11-REV3";

export type NormativeDocumentKind = "norma" | "estandar" | "guia";

export type NormativeLegalBinding =
  | "obligatoria_legal"
  | "norma_tecnica_voluntaria"
  | "estandar_referencia"
  | "guia_tecnica";

export type NormativeVerificationStatus =
  | "pendiente"
  | "verificado"
  | "reemplazado"
  | "derogado";

export type NormativeSourceKind =
  | "documento_especifico"
  | "portal_oficial"
  | "norma_paga_referencia";

export interface NormativeCatalogItem {
  id: string;
  code: string;
  kind: NormativeDocumentKind;
  kindLabel: string;
  legalBinding: NormativeLegalBinding;
  authority: string;
  jurisdiction: string;
  title: string;
  version: string;
  applicableScope: string;
  publishedAt?: string | null;
  effectiveFrom?: string | null;
  /** Fecha real de verificación documental (null mientras siga pendiente de revisión). */
  lastVerifiedAt: string | null;
  verifiedBy: string | null;
  verificationStatus: NormativeVerificationStatus;
  verificationNote?: string;
  sourceKind: NormativeSourceKind;
  updateFrequencyLabel: string;
  species: string[];
  module: string;
  moduleLabel: string;
  appRoute: string;
  appRouteLabel: string;
  sourceUrl: string;
  sourceLabel: string;
  summary: string;
  keyReferences: string[];
  complianceChecklist: string[];
  ginaPrompts: string[];
  isCustom?: boolean;
}

export interface NormativeCatalogMeta {
  version: string;
  /** Última sincronización técnica del catálogo / caché. */
  lastSyncAt: string | null;
  /** Última comprobación técnica de disponibilidad de fuentes. */
  lastSourceCheckedAt: string | null;
  /** Alias de compatibilidad hacia la última sincronización técnica (no representa verificación jurídica). */
  lastCheckedAt: string;
  updateFrequencyLabel: string;
  totalItems: number;
  verifiedCount: number;
  pendingCount: number;
  countsByKind: Record<NormativeDocumentKind, number>;
  items: NormativeCatalogItem[];
}

export function buildNormativeCatalogMeta(
  baseItems: NormativeCatalogItem[],
  customItems: NormativeCatalogItem[],
  opts: {
    version: string;
    lastSyncIso?: string | null;
    lastSourceCheckedIso?: string | null;
  },
): NormativeCatalogMeta {
  const normalizedSyncAt =
    opts.lastSyncIso && /^\d{4}-\d{2}-\d{2}/.test(opts.lastSyncIso)
      ? opts.lastSyncIso.slice(0, 10)
      : null;
  const normalizedCheckedAt =
    opts.lastSourceCheckedIso && /^\d{4}-\d{2}-\d{2}/.test(opts.lastSourceCheckedIso)
      ? opts.lastSourceCheckedIso.slice(0, 10)
      : normalizedSyncAt;

  const normalizedCustom: NormativeCatalogItem[] = customItems.map((item) => ({
    ...item,
    legalBinding: item.legalBinding ?? (item.kind === "norma" ? "obligatoria_legal" : item.kind === "estandar" ? "estandar_referencia" : "guia_tecnica"),
    jurisdiction: item.jurisdiction || "Colombia",
    applicableScope: item.applicableScope || "Definido por protocolo propio de la granja.",
    lastVerifiedAt: item.lastVerifiedAt ?? null,
    verifiedBy: item.verifiedBy ?? (item.lastVerifiedAt ? "Registro propio de granja" : null),
    verificationStatus: item.verificationStatus ?? (item.lastVerifiedAt ? "verificado" : "pendiente"),
    sourceKind: item.sourceKind ?? "documento_especifico",
    isCustom: true,
  }));

  // Nunca sobrescribir lastVerifiedAt ni verificationStatus al sincronizar caché o consultar la lista.
  const items = [...normalizedCustom, ...baseItems.map((item) => ({ ...item }))];

  const countsByKind: Record<NormativeDocumentKind, number> = {
    norma: items.filter((i) => i.kind === "norma").length,
    estandar: items.filter((i) => i.kind === "estandar").length,
    guia: items.filter((i) => i.kind === "guia").length,
  };

  const verifiedCount = items.filter((i) => i.verificationStatus === "verificado").length;
  const pendingCount = items.filter((i) => i.verificationStatus === "pendiente").length;

  return {
    version: opts.version,
    lastSyncAt: normalizedSyncAt,
    lastSourceCheckedAt: normalizedCheckedAt,
    lastCheckedAt: normalizedSyncAt ?? "",
    updateFrequencyLabel: "Sincronización semanal (7 días) · Revisión documental independiente",
    totalItems: items.length,
    verifiedCount,
    pendingCount,
    countsByKind,
    items,
  };
}
