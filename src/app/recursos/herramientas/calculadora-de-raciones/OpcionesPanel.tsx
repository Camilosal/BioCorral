"use client";

/**
 * OpcionesPanel.tsx — la capa de variantes de la mezcla (spec §4).
 *
 * «Ver opciones» no es un link a otra página: pide la misma cuenta con una restricción menos y trae tres
 * mezclas comparables. Se muestran como tarjetas cortas —título, por qué existe la variante, qué entra y cuánto
 * sale al día— porque lo que se decide acá es si alguna de esas conviene, no leer un informe.
 *
 * Lo que no entró y su remedio de un toque vive en `PanelResultado`, junto a la mezcla: separar la explicación del
 * número obligaba a bajar y subir para entender por qué faltaba un alimento.
 */
import { decimal, moneda } from "@/lib/numeros-es-co";
import type { ResultadoRacionPublica } from "@/lib/feeding/public-ration";

export function OpcionesPanel(props: {
  opciones: ResultadoRacionPublica["opciones"];
  onPedir: () => void;
}) {
  const { opciones, onPedir } = props;
  return (
    <section aria-label="Otras mezclas posibles" className="border-t border-[var(--iw-semantic-border-default)] pt-3">
      {opciones.length === 0 ? (
        <button
          type="button"
          onClick={onPedir}
          className="min-h-[var(--iw-size-touch-min)] rounded-[var(--iw-radius-control)] border-2 border-[var(--iw-semantic-action-primary)] bg-[var(--iw-semantic-bg-surface)] px-4 text-sm font-bold text-[var(--iw-semantic-action-primary)] hover:bg-[var(--iw-semantic-bg-feature)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--iw-semantic-focus-ring)]"
        >
          Ver opciones
        </button>
      ) : null}

      {opciones.length > 0 ? (
        <ul className="mt-3 flex flex-col gap-3">
          {opciones.map((o) => (
            <li
              key={`${o.clave}-${o.titulo}`}
              className="rounded-[var(--iw-radius-control)] border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-subtle)] p-3"
            >
              <p className="text-sm font-bold text-[var(--iw-semantic-text-primary)]">{o.titulo}</p>
              <p className="mt-0.5 text-xs leading-snug text-[var(--iw-semantic-text-secondary)]">{o.motivo}</p>
              {o.mezcla ? (
                <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-sm tabular-nums text-[var(--iw-semantic-text-primary)]">
                  {o.mezcla.map((l) => (
                    <li key={l.nombre}>
                      {l.nombre} {decimal(l.participacionTalCualPct)} %
                    </li>
                  ))}
                </ul>
              ) : null}
              {o.costo ? (
                <p className="mt-2 text-sm font-bold tabular-nums text-[var(--iw-semantic-text-primary)]">
                  {moneda(o.costo.animalDia)} al día por animal
                </p>
              ) : (
                <p className="mt-2 text-sm text-[var(--iw-semantic-text-secondary)]">Sin dato: esta variante no cerró.</p>
              )}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
