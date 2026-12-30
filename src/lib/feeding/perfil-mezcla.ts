// src/lib/feeding/perfil-mezcla.ts
/**
 * Las cifras agregadas de la mezcla que salió, en nombres de lectura.
 *
 * El motor habla en nombres de columna (`proteinaDmPct`, `energiaKcalKgDm`) porque eso es lo que compara con el
 * maestro. La pantalla no: lo que dice es «proteína de tu mezcla, 19,50 %». Viajar con el nombre de columna al
 * navegador sería regalar el vocabulario interno del catálogo, y el payload público tiene una lista negra que lo
 * prohíbe —así que el mapeo vive acá y lo usan las dos pantallas, no una traducción por lado.
 */
import type { PerfilRacion } from "@/lib/feeding/diet-formulator";

export interface PerfilCifras {
  secosPct: number;
  proteinaPct: number;
  energiaKcalKg: number;
  calcioPct: number;
  /** `null` cuando algún ingrediente no tiene el dato: la suma no se puede afirmar. */
  fosforoDisponiblePct: number | null;
  fibraPct: number | null;
  lisinaPct: number | null;
  metCistinaPct: number | null;
}

export const cifrasDelPerfil = (perfil: PerfilRacion | null): PerfilCifras | null => {
  if (!perfil) return null;
  return {
    secosPct: perfil.materiaSecaPct,
    proteinaPct: perfil.proteinaDmPct,
    energiaKcalKg: perfil.energiaKcalKgDm,
    calcioPct: perfil.calcioDmPct,
    fosforoDisponiblePct: perfil.fosforoDisponibleDmPct,
    fibraPct: perfil.fibraDmPct,
    lisinaPct: perfil.lisinaDmPct,
    metCistinaPct: perfil.metCistinaDmPct,
  };
};
