"use client";

/**
 * La franja al pie: lo que ESTA consulta afirmó, no el método.
 *
 * El método («cómo se calcula») se dice una sola vez, en la página. Acá vivía duplicado en un `<details>` con los
 * mismos cuatro pasos, y era la tercera vez que la pantalla explicaba lo mismo con otras palabras. Lo que sí
 * pertenece a este pie es lo que cambia con cada consulta: con qué precio se tasó, cuántos gramos de los que pesas
 * son materia seca y cuántas filas del maestro tenían derecho a entrar.
 *
 * Los supuestos van en acordeón cerrado, no en un bloque que ocupa más que la mezcla: son seis o siete renglones que
 * se consultan una vez, no en cada lectura. Lo que nunca se pliega es la línea de abajo —«De dónde sale este
 * número»—, que dice el precio con el que se tasó, cuántos gramos son agua y cuántas filas competían: sin esa frase
 * la cifra quedaría huérfana de origen.
 */
import { ChevronDown } from "lucide-react";
import { entero } from "@/lib/numeros-es-co";

export function FranjaMetodo(props: {
  /** Cómo se tasó la mezcla, en una frase: el gancho público declara dos precios, la cuenta lee su bodega. */
  tasacion: string;
  gramos: number;
  secos: number | null;
  /** Lo que el motor afirmó sobre los datos: viaja en texto, no en cifras internas. */
  supuestos: string[];
  conteo?: { delMaestro: number; consideradas: number; especie: string };
}) {
  const { tasacion, gramos, secos, supuestos, conteo } = props;
  const ajuste =
    secos === null || secos === gramos
      ? "Lo que pesa el balde es lo que dice la tabla de la etapa."
      : `De ${entero(gramos)} g que pesas, ${entero(secos)} g alimentan: el resto es agua del forraje.`;

  return (
    <footer className="mt-6 border-t border-[var(--iw-semantic-border-default)] pt-4">
      {/* Subítulo y viñetas reales: sin cabecera las notas se leían como un solo párrafo pegado al resto, y el
          punto medio era invisible a tamaño de letra. Van dichas por el motor, no resumidas por la pantalla. */}
      {supuestos.length > 0 ? (
        <details className="group rounded-[var(--iw-radius-card)] bg-[var(--iw-semantic-bg-feature)]">
          {/* El conteo va dicho en la cabecera: quien no despliega sabe cuántas cosas se tuvieron en cuenta. */}
          <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-3 py-2.5">
            <h3
              id="supuestos-titulo"
              className="font-display text-base font-bold text-[var(--iw-semantic-text-primary)]"
            >
              Lo que se tuvo en cuenta
            </h3>
            <span className="text-xs font-semibold tabular-nums text-[var(--iw-semantic-text-secondary)]">
              {entero(supuestos.length)}
            </span>
            <ChevronDown
              size={19}
              aria-hidden="true"
              className="shrink-0 text-[var(--iw-semantic-action-primary)] motion-safe:transition-transform group-open:rotate-180"
            />
          </summary>
          <ul className="flex flex-col gap-1.5 px-3 pb-3 text-sm leading-relaxed text-[var(--iw-semantic-text-secondary)]">
            {supuestos.map((s) => (
              <li key={s} className="flex gap-2">
                <span
                  aria-hidden="true"
                  className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--iw-color-terracotta)]"
                />
                <span className="min-w-0 flex-1">{s}</span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}

      <p className="mt-3 text-xs leading-snug text-[var(--iw-semantic-text-secondary)]">
        <b className="text-[var(--iw-semantic-text-primary)]">De dónde sale este número:</b> {tasacion} {ajuste}
        {conteo
          ? ` De ${entero(conteo.delMaestro)} alimentos del maestro, ${entero(conteo.consideradas)} pueden entrar a la mezcla de ${conteo.especie}.`
          : ""}
      </p>
    </footer>
  );
}
