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
  /** % del peso tal cual que es fresco. Viaja aparte del perfil porque la tarjeta de origen ya lo usa. */
  frescoPct: number | null;
  densidad: "chips" | "grilla";
  /** Solo la cuenta: en la pública el costo por kilo ya tiene su propia tarjeta. */
  costoKgTalCual?: number | null;
}) {
  const { perfil, unidad, materiaSecaDiaG, frescoPct, densidad, costoKgTalCual } = props;
  if (!perfil) return null;

  const seco = (v: number | null): string => (v === null ? "—" : `${concentracion(v)} %`);
  const celdas: Array<[string, string, string]> = [
    [
      "Materia seca",
      `${decimal(perfil.secosPct)} %`
        + (materiaSecaDiaG === null ? "" : ` · ${entero(materiaSecaDiaG)} g/${unidad.singular}/día`),
      "Lo que queda del balde si le sacas todo el agua: es la parte que alimenta. El segundo número son los gramos "
        + `secos que de verdad come 1 ${unidad.singular} al día, ya descontada el agua del forraje.`,
    ],
    [
      "Proteína",
      seco(perfil.proteinaPct),
      "Proteína cruda sobre materia seca. La etapa pide un rango: por debajo de él el animal no crece ni pone lo "
        + "que debería, por encima estás regalando la fuente más cara de la mezcla.",
    ],
    [
      "Energía",
      `${entero(perfil.energiaKcalKg)} kcal/kg MS`,
      "Energía metabolizable: las kilocalorías que el animal aprovecha por cada kilo de materia seca. Es lo que hace "
        + "andar al animal y lo que el forraje baja, porque llega llena de agua y de fibra.",
    ],
    [
      "Calcio",
      seco(perfil.calcioPct),
      "Calcio sobre materia seca: es concha, hueso y la cáscara del huevo. La etapa de postura es la que más pide, "
        + "y un faltante se ve primero en la cáscara.",
    ],
    [
      "Fósforo disponible",
      seco(perfil.fosforoDisponiblePct),
      "El fósforo que el animal absorbe, no el que trae el grano: el del maíz y el de la soya está en gran medida "
        + "bloqueado. Camina junto con el calcio.",
    ],
    [
      "Fibra",
      seco(perfil.fibraPct),
      "Lo estructural de la hoja. Sirve para el buche y el movimiento del intestino, pero de más baja la energía del "
        + "plato: el animal se llena sin alimentarse.",
    ],
    [
      "Lisina",
      seco(perfil.lisinaPct),
      "Aminoácido que el animal no fabrica: sin lisina no hay músculo ni pluma, aunque la proteína total se vea "
        + "bien. El maíz solo se queda corto.",
    ],
    [
      "Metionina + cistina",
      seco(perfil.metCistinaPct),
      "Los otros aminoácidos que casi siempre faltan en una mezcla de maíz. Con la lisina son los que vuelven útil "
        + "la proteína que pagaste.",
    ],
    [
      "Fresco en la mezcla",
      frescoPct === null ? "—" : `${decimal(frescoPct)} %`,
      "Cuánto del peso del plato sale de lo que crías o produjiste en vez de comprarlo. Buenas noticias para el "
        + "costo y malas para el balde: es agua y volumen, no lo mismo que la plata.",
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
