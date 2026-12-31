"use client";

/**
 * «Otras mezclas»: la capa de variantes, en ventana aparte y explicada.
 *
 * El botón no dice qué calcula, y lo que calcula no es evidente: es la misma cuenta resuelta de nuevo con una
 * condición distinta —un alimento quitado, uno dejado de forzar, otro tope de fresco. En línea dentro del panel
 * de resultados se leía como un cuarto párrafo de la mezcla principal y nadie la confrontaba. Va en `<dialog>`
 * (el mismo patrón de `MisAlimentosModal`: encuadre de foco, bloqueo de la página y Esc ya los hace el
 * navegador) con la explicación arriba, porque la pregunta antes de leer es «¿esto es otra ración o la misma
 * con otro nombre?».
 *
 * Las dos pantallas que la usan —la calculadora abierta y el formulador de la cuenta— pasan la variante ya
 * reducida a nombre, porcentaje y costo. El modal no conoce ningún tipo del motor: lo que recibe son renglones y,
 * si la pantalla sabe aplicarlos, un `onAplicar` que devuelve la seña de la tarjeta elegida.
 */
import { useEffect, useId, useRef } from "react";
import { decimal, entero, moneda } from "@/lib/numeros-es-co";

export interface VariantePresentable {
  /** Señal única dentro de la consulta: separa un plan B de otro y es lo que se manda al aplicar. */
  id: string;
  /** La familia de la variante (`plan_b`, `sin_restriccion`, `sin_estacional`): se repite entre tarjetas. */
  clave: string;
  titulo: string;
  /** Por qué existe esta variante, en una línea: qué se cambió contra la mezcla de arriba. */
  motivo: string;
  /** `null` cuando la variante no cerró: no hay mezcla que listar, y eso se dice. */
  mezcla: Array<{ nombre: string; participacionTalCualPct: number }> | null;
  costoKilo: number | null;
  costoAnimalDia: number | null;
}

export function OpcionesModal(props: {
  abierto: boolean;
  onCerrar: () => void;
  opciones: VariantePresentable[];
  /** El rol que no lee finanzas ve los renglones sin el renglón de plata: no se inventa un costo. */
  puedeVerCostos: boolean;
  /**
   * Presente solo donde la variante se puede volver la mezcla principal. La tarjeta lo ofrece bajo su propia
   * mezcla: lo que se lee acá es lo que queda arriba, no una sugerencia para volver al buscador.
   */
  onAplicar?: (id: string) => void;
}) {
  const { abierto, onCerrar, opciones, puedeVerCostos, onAplicar } = props;
  const caja = useRef<HTMLDialogElement>(null);
  const titulo = useId();

  useEffect(() => {
    const el = caja.current;
    if (!el) return;
    if (abierto && !el.open) el.showModal();
    if (!abierto && el.open) el.close();
  }, [abierto]);

  return (
    <dialog
      ref={caja}
      {...({ closedby: "any" } as Record<string, string>)}
      onClose={onCerrar}
      aria-labelledby={titulo}
      className={[
        "m-auto max-h-[86dvh] w-[min(94vw,760px)] overflow-auto p-5",
        "rounded-[var(--iw-radius-card)] border border-[var(--iw-semantic-border-default)]",
        "bg-[var(--iw-semantic-bg-surface)] text-[var(--iw-semantic-text-primary)]",
        "backdrop:bg-[var(--iw-color-ink-strong)]/60",
      ].join(" ")}
    >
      <h2 id={titulo} className="font-display text-2xl font-bold">
        Otras mezclas posibles
      </h2>
      <p className="mt-1 text-sm leading-snug text-[var(--iw-semantic-text-secondary)]">
        No son recetas nuevas ni marcas recomendadas: es la misma cuenta de arriba, calculada otra vez con una
        condición cambiada. Cada tarjeta dice qué se cambió, con qué alimentos cierra y cuánto sale, para que la
        diferencia se vea en plata y no en la intuición. La que te sirva la puedes quedar: «Usar esta mezcla» la
        sube al plato y el resto de la pantalla se recalcula con ella.
      </p>

      {opciones.length === 0 ? (
        <p className="mt-4 text-sm">Todavía no hay nada que comparar.</p>
      ) : (
        <ul className="mt-4 flex flex-col gap-3">
          {opciones.map((o) => (
            <li
              key={o.id}
              className={[
                "rounded-[var(--iw-radius-control)] border border-[var(--iw-semantic-border-default)]",
                "bg-[var(--iw-semantic-bg-subtle)] p-3",
              ].join(" ")}
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <b className="text-sm">{o.titulo}</b>
                {o.mezcla !== null ? (
                  <span className="text-xs tabular-nums text-[var(--iw-semantic-text-secondary)]">
                    {entero(o.mezcla.length)} alimentos
                  </span>
                ) : null}
              </div>
              <p className="mt-0.5 text-xs leading-snug text-[var(--iw-semantic-text-secondary)]">{o.motivo}</p>

              {o.mezcla === null ? (
                <p className="mt-2 text-sm text-[var(--iw-semantic-status-warning)]">
                  Sin mezcla posible con esta condición.
                </p>
              ) : (
                <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-sm tabular-nums">
                  {o.mezcla.map((l) => (
                    <li key={l.nombre}>
                      {l.nombre} {decimal(l.participacionTalCualPct)} %
                    </li>
                  ))}
                </ul>
              )}

              {puedeVerCostos && o.mezcla !== null && (o.costoAnimalDia !== null || o.costoKilo !== null) ? (
                <p className="mt-2 text-sm font-bold tabular-nums">
                  {o.costoAnimalDia !== null ? `${moneda(o.costoAnimalDia)} al día por animal` : ""}
                  {o.costoAnimalDia !== null && o.costoKilo !== null ? " · " : ""}
                  {o.costoKilo !== null ? `${moneda(o.costoKilo)} por kilo tal cual` : ""}
                </p>
              ) : null}

              {/* Solo donde cerró: aplicar una tarjeta sin mezcla pondría el plato vacío y eso no se ofrece. */}
              {onAplicar && o.mezcla !== null ? (
                <div className="mt-3">
                  <button
                    type="button"
                    onClick={() => onAplicar(o.id)}
                    aria-label={`Usar esta mezcla: ${o.titulo}`}
                    className={[
                      "min-h-[var(--iw-size-touch-min)] px-4 text-sm font-bold",
                      "rounded-[var(--iw-radius-control)] border-2 border-[var(--iw-semantic-action-primary)]",
                      "bg-[var(--iw-semantic-bg-surface)] text-[var(--iw-semantic-action-primary)]",
                      "hover:bg-[var(--iw-semantic-bg-feature)]",
                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--iw-semantic-focus-ring)]",
                    ].join(" ")}
                  >
                    Usar esta mezcla
                  </button>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      <div className="mt-5 flex justify-end">
        <button
          type="button"
          autoFocus
          onClick={onCerrar}
          className={[
            "min-h-[var(--iw-size-touch-min)] px-5 text-sm font-bold",
            "rounded-[var(--iw-radius-control)] bg-[var(--iw-semantic-action-primary)]",
            "text-[var(--iw-semantic-action-primary-text)]",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--iw-semantic-focus-ring)]",
          ].join(" ")}
        >
          Cerrar
        </button>
      </div>
    </dialog>
  );
}
