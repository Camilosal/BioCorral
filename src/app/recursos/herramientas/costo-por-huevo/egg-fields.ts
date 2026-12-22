import type { FieldGroup, FieldKey, RawValues } from "../punto-de-equilibrio/calculator-model";

/**
 * Las llaves que esta calculadora sí pregunta. Es una lista corta y deliberada: todo lo que entra
 * por la línea de carne (aves, canal, empaque y reparto) no existe aquí, porque el ejercicio es
 * cuánto cuesta un huevo cuando el galpón solo produce huevos.
 */
export const EGG_FIELD_KEYS: FieldKey[] = [
  "avesPonedoras",
  "posturaPct",
  "dias",
  "comercializadoPct",
  "gramosCompradosPorAveDia",
  "precioKgConcentrado",
  "gramosPropiosPorAveDia",
  "precioKgPropio",
  "insumos",
  "empaqueHuevoUnidad",
  "manoObra",
  "galpon",
  "ruta",
  "depreciacion",
  "precioCubeta",
];

/** Sin la línea de carne no hay nada que repartir, así que el bloque de reparto tampoco aparece. */
export const EGG_GROUP_ORDER: FieldGroup[] = [
  "plantel",
  "alimento",
  "gastoAves",
  "gastoPeriodo",
  "ventas",
];

const CARNE_KEYS: FieldKey[] = [
  "avesCarne",
  "pesoCanalAve",
  "precioKgCanal",
  "empaqueCarneUnidad",
  "repartoCarnePct",
];

/**
 * Vacía las entradas de carne en lugar de esconder los campos: si el estado guardara un valor viejo,
 * el costo del huevo aparecería repartido con una línea que la persona nunca vio.
 */
export const soloHuevos = (raw: RawValues): RawValues => {
  const limpio = { ...raw };
  for (const key of CARNE_KEYS) limpio[key] = "";
  return limpio;
};
