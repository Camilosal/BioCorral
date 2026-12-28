// src/lib/feeding/racion-rebano.ts
/**
 * Dinero del rebaño sobre la ración calculada (spec §7.6). Puro y sin imports de servidor ni del maestro: lo
 * usan las dos pantallas y el número de aves nunca sale del navegador. Aquí vive también `KILOS_POR_BULTO`,
 * la única fuente del 40: el bulto es la unidad que el productor compra, y el lado cliente no debe arrastrar
 * el módulo que consulta la base de datos.
 */

export const KILOS_POR_BULTO = 40;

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
  bultosAlMes: number;
  /** Días que rinde un bulto preparado para TODO el rebaño. `null` si no hay nada que comprar. */
  diasPorBulto: number | null;
} {
  const animales = Math.max(1, Math.floor(args.animales));
  const gramosDelRebano = args.gramosCompradosAnimalDia * animales;
  const costoDia = args.costoAnimalDia * animales;
  return {
    costoDia,
    costoMes: costoDia * 30, // «al mes» en la copia es mes de 30 días, no el calendario.
    bultosAlMes: (gramosDelRebano * 30) / (KILOS_POR_BULTO * 1000),
    diasPorBulto: gramosDelRebano > 0 ? (KILOS_POR_BULTO * 1000) / gramosDelRebano : null,
  };
}
