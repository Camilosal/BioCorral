// src/lib/feeding/racion-rebano.ts
/**
 * Dinero del rebaño sobre la ración calculada (spec §7.6). Puro y sin imports de servidor ni del maestro: lo
 * usan las dos pantallas y el número de aves nunca sale del navegador. Todo en kilos: no todo se compra en saco
 * de 40 kg, así que el kilo es la única unidad de compra que este módulo conoce.
 */

/** «Al mes» en toda la copia es mes de 30 días, no el calendario. Una sola vez, para que ninguna pantalla lo re-invente. */
export const DIAS_DEL_MES = 30;

/**
 * Lo que cuesta alimentar a un animal un día con esta mezcla. Está acá y no escrito en cada pantalla porque la
 * pública arma su `CostoReferencial` y el formulador su tarjeta con la misma multiplicación: dos formas de
 * decirla son dos números distintos en cuanto alguien redondea por su lado.
 */
export const costoAnimalDia = (costoKgTalCual: number, gramosTalCualPorAnimalDia: number): number =>
  (costoKgTalCual * gramosTalCualPorAnimalDia) / 1000;

export interface ResumenRebano {
  /** `null` cuando no se pasó dinero: el lote se puede escalar en kilos aunque el rol no lea precios. */
  costoDia: number | null;
  costoMes: number | null;
  /** Kilos que hay que comprar al mes para todo el rebaño. */
  kilosAlMes: number;
  /** Kilos que ya salen de la finca: van aparte para que la suma de ambos sea la ración completa. */
  kilosFincaAlMes: number;
  /** Las dos mitades de `costoMes`, redondeadas a pesos y calculadas como `total − finca`: lo que se muestra
   *  cuadra contra el total, en vez de diferir por un redondeo cada mitad por su lado. */
  plataFincaMes: number | null;
  plataCompraMes: number | null;
}

export function resumenRebano(args: {
  /** CostoReferencial.animalDia de la ración calculada; `null` si el rol no lee los precios de compra. */
  costoAnimalDia: number | null;
  /** Gramos por animal y día repartidos entre lo que se compra y lo que se cría. */
  gramos: { compra: number; finca: number };
  /** `PerfilRacion.cuotaFrescaCosto`: la fracción del costo que aportan las filas de finca, dicha por el motor. */
  cuotaFrescaCosto: number;
  /** >= 1; se trunca hacia abajo (medias aves no comen media ración distinta). */
  animales: number;
}): ResumenRebano {
  const animales = Math.max(1, Math.floor(args.animales));
  const kilosDe = (gramosPorAnimalDia: number) => (gramosPorAnimalDia * animales * DIAS_DEL_MES) / 1000;
  const costoMes = args.costoAnimalDia === null ? null : args.costoAnimalDia * animales * DIAS_DEL_MES;
  const plataFincaMes = costoMes === null ? null : Math.round(costoMes * args.cuotaFrescaCosto);
  return {
    costoDia: args.costoAnimalDia === null ? null : args.costoAnimalDia * animales,
    costoMes,
    kilosAlMes: kilosDe(args.gramos.compra),
    kilosFincaAlMes: kilosDe(args.gramos.finca),
    plataFincaMes,
    plataCompraMes: costoMes === null || plataFincaMes === null ? null : Math.round(costoMes) - plataFincaMes,
  };
}
