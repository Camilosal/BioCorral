"use client";

/**
 * La franja al pie: cómo se llegó al número y con qué supuestos.
 *
 * Vivía dentro de la columna del resultado, debajo de la lista de ingredientes, así que leer el método exigía
 * bajar y subir entre los cambios de la mezcla. Aquí queda aparte, a lo ancho, una sola vez por pantalla: la
 * mezcla se mira arriba y el porqué se consulta abajo.
 *
 * Va cerrado porque la primera lectura es la ración, no la explicación —pero el supuesto del precio sí queda a
 * la vista: es la diferencia entre «tu mezcla costaría esto» y «esto cuesta en la tienda», y nadie debe leer la
 * cifra sin leer de dónde salió.
 */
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
  const pasos = [
    ["Mira qué necesitan", "Proteína, energía, calcio, fósforo y fibra según la etapa, con los rangos que cita la plataforma."],
    ["Revisa lo que tienes", "Todo lo que agregaste intenta entrar; el tope de uso de cada alimento y el máximo de lo criado siguen mandando."],
    ["Busca lo más barato", `Completa con el catálogo al menor costo, ${tasacion}.`],
    [
      "Ajusta el peso",
      secos === null || secos === gramos
        ? "Si la mezcla es seca, lo que pesa el balde es lo que dice la tabla de la etapa."
        : `Si hay forraje con agua, suma gramos para que alimente lo mismo: de ${entero(gramos)} g, ${entero(secos)} g alimentan.`,
    ],
  ] as const;

  return (
    <footer className="mt-6 border-t border-[var(--iw-semantic-border-default)] pt-4">
      {/* Subítulo y viñetas reales: sin cabecera las notas se leían como un solo párrafo pegado al resto, y el
          punto medio era invisible a tamaño de letra. Van dichas por el motor, no resumidas por la pantalla. */}
      {supuestos.length > 0 ? (
        <section
          aria-labelledby="supuestos-titulo"
          className="rounded-[var(--iw-radius-card)] bg-[var(--iw-semantic-bg-feature)] p-3"
        >
          <h3
            id="supuestos-titulo"
            className="font-display text-base font-bold text-[var(--iw-semantic-text-primary)]"
          >
            Lo que se tuvo en cuenta
          </h3>
          <ul className="mt-1.5 flex flex-col gap-1.5 text-sm leading-relaxed text-[var(--iw-semantic-text-secondary)]">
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
        </section>
      ) : null}

      <details className="mt-3">
        <summary className="min-h-[var(--iw-size-touch-min)] cursor-pointer font-display text-lg font-bold text-[var(--iw-semantic-text-primary)]">
          ¿Cómo se calculó?
        </summary>
        <p className="mt-2 text-sm leading-relaxed text-[var(--iw-semantic-text-secondary)]">
          Como armar un mercado: que no falte nada y que salga lo más económico.
        </p>
        <ol className="mt-2 flex list-none flex-col gap-1.5 p-0 text-sm leading-relaxed text-[var(--iw-semantic-text-primary)]">
          {pasos.map(([titulo, detalle], i) => (
            <li key={titulo} className="flex gap-2">
              <b className="shrink-0 tabular-nums text-[var(--iw-semantic-action-primary)]" aria-hidden="true">
                {i + 1}.
              </b>
              <span className="min-w-0">
                <b>{titulo}</b> — {detalle}
              </span>
            </li>
          ))}
        </ol>
        <p className="mt-3 text-sm text-[var(--iw-semantic-text-secondary)]">
          No reemplaza la asesoría veterinaria ni la cuenta de tu bodega.
        </p>
      </details>

      {conteo ? (
        <p className="mt-3 text-xs leading-snug text-[var(--iw-semantic-text-secondary)]">
          De {entero(conteo.delMaestro)} alimentos del maestro, {entero(conteo.consideradas)} pueden entrar a la
          mezcla de {conteo.especie}.
        </p>
      ) : null}
    </footer>
  );
}
