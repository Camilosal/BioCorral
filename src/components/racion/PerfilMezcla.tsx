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
import { Tooltip } from "@/components/ui";
import type { PerfilCifras } from "@/lib/feeding/perfil-mezcla";

const GRILLA = "mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm sm:grid-cols-3 lg:grid-cols-5";
const CHIPS = "mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm";

/** La etiqueta es el disparador: un subrayado punteado dice «acá hay nota» sin llenar la fila de `?`. */
const DISPARADOR =
  "cursor-help underline decoration-dotted underline-offset-2 decoration-[var(--iw-semantic-border-strong)]";

export function PerfilMezcla(props: {
  perfil: PerfilCifras | null;
  unidad: { singular: string; plural: string };
  /** De los gramos servidos, cuántos son seco: el resto es agua y solo llena el buche. */
  materiaSecaDiaG: number | null;
  /** % del peso tal cual que es fresco. Mide agua en el plato, no propiedad: ver `fincaPct`. */
  frescoPct: number | null;
  /** % del peso tal cual que el productor cría, seco o fresco. Sale de la marca de origen, no de la categoría. */
  fincaPct: number | null;
  densidad: "chips" | "grilla";
  /** Solo la cuenta: en la pública el costo por kilo ya tiene su propia tarjeta. */
  costoKgTalCual?: number | null;
}) {
  const { perfil, unidad, materiaSecaDiaG, frescoPct, fincaPct, densidad, costoKgTalCual } = props;
  if (!perfil) return null;

  const seco = (v: number | null): string => (v === null ? "—" : `${concentracion(v)} %`);
  const celdas: Array<[string, string, string]> = [
    [
      "Materia seca",
      `${decimal(perfil.secosPct)} %`
        + (materiaSecaDiaG === null ? "" : ` · ${entero(materiaSecaDiaG)} g/${unidad.singular}/día`),
      "Lo que queda del balde sin agua: es la parte que alimenta. El segundo número son los gramos secos que come"
        + ` 1 ${unidad.singular} al día.`,
    ],
    [
      "Proteína",
      seco(perfil.proteinaPct),
      "Proteína cruda sobre materia seca. La etapa pide un rango, y por encima de él regalas el ingrediente más caro.",
    ],
    [
      "Energía",
      `${entero(perfil.energiaKcalKg)} kcal/kg MS`,
      "Kilocalorías aprovechables por kilo de materia seca. El forraje la baja: llega con agua y con fibra.",
    ],
    [
      "Calcio",
      seco(perfil.calcioPct),
      "Calcio sobre materia seca: concha, hueso y cáscara de huevo. La postura es la etapa que más pide.",
    ],
    [
      "Fósforo disponible",
      seco(perfil.fosforoDisponiblePct),
      "El fósforo que el animal absorbe, no el que trae el grano: buena parte del de maíz y soya está bloqueado.",
    ],
    [
      "Fibra",
      seco(perfil.fibraPct),
      "Lo estructural de la hoja. Sirve al buche, pero de más llena sin alimentar: baja la energía del plato.",
    ],
    [
      "Lisina",
      seco(perfil.lisinaPct),
      "Aminoácido esencial: sin lisina no hay músculo ni pluma, aunque la proteína total se vea bien.",
    ],
    [
      "Metionina + cistina",
      seco(perfil.metCistinaPct),
      "Los aminoácidos que faltan en una mezcla de maíz; con la lisina hacen útil la proteína que pagaste.",
    ],
    [
      "Fresco en la mezcla",
      frescoPct === null ? "—" : `${decimal(frescoPct)} %`,
      "Cuánto del peso del plato es alimento con agua —forraje, verdura, fruta—. Pesa y llena el buche, no"
        + " alimenta el doble: por eso la ración sube de gramos.",
    ],
    [
      "Lo tuyo en la mezcla",
      fincaPct === null ? "—" : `${decimal(fincaPct)} %`,
      "Cuánto del peso del plato sale de lo que tú crías: el forraje y también tu maíz, tu sorgo o un deshidratado"
        + " tuyo. Lo demás hay que comprarlo, aunque sea fresco.",
    ],
  ];
  if (costoKgTalCual !== undefined && costoKgTalCual !== null) {
    celdas.push([
      "Costo/kg tal cual",
      moneda(costoKgTalCual),
      "Lo que cuesta un kilo del balde ya mezclado. Multiplícalo por los gramos que echas y ese es el costo del día.",
    ]);
  }

  return (
    <dl className={densidad === "grilla" ? GRILLA : CHIPS}>
      {celdas.map(([label, valor, nota]) => (
        <div key={label} className={densidad === "grilla" ? "min-w-0" : "flex min-w-0 items-baseline gap-1.5"}>
          <dt className="text-xs text-[var(--iw-semantic-text-secondary)]">
            <Tooltip text={nota}>
              <span className={DISPARADOR}>{label}</span>
            </Tooltip>
          </dt>
          <dd className="font-semibold tabular-nums text-[var(--iw-semantic-text-primary)]">{valor}</dd>
        </div>
      ))}
    </dl>
  );
}
