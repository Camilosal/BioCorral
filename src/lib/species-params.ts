import speciesReferences from "@/lib/configuration/species-references.json";

/**
 * Parámetros biológicos de referencia por especie.
 * Costos y precios se administran desde Catálogos y no se inicializan con tarifas fijas.
 */

export interface SpeciesProductionParams {
  species: string;
  breed: string;
  label: string;
  icon: string;
  cycleWeeks: number;
  cycleDays: number;
  targetWeightKg: number;
  carcassYieldPercent: number;
  dailyFeedGPerHead: number;
  feedCostPerKgCOP: number;
  initialUnitCostCOP?: number;
  pointOfLayUnitValueCOP?: number;
  breederUnitValueCOP?: number;
  feedConversionRatio: number;
  marketPriceKgCanalCOP: number;
  marketPriceEggUnitCOP?: number;
  eggsPerDayPerFemale?: number;
  systemType: string;
  notes: string;
}

export const SPECIES_PARAMS: SpeciesProductionParams[] = speciesReferences;

/** Datos biológicos de respaldo sin precios ni costos; los valores económicos vienen del catálogo. */
export const SPECIES_BIOLOGY_FALLBACKS: SpeciesProductionParams[] = SPECIES_PARAMS.map((item) => ({
  ...item,
  feedCostPerKgCOP: 0,
  initialUnitCostCOP: undefined,
  pointOfLayUnitValueCOP: undefined,
  breederUnitValueCOP: undefined,
  marketPriceKgCanalCOP: 0,
  marketPriceEggUnitCOP: undefined,
}));

export const MASTER_SPECIES_BIOLOGY = {
  gallina: {
    rearingWeeks: [15, 18] as const,
    layingEndWeek: 100,
    dailyFeedG: 112,
  },
  pollo: {
    cycleDaysRange: [35, 49] as const,
    weighDays: [7, 14, 21, 28, 35, 42] as const,
  },
  codorniz: {
    incubationDaysRange: [16, 18] as const,
    stopTurningDay: 14,
    layingStartWeek: 6,
    dailyFeedGRange: [23, 25] as const,
  },
  pato: {
    incubationDaysRange: [28, 30] as const,
    pekinCycleWeeksRange: [7, 9] as const,
    pekinOptimalHarvestDays: [49, 56] as const,
    restrictedBathNote: "Baño restringido después de las 2 semanas para evitar enfriamiento y desperdicio de ración.",
  },
  conejo: {
    gestationDaysRange: [31, 32] as const,
    palpationDay: 18,
    nestboxDay: 26,
    weaningDaysRange: [21, 40] as const,
  },
  cuy: {
    gestationDaysRange: [64, 68] as const,
    weaningAndSexingDaysRange: [15, 18] as const,
    fatteningDaysRange: [75, 90] as const,
  },
} as const;

/** Obtiene los parámetros de la especie por defecto (primer registro que coincide) */
export function getSpeciesParams(species: string, breed?: string): SpeciesProductionParams | undefined {
  if (breed) {
    const exact = SPECIES_PARAMS.find(
      (p) => p.species === species && p.breed.toLowerCase().includes(breed.toLowerCase())
    );
    if (exact) return exact;
  }
  return SPECIES_PARAMS.find((p) => p.species === species);
}

/** Devuelve todos los parámetros de una especie (puede haber varias razas) */
export function getAllSpeciesParams(species: string): SpeciesProductionParams[] {
  return SPECIES_PARAMS.filter((p) => p.species === species);
}

/**
 * Peso de huevo de referencia por especie, en gramos. Es un valor de referencia zootécnica, no una medición de
 * la granja: se usa solo cuando la finca no ha pesado ningún huevo de esa especie, y viaja como supuesto.
 */
export const PESO_HUEVO_REFERENCIA_G: Record<string, number> = { gallina: 60, codorniz: 10, pato: 70 };

/**
 * Calculadora de rentabilidad de un lote
 */
export interface LoteProfitCalc {
  kgAlimentoTotal: number;
  costoAlimentoTotal: number;
  costoAlimentoPorCabeza: number;
  kgCanalTotal: number;
  kgCanalAutoconsumo: number;
  kgCanalExcedente: number;
  ingresoExcedentes: number;
  ahorroAutoconsumo: number;
  costoTotal: number;
  margenNeto: number;
  margenPorcentaje: number;
  roiDias: number;
}

export function calcularRentabilidadLote(
  params: SpeciesProductionParams,
  quantity: number,
  acquisitionCostCOP: number = 0,
  headsAutoconsumo: number = 0,
  headsExcedente?: number
): LoteProfitCalc {
  const heads = quantity;
  const exc = headsExcedente ?? Math.max(0, heads - headsAutoconsumo);

  const kgAlimentoPorCabeza = params.cycleDays * params.dailyFeedGPerHead / 1000;
  const kgAlimentoTotal = kgAlimentoPorCabeza * heads;
  const costoAlimentoPorCabeza = kgAlimentoPorCabeza * params.feedCostPerKgCOP;
  const costoAlimentoTotal = costoAlimentoPorCabeza * heads;

  const kgCanalPorCabeza = params.targetWeightKg * (params.carcassYieldPercent / 100);
  const kgCanalTotal = kgCanalPorCabeza * heads;
  const kgCanalAutoconsumo = kgCanalPorCabeza * headsAutoconsumo;
  const kgCanalExcedente = kgCanalPorCabeza * exc;

  const ingresoExcedentes = kgCanalExcedente * params.marketPriceKgCanalCOP;
  const ahorroAutoconsumo = kgCanalAutoconsumo * params.marketPriceKgCanalCOP;

  const costoTotal = costoAlimentoTotal + acquisitionCostCOP;
  const margenNeto = ingresoExcedentes + ahorroAutoconsumo - costoTotal;
  const margenPorcentaje = costoTotal > 0 ? (margenNeto / costoTotal) * 100 : 0;
  const roiDias = params.cycleDays;

  return {
    kgAlimentoTotal,
    costoAlimentoTotal,
    costoAlimentoPorCabeza,
    kgCanalTotal,
    kgCanalAutoconsumo,
    kgCanalExcedente,
    ingresoExcedentes,
    ahorroAutoconsumo,
    costoTotal,
    margenNeto,
    margenPorcentaje,
    roiDias,
  };
}

/** Icono de especie */
export const SPECIES_ICON: Record<string, string> = {
  gallina: "hen",
  pollo: "rooster",
  codorniz: "egg",
  pato: "duck",
  conejo: "rabbit",
};

/** Label legible de especie */
export const SPECIES_LABEL: Record<string, string> = {
  gallina: "Gallina",
  pollo: "Pollo",
  codorniz: "Codorniz",
  pato: "Pato",
  conejo: "Conejo",
};

