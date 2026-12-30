// src/lib/feeding/racion-rebano.ts
/**
 * Dinero del rebaño sobre la ración calculada (spec §7.6). Puro y sin imports de servidor ni del maestro: lo
 * usan las dos pantallas y el número de aves nunca sale del navegador. Todo en kilos: no todo se compra en saco
 * de 40 kg, así que el kilo es la única unidad de compra que este módulo conoce.
 */

/** «Al mes» en toda la copia es mes de 30 días, no el calendario. Una sola vez, para que ninguna pantalla lo re-invente. */
export const DIAS_DEL_MES = 30;

export function resumenRebano(args: {
  /** CostoReferencial.animalDia de la ración calculada. */
  costoAnimalDia: number;
  /** Suma de `gramosPorAnimalDia` de las filas NO `deLaFinca` (lo que hay que comprar). */
  gramosCompradosAnimalDia: number;
  /** >= 1; se trunca hacia abajo (medias aves no comen media ración distinta). */
  animales: number;
}): {
  costoDia: number;
  costoMes: number;
  /** Kilos que hay que comprar al mes para todo el rebaño. */
  kilosAlMes: number;
} {
  const animales = Math.max(1, Math.floor(args.animales));
  const gramosDelRebano = args.gramosCompradosAnimalDia * animales;
  const costoDia = args.costoAnimalDia * animales;
  return {
    costoDia,
    costoMes: costoDia * DIAS_DEL_MES,
    kilosAlMes: (gramosDelRebano * DIAS_DEL_MES) / 1000,
  };
}
