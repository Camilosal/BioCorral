"use client";

/**
 * Los siete animales de la calculadora, dibujados a línea sobre una rejilla de 48.
 *
 * El icono existe para que el paso 1 se responda mirando, sin leer: en un celular bajo el sol, reconocer la
 * silueta cuesta menos que descifrar una lista desplegable. Son trazos del prototipo de diseño, no imágenes:
 * heredan el color del botón (`currentColor`), así que el estado elegido se pinta solo con el token del tema y
 * el archivo no pesa nada en la primera carga de la página pública.
 *
 * La lista sigue el orden de `FEEDING_SPECIES` y los nombres salen de `SPECIES_LABELS`: si mañana entra una
 * especie más, aquí falta un trazo y TypeScript lo dice, en vez de mostrar un hueco en la pantalla.
 */
import type { ReactNode } from "react";
import { FEEDING_SPECIES, type FeedingSpecies } from "@/lib/species";

const TRAZOS: Record<FeedingSpecies, ReactNode> = {
  gallina: (
    <>
      <path d="M8 20q4 8 14 6q2-14 12-14q7 0 7 8l4 3-5 2q0 15-17 15Q8 40 8 20z" />
      <path d="M31 12q0-5 4-3q3-4 5 3" />
      <circle cx="35" cy="18" r="1" />
      <path d="M19 40v5M27 40v5" />
    </>
  ),
  gallo: (
    <>
      <path d="M14 26Q2 22 8 8q3 10 10 10M14 26q0 14 11 14q13 0 13-16l5-2-5-3q0-6-6-6t-6 8q-3 8-12 5z" />
      <path d="M28 14q-2-8 4-5q2-7 5-1q5-2 2 6M37 25q3 6-2 5" />
      <path d="M19 40v5M27 40v5" />
    </>
  ),
  pollo: (
    <>
      <circle cx="23" cy="28" r="12" />
      <circle cx="29" cy="15" r="8" />
      <path d="M37 14l6 2-6 3M15 28q6 7 12 0" />
      <circle cx="31" cy="13" r="1" />
      <path d="M19 40v5M27 40v5" />
    </>
  ),
  codorniz: (
    <>
      <ellipse cx="22" cy="29" rx="15" ry="11" />
      <circle cx="33" cy="18" r="7" />
      <path d="M33 11q0-8 8-6M40 18l5 2-5 2M13 27h2M19 31h2M24 25h2" />
      <path d="M19 40v5M27 40v5" />
    </>
  ),
  pato: (
    <>
      <path d="M5 26q9 2 17 0q0-18 11-17q8 1 7 9h6q-1 6-9 5q6 17-13 17Q7 40 5 26z" />
      <circle cx="33" cy="15" r="1" />
      <path d="M19 40v5M27 40v5" />
    </>
  ),
  conejo: (
    <>
      <path d="M18 22Q8 2 17 4q6 3 6 17M26 21q0-18 7-17q8 0-3 20" />
      <circle cx="24" cy="32" r="12" />
      <path d="M19 30h1M28 30h1M22 36q2 2 4 0" />
    </>
  ),
  cuy: (
    <>
      <path d="M5 30q0-14 18-14q12-1 20 12q2 10-12 10H14Q5 38 5 30z" />
      <circle cx="30" cy="19" r="4" />
      <circle cx="36" cy="27" r="1" />
      <path d="M14 38v4M32 38v4" />
    </>
  ),
};

export function IconoAnimal({ especie, size = 44 }: { especie: FeedingSpecies; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {TRAZOS[especie]}
    </svg>
  );
}

/**
 * Cómo se le dice a lo que uno cría. «Ave» es la palabra natural de las cinco especies de pluma; en conejos y
 * cuyes sería falsa —y el texto corre por toda la pantalla: «por 1 ave», «tus 30 aves»—, así que la palabra la
 * decide la especie y no cada rótulo suelto.
 */
const UNIDADES: Record<FeedingSpecies, { singular: string; plural: string }> = {
  gallina: { singular: "ave", plural: "aves" },
  gallo: { singular: "ave", plural: "aves" },
  pollo: { singular: "ave", plural: "aves" },
  codorniz: { singular: "ave", plural: "aves" },
  pato: { singular: "ave", plural: "aves" },
  conejo: { singular: "animal", plural: "animales" },
  cuy: { singular: "animal", plural: "animales" },
};

export const unidadDe = (especie: FeedingSpecies) => UNIDADES[especie];

/** El orden del selector: mismo orden del catálogo de especies, para no tener una lista paralela que mantener. */
export const ANIMALES = FEEDING_SPECIES;
