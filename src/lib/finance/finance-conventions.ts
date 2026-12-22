// Convenciones del catálogo financiero: tipos escalares y constantes puras
// (labels, sets de clasificación, mapeos legacy) SIN dependencia de las hojas
// RAW ni de la BD. Fase 1 (Ruling 18 / incremento 2): única fuente de estas
// convenciones; los wrappers standard-*-catalog las re-exportan por compatibilidad.
// Los datos del maestro viven en la BD (dump canónico db/seed/finance-master-canonical.sql).

// ─── Tipos escalares — egresos ────────────────────────────────────────────────

export type ExpenseTreatmentType =
  | "VARIABLE"
  | "FIJO"
  | "EXISTENTE_V4"
  | "CAPEX"
  | "BIOLOGICO"
  | "ALIMENTO"
  | "FINANCIERO"
  | "MERMA"
  | "NO_COSTO";

export type ExpenseDriverType = "UNIDAD_MENSUAL" | "EVENTO" | "MES" | "HUEVO_VENDIDO";

// "" = maestro limpio sin banderas de migración (Ruling 17).
export type ExpenseCsvState = "" | "PENDIENTE" | "YA_MODELO_V4" | "NO_OPEX";

export type ExpensePriority = "P1" | "P2";

// ─── Tipos escalares — CAPEX ──────────────────────────────────────────────────

export type CapexClassificationType =
  | "CAPEX_DEPRECIABLE"
  | "CAPEX_NO_DEPRECIABLE"
  | "INTANGIBLE_AMORTIZABLE"
  | "ACTIVO_BIOLOGICO"
  | "INVENTARIO"
  | "OPEX_NO_CAPEX"
  | "FINANCIACION";

export type CapexDestinationType =
  | "Compartido"
  | "Huevos"
  | "Aves/carne"
  | "Reproducción"
  | "Gallinaza/compost";

export type CapexPriority = "P1" | "P2" | "P3";

// "" = maestro limpio sin banderas de migración (Ruling 17).
export type CapexCsvState = "" | "CANDIDATO";

export type LegacyAssetCategory = "equipo" | "herramienta" | "estructura" | "vehiculo" | "otro";

// ─── Constantes — egresos ─────────────────────────────────────────────────────

export const OPEX_TREATMENTS = new Set<ExpenseTreatmentType>(["VARIABLE", "FIJO", "EXISTENTE_V4"]);

export const TREATMENT_LABELS: Record<ExpenseTreatmentType, string> = {
  VARIABLE: "OPEX Variable",
  FIJO: "OPEX Fijo",
  EXISTENTE_V4: "OPEX Producción / V4",
  CAPEX: "CapEx / Inversión",
  BIOLOGICO: "Activo Biológico",
  ALIMENTO: "Alimentación (módulo)",
  FINANCIERO: "Financiero / Fiscal",
  MERMA: "Pérdida / Merma",
  NO_COSTO: "No atribuible al ave",
};

export const DRIVER_LABELS: Record<ExpenseDriverType, string> = {
  UNIDAD_MENSUAL: "Por unidad / mes",
  MES: "Cargo mensual fijo",
  EVENTO: "Por evento",
  HUEVO_VENDIDO: "Por huevo vendido",
};

/** Familias operativas de consumo rápido en campo (1 toque en QuickCapture y móviles). */
export const QUICK_CAPTURE_STANDARD_FAMILY_NAMES = [
  "01 Sanidad preventiva",
  "03 Bioseguridad",
  "04 Cama y limpieza",
  "06 Energía y clima",
  "07 Equipos e infraestructura",
  "08 Clasificación y empaque",
  "14 Comercialización",
  "15 Transporte y logística",
  "16 Administración y TIC",
] as const;

export const LEGACY_EXPENSE_CATEGORY_TO_FAMILY: Record<string, { family: string; defaultCatalogId?: string; treatment?: ExpenseTreatmentType }> = {
  "control sanitario": { family: "01 Sanidad preventiva", defaultCatalogId: "CST-001", treatment: "VARIABLE" },
  "compra de insumos": { family: "03 Bioseguridad", treatment: "VARIABLE" },
  "mantenimiento": { family: "07 Equipos e infraestructura", treatment: "VARIABLE" },
  "servicios (agua/luz)": { family: "06 Energía y clima", treatment: "VARIABLE" },
  "servicios": { family: "06 Energía y clima", treatment: "VARIABLE" },
  "energia / servicios": { family: "06 Energía y clima", treatment: "VARIABLE" },
  "mano de obra": { family: "Mano de obra (Nómina / jornales)", treatment: "FIJO" },
  "compra de gallinas": { family: "23 Activo biológico", defaultCatalogId: "CST-269", treatment: "BIOLOGICO" },
  "compra de animales": { family: "23 Activo biológico", defaultCatalogId: "CST-270", treatment: "BIOLOGICO" },
  "equipamiento": { family: "22 Activos / inversión", treatment: "CAPEX" },
  "infraestructura": { family: "22 Activos / inversión", treatment: "CAPEX" },
  "compra de alimento": { family: "24 Alimentación (en otro módulo)", defaultCatalogId: "CST-278", treatment: "ALIMENTO" },
  "transporte": { family: "15 Transporte y logística", treatment: "VARIABLE" },
  "comercializacion": { family: "14 Comercialización", treatment: "VARIABLE" },
  "otro egreso": { family: "16 Administración y TIC", treatment: "FIJO" },
  "otros gastos": { family: "16 Administración y TIC", treatment: "FIJO" },
};

// ─── Constantes — CAPEX ───────────────────────────────────────────────────────

export const PHYSICAL_CAPEX_CLASSIFICATIONS = new Set<CapexClassificationType>([
  "CAPEX_DEPRECIABLE",
  "CAPEX_NO_DEPRECIABLE",
  "INTANGIBLE_AMORTIZABLE",
]);

export const DEPRECIABLE_CAPEX_CLASSIFICATIONS = new Set<CapexClassificationType>([
  "CAPEX_DEPRECIABLE",
  "INTANGIBLE_AMORTIZABLE",
]);

export const NON_CAPEX_FRONTIER_CLASSIFICATIONS = new Set<CapexClassificationType>([
  "ACTIVO_BIOLOGICO",
  "INVENTARIO",
  "OPEX_NO_CAPEX",
  "FINANCIACION",
]);

export const CAPEX_CLASSIFICATION_LABELS: Record<CapexClassificationType, string> = {
  CAPEX_DEPRECIABLE: "CapEx Depreciable",
  CAPEX_NO_DEPRECIABLE: "CapEx No Depreciable (Terreno)",
  INTANGIBLE_AMORTIZABLE: "Intangible Amortizable",
  ACTIVO_BIOLOGICO: "Frontera: Activo Biológico",
  INVENTARIO: "Frontera: Inventario",
  OPEX_NO_CAPEX: "Frontera: Gasto OPEX",
  FINANCIACION: "Frontera: Financiación (Deuda)",
};

export const CAPEX_DESTINATIONS: readonly CapexDestinationType[] = [
  "Compartido",
  "Huevos",
  "Aves/carne",
  "Reproducción",
  "Gallinaza/compost",
];

export const CAPEX_DESTINATION_LABELS: Record<CapexDestinationType, string> = {
  Compartido: "Compartido (multidestino)",
  Huevos: "Huevos (postura)",
  "Aves/carne": "Aves / Carne (engorde)",
  Reproducción: "Reproducción e incubación",
  "Gallinaza/compost": "Gallinaza y compostaje",
};

export const LEGACY_ASSET_CATEGORY_LABELS: Record<LegacyAssetCategory, string> = {
  equipo: "Equipo / maquinaria",
  estructura: "Estructura / infraestructura",
  herramienta: "Herramienta durable",
  vehiculo: "Vehículo / transporte",
  otro: "Otro / intangible",
};