import { VALID_FARM_PURPOSES, type FarmPurposeKey, type ProducerScale } from "./onboarding";

export const LEGACY_ONBOARDING_DRAFT_PREFIX = "gallinero:onboarding_draft:v1:";

export interface LegacyUnitDraft {
  id: string;
  nombreInstalacion: string;
  tipoInstalacion: string;
  especie: string;
  codigoLote: string;
  lineaGenetica: string;
  edadValor: string;
  edadUnidad: "dias" | "semanas" | "meses";
  edadActualDias: string;
  cantidadVivaHoy: string;
  saldoConcentradoBultos40kg: string;
  proposito: "engorde_carne" | "postura_huevo" | "pie_cria" | "mixto";
}

export interface LegacyOnboardingDraft {
  step?: 1 | 2 | 3;
  nombrePredio?: string;
  ciudad?: string;
  altitudMsnm?: string;
  administrador?: string;
  fechaInicio?: string;
  purposes?: FarmPurposeKey[];
  primaryPurpose?: FarmPurposeKey | null;
  escala?: ProducerScale;
  selectedSpecies?: string[];
  solicitaReporteFormal?: boolean;
  unidades?: LegacyUnitDraft[];
  nombreAlimento?: string;
  bultos40kg?: string;
  kgAdicional?: string;
  costoPorBulto40kg?: string;
}

export type LegacyOnboardingDraftInspection =
  | { kind: "absent" }
  | { kind: "available"; key: string; draft: LegacyOnboardingDraft }
  | { kind: "invalid"; key: string }
  | { kind: "unavailable" };

export interface LegacyDraftStorage {
  getItem(key: string): string | null;
  removeItem(key: string): void;
}

const SPECIES_KEYS = ["gallina", "pollo", "codorniz", "pato", "conejo", "cuy"] as const;
const UNIT_PURPOSES = ["engorde_carne", "postura_huevo", "pie_cria", "mixto"] as const;
const AGE_UNITS = ["dias", "semanas", "meses"] as const;
const DRAFT_KEYS = new Set([
  "step", "nombrePredio", "ciudad", "altitudMsnm", "administrador", "fechaInicio", "purposes",
  "primaryPurpose", "escala", "selectedSpecies", "solicitaReporteFormal", "unidades", "nombreAlimento",
  "bultos40kg", "kgAdicional", "costoPorBulto40kg",
]);
const UNIT_KEYS = new Set([
  "id", "nombreInstalacion", "tipoInstalacion", "especie", "codigoLote", "lineaGenetica", "edadValor",
  "edadUnidad", "edadActualDias", "cantidadVivaHoy", "saldoConcentradoBultos40kg", "proposito",
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readText(value: unknown, optional = true): string | undefined | null {
  if (value === undefined && optional) return undefined;
  if (typeof value !== "string" || value.length > 500) return null;
  return value;
}

function readPurpose(value: unknown): FarmPurposeKey | null {
  return typeof value === "string" && (VALID_FARM_PURPOSES as readonly string[]).includes(value)
    ? value as FarmPurposeKey
    : null;
}

function parseUnit(value: unknown): LegacyUnitDraft | null {
  if (!isRecord(value) || Object.keys(value).some((key) => !UNIT_KEYS.has(key))) return null;
  const textKeys = [
    "id", "nombreInstalacion", "tipoInstalacion", "especie", "codigoLote", "lineaGenetica", "edadValor",
    "edadActualDias", "cantidadVivaHoy", "saldoConcentradoBultos40kg",
  ] as const;
  const texts: Record<string, string> = {};
  for (const key of textKeys) {
    const parsed = readText(value[key], false);
    if (parsed === null) return null;
    texts[key] = parsed ?? "";
  }
  if (!(SPECIES_KEYS as readonly string[]).includes(texts.especie)) return null;
  if (!(AGE_UNITS as readonly unknown[]).includes(value.edadUnidad)) return null;
  if (!(UNIT_PURPOSES as readonly unknown[]).includes(value.proposito)) return null;
  return {
    ...(texts as Pick<LegacyUnitDraft, typeof textKeys[number]>),
    edadUnidad: value.edadUnidad as LegacyUnitDraft["edadUnidad"],
    proposito: value.proposito as LegacyUnitDraft["proposito"],
  };
}

function parseDraft(value: unknown): LegacyOnboardingDraft | null {
  if (!isRecord(value) || Object.keys(value).some((key) => !DRAFT_KEYS.has(key))) return null;
  const draft: LegacyOnboardingDraft = {};
  if (value.step !== undefined) {
    if (value.step !== 1 && value.step !== 2 && value.step !== 3) return null;
    draft.step = value.step;
  }
  for (const key of ["nombrePredio", "ciudad", "altitudMsnm", "administrador", "fechaInicio", "nombreAlimento", "bultos40kg", "kgAdicional", "costoPorBulto40kg"] as const) {
    const parsed = readText(value[key]);
    if (parsed === null) return null;
    if (parsed !== undefined) draft[key] = parsed;
  }
  if (value.purposes !== undefined) {
    if (!Array.isArray(value.purposes) || value.purposes.length > VALID_FARM_PURPOSES.length) return null;
    const purposes = value.purposes.map(readPurpose);
    if (purposes.some((purpose) => purpose === null)) return null;
    draft.purposes = purposes as FarmPurposeKey[];
  }
  if (value.primaryPurpose !== undefined) {
    if (value.primaryPurpose !== null) {
      const purpose = readPurpose(value.primaryPurpose);
      if (!purpose) return null;
      draft.primaryPurpose = purpose;
    } else {
      draft.primaryPurpose = null;
    }
  }
  if (value.escala !== undefined) {
    if (value.escala !== "PEQUENO" && value.escala !== "MEDIANO") return null;
    draft.escala = value.escala as ProducerScale;
  }
  if (value.selectedSpecies !== undefined) {
    if (!Array.isArray(value.selectedSpecies) || value.selectedSpecies.length > SPECIES_KEYS.length) return null;
    if (value.selectedSpecies.some((item) => typeof item !== "string" || !(SPECIES_KEYS as readonly string[]).includes(item))) return null;
    draft.selectedSpecies = value.selectedSpecies as string[];
  }
  if (value.solicitaReporteFormal !== undefined) {
    if (typeof value.solicitaReporteFormal !== "boolean") return null;
    draft.solicitaReporteFormal = value.solicitaReporteFormal;
  }
  if (value.unidades !== undefined) {
    if (!Array.isArray(value.unidades) || value.unidades.length > 100) return null;
    const unidades = value.unidades.map(parseUnit);
    if (unidades.some((unit) => unit === null)) return null;
    draft.unidades = unidades as LegacyUnitDraft[];
  }
  return draft;
}

export function legacyOnboardingDraftKey(farmId: string): string {
  return `${LEGACY_ONBOARDING_DRAFT_PREFIX}${farmId}`;
}

export function inspectLegacyOnboardingDraft(
  farmId: string,
  storage: LegacyDraftStorage,
): LegacyOnboardingDraftInspection {
  const key = legacyOnboardingDraftKey(farmId);
  let raw: string | null;
  try {
    raw = storage.getItem(key);
  } catch {
    return { kind: "unavailable" };
  }
  if (raw === null) return { kind: "absent" };
  try {
    const draft = parseDraft(JSON.parse(raw));
    return draft ? { kind: "available", key, draft } : { kind: "invalid", key };
  } catch {
    return { kind: "invalid", key };
  }
}

export function discardLegacyOnboardingDraft(key: string, storage: LegacyDraftStorage): boolean {
  try {
    storage.removeItem(key);
    return storage.getItem(key) === null;
  } catch {
    return false;
  }
}
