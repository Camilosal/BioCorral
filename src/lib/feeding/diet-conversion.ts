/**
 * Conversión alimenticia estimada de una ración formulada (calculadora, paso C2).
 *
 * La idea defendible, y nada más: el ave come hasta cubrir su necesidad de energía metabolizable, así que para
 * la MISMA producción (un kilo de peso vivo ganado, o un kilo de huevo) el alimento necesario es inversamente
 * proporcional a la densidad energética del alimento. De ahí sale un solo cociente:
 *
 *   FCR_ración = FCR_referencia × (kcal/kg tal cual de la referencia ÷ kcal/kg tal cual de la ración)
 *
 * Con `kcal/kg tal cual = kcal/kg MS × %MS / 100`, que es la única conversión de base que existe entre las dos
 * formas de vender el alimento. Todo lo demás —la ganancia, los kilos de huevo— se cancela en el cociente.
 *
 * Qué NO hace: no inventa una referencia. `params_especie.feed_conversion_ratio` es una **meta de raza** y no
 * va acompañada de la dieta con la que se midió, así que escalarla por la energía de otra ración sería fabricar
 * el denominador. Sin densidad de referencia conocida este módulo devuelve `null` y la pantalla muestra «—»,
 * igual que hace el resto de la app (ver `src/lib/glosario.ts`, entrada de conversión alimenticia).
 */
import type { PerfilRacion } from "@/lib/feeding/diet-formulator";

/** Densidad energética en las dos bases que hay que reconciliar: el nutriente se declara en seco, el alimento se compra tal cual. */
export interface DensidadEnergetica {
  energiaKcalKgDm: number;
  materiaSecaPct: number;
}

/** kcal por kilo de alimento comprado (tal cual). Un forraje al 20 % de MS entrega una fracción de lo que promete su base seca. */
export function kcalPorKilogramoTalCual(d: DensidadEnergetica): number {
  return (d.energiaKcalKgDm * d.materiaSecaPct) / 100;
}

export interface ConversionEstimada {
  fcrReferencia: number;
  fcrEstimada: number;
  /** `densidad_referencia / densidad_ración`: 1 significa que la ración_empata la energía de lo ya medido. */
  factor: number;
  densidadReferencia: number;
  densidadRacion: number;
  /** La aritmética con los números puestos, para que el usuario pueda verificarla sin creerle al software. */
  formula: string;
}

/**
 * Escala una conversión medida hacia la ración propuesta. `referencia` es la dieta real que produjo ese FCR;
 * sin ella no hay estimación posible, y este módulo lo dice devolviendo `null` en vez de adivinar.
 */
export function escalarConversion(args: {
  fcrReferencia: number;
  referencia: DensidadEnergetica | null;
  racion: Pick<PerfilRacion, "energiaKcalKgDm" | "materiaSecaPct">;
}): ConversionEstimada | null {
  const { fcrReferencia, referencia, racion } = args;
  if (!Number.isFinite(fcrReferencia) || fcrReferencia <= 0 || referencia === null) return null;
  const densidadReferencia = kcalPorKilogramoTalCual(referencia);
  const densidadRacion = kcalPorKilogramoTalCual({
    energiaKcalKgDm: racion.energiaKcalKgDm, materiaSecaPct: racion.materiaSecaPct,
  });
  if (densidadReferencia <= 0 || densidadRacion <= 0) return null;
  const factor = densidadReferencia / densidadRacion;
  const redondear = (v: number) => Math.round(v * 10000) / 10000;
  return {
    fcrReferencia,
    fcrEstimada: fcrReferencia * factor,
    factor,
    densidadReferencia,
    densidadRacion,
    formula: `${fcrReferencia} × (${redondear(densidadReferencia)} ÷ ${redondear(densidadRacion)}) = ${redondear(fcrReferencia * factor)}`,
  };
}

/**
 * Lo que cuesta un kilo de producto. En carne es `FCR × $/kg de alimento`; en huevo el mismo producto da
 * `$/kg de huevo` porque la conversión ya está expresada en kilos de alimento por kilo de huevo. Una sola
 * fórmula para los dos casos: la segunda cifra no es una analogía, es la misma multiplicación.
 */
export function costoPorKiloDeProducto(conversion: number, costoKgTalCual: number): number | null {
  if (!Number.isFinite(conversion) || !Number.isFinite(costoKgTalCual) || conversion <= 0 || costoKgTalCual <= 0) return null;
  return conversion * costoKgTalCual;
}

/**
 * Control de plausibilidad: la ingesta calculada debe caer en la ventana que la etapa declara
 * (`dailyIntakeMinG` / `dailyIntakeMaxG` de `stage-nutrition-references.json`). Una ración «óptima» que exige
 * comer 400 g/día con una gallina de 125 g declarados no es óptima: es un modelo equivocado.
 */
export function revisarIngesta(args: {
  gramosDia: number;
  minG: number;
  maxG: number;
}): { dentro: boolean; texto: string } {
  const { gramosDia, minG, maxG } = args;
  const dentro = gramosDia >= minG - 1e-6 && gramosDia <= maxG + 1e-6;
  return {
    dentro,
    texto: dentro
      ? `${Math.round(gramosDia)} g/día cae dentro de la ventana de la etapa (${minG}–${maxG} g).`
      : `${Math.round(gramosDia)} g/día está fuera de la ventana de la etapa (${minG}–${maxG} g): la mezcla cumple los rangos pero no la ingesta real del ave.`,
  };
}

/**
 * Ingesta diaria que hace falta para la misma energía que la referencia, expresada en gramos tal cual. Se usa
 * como entrada de `revisarIngesta` y como cifra de consumo del lote.
 */
export function gramosDiaParaLaMismaEnergia(args: {
  gramosDiaReferencia: number;
  referencia: DensidadEnergetica;
  racion: Pick<PerfilRacion, "energiaKcalKgDm" | "materiaSecaPct">;
}): number {
  const densidadRacion = kcalPorKilogramoTalCual({
    energiaKcalKgDm: args.racion.energiaKcalKgDm, materiaSecaPct: args.racion.materiaSecaPct,
  });
  if (densidadRacion <= 0) return 0;
  return args.gramosDiaReferencia * (kcalPorKilogramoTalCual(args.referencia) / densidadRacion);
}
