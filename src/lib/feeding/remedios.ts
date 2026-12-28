// src/lib/feeding/remedios.ts
/**
 * Los remedios que el motor PROBÓ antes de prometerlos (las «sugerencias»). Viven en un módulo puro —sin acceso a
 * la base de datos— para que las pantallas los comparen por igualdad, nunca por olfato, y ofrezcan solo el botón
 * que de verdad cierra la mezcla.
 */

export type Remedio = "a_veces" | "quitar";

/** Soltar el piso O sacar la fila: ambos caminos cerraron al probarlos. */
export const REMEDIO_AMBOS = "Probado: márcala como «a veces» o sácala de tu lista y la mezcla sí cierra.";

/** Solo soltar el piso cerró; sacar la fila del todo no alcanzó. */
export const REMEDIO_SOLO_A_VECES = "Probado: márcala como «a veces» y la mezcla sí cierra. Quitarla del todo no alcanzó.";

/** Solo sacar la fila cerró. */
export const REMEDIO_SOLO_QUITAR = "Probado: sácala de tu lista y la mezcla sí cierra.";

/** Qué botones merece una fila de `sugerencias`, según el remedio que el motor probó. */
export function remediosProbados(motivo: string): Remedio[] {
  if (motivo === REMEDIO_AMBOS) return ["a_veces", "quitar"];
  if (motivo === REMEDIO_SOLO_A_VECES) return ["a_veces"];
  if (motivo === REMEDIO_SOLO_QUITAR) return ["quitar"];
  return [];
}
