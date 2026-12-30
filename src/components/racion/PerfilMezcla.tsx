"use client";

/**
 * El perfil de la mezcla que salió: ocho cifras agregadas y el agua del plato.
 *
 * Va dicho en nombres de lectura («Proteína», no `proteinaDmPct`) y con el mismo redondeo en las dos pantallas:
 * proteína, calcio y aminoácidos a dos decimales porque así los declara el maestro; materia seca y gramos a uno,
 * que es lo que distingue una balanza de galpón.
 *
 * Dos densidades porque las dos pantallas tienen problemas distintos. La cuenta ya tiene el perfil colgado de un
 * `<details>` —es lectura de auditoría, no el primer pantallazo— y usa la grilla. La pública no esconde nada tras
 * un disclosure en la columna del resultado, así que usa la fila de chips: las nueve cifras a la vista, en una
 * línea, sin volver a llenar la tarjeta de bloques de texto.
 *
 * Ninguna cifra se inventa cuando falta: lo que el maestro no tiene sale como «—», no como cero.
 */
import { concentracion, decimal, entero, moneda } from "@/lib/numeros-es-co";
import type { PerfilCifras } from "@/lib/feeding/perfil-mezcla";

const GRILLA = "mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm sm:grid-cols-3 lg:grid-cols-5";
const CHIPS = "mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm";

export function PerfilMezcla(props: {
  perfil: PerfilCifras | null;
  unidad: { singular: string; plural: string };
  /** De los gramos servidos, cuántos son seco: el resto es agua y solo llena el buche. */
  materiaSecaDiaG: number | null;
  /** % del peso tal cual que es fresco. Viaja aparte del perfil porque la tarjeta de origen ya lo usa. */
  frescoPct: number | null;
  densidad: "chips" | "grilla";
  /** Solo la cuenta: en la pública el costo por kilo ya tiene su propia tarjeta. */
  costoKgTalCual?: number | null;
}) {
  const { perfil, unidad, materiaSecaDiaG, frescoPct, densidad, costoKgTalCual } = props;
  if (!perfil) return null;

  const seco = (v: number | null): string => (v === null ? "—" : `${concentracion(v)} %`);
  const celdas: Array<[string, string]> = [
    [
      "Materia seca",
      `${decimal(perfil.secosPct)} %`
        + (materiaSecaDiaG === null ? "" : ` · ${entero(materiaSecaDiaG)} g/${unidad.singular}/día`),
    ],
    ["Proteína", seco(perfil.proteinaPct)],
    ["Energía", `${entero(perfil.energiaKcalKg)} kcal/kg MS`],
    ["Calcio", seco(perfil.calcioPct)],
    ["Fósforo disponible", seco(perfil.fosforoDisponiblePct)],
    ["Fibra", seco(perfil.fibraPct)],
    ["Lisina", seco(perfil.lisinaPct)],
    ["Metionina + cistina", seco(perfil.metCistinaPct)],
    ["Fresco en la mezcla", frescoPct === null ? "—" : `${decimal(frescoPct)} %`],
  ];
  if (costoKgTalCual !== undefined && costoKgTalCual !== null) {
    celdas.push(["Costo/kg tal cual", moneda(costoKgTalCual)]);
  }

  return (
    <dl className={densidad === "grilla" ? GRILLA : CHIPS}>
      {celdas.map(([label, valor]) => (
        <div key={label} className={densidad === "grilla" ? "min-w-0" : "flex min-w-0 items-baseline gap-1.5"}>
          <dt className="text-xs text-[var(--iw-semantic-text-secondary)]">{label}</dt>
          <dd className="font-semibold tabular-nums text-[var(--iw-semantic-text-primary)]">{valor}</dd>
        </div>
      ))}
    </dl>
  );
}
