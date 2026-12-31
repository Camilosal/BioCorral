"use client";

/**
 * OpcionesPanel.tsx — el disparador de la capa de variantes (spec §4).
 *
 * «Ver opciones» no es un link a otra página: pide la misma cuenta con una restricción menos. Lo que trae no se
 * escribe ya en el panel —se abre en `OpcionesModal`, que es donde cabe la explicación de qué es la variante y
 * por qué conviene o no— porque en línea se leía como un párrafo más de la mezcla principal.
 *
 * Este componente solo decide dos cosas: cuándo se calcula (al pedir, nunca antes) y cuándo se abre la ventana.
 * La ventana se abre sola la primera vez que llegan las variantes —el usuario acaba de pedirlas— y queda el botón
 * para volver a abrirla.
 *
 * Lo que no entró y su remedio de un toque vive en `PanelResultado`, junto a la mezcla: separar la explicación del
 * número obligaba a bajar y subir para entender por qué faltaba un alimento.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { OpcionesModal, type VariantePresentable } from "@/components/racion/OpcionesModal";
import type { ResultadoRacionPublica } from "@/lib/feeding/public-ration";

export function OpcionesPanel(props: {
  opciones: ResultadoRacionPublica["opciones"];
  onPedir: () => void;
  /**
   * Presente solo donde la variante se puede aplicar. Sin esto la ventana sigue siendo un comparador que se lee y
   * se cierra: la mezcla buena se queda del lado de las tarjetas en lugar de pasar al plato.
   */
  onAplicar?: (id: string) => void;
}) {
  const { opciones, onPedir, onAplicar } = props;
  const [abierto, setAbierto] = useState(false);
  const anteriores = useRef(0);

  useEffect(() => {
    // Se abre al llegar, no en cada cambio: si el productor cierra la ventana y toca otro campo, no se le
    // devuelve encima.
    if (opciones.length > 0 && anteriores.current === 0) setAbierto(true);
    anteriores.current = opciones.length;
  }, [opciones.length]);

  const variantes = useMemo<VariantePresentable[]>(
    () => opciones.map((o) => ({
      id: o.id,
      clave: o.clave,
      titulo: o.titulo,
      motivo: o.motivo,
      mezcla: o.mezcla
        ? o.mezcla.map(({ nombre, participacionTalCualPct }) => ({ nombre, participacionTalCualPct }))
        : null,
      costoKilo: o.costo?.kilo ?? null,
      costoAnimalDia: o.costo?.animalDia ?? null,
    })),
    [opciones],
  );

  return (
    <section aria-label="Otras mezclas posibles" className="border-t border-[var(--iw-semantic-border-default)] pt-3">
      {/* Una sola pregunta, dos momentos: antes de pedirlas, el botón dice qué se calcula; después, cuántas hay. */}
      <p className="text-xs leading-snug text-[var(--iw-semantic-text-secondary)]">
        {`Cada alternativa es la misma mezcla recalculada sin un ingrediente: dice si cierra sin él y cuánto` +
          ` cuesta${onAplicar ? " —y la puedes dejar como tu mezcla principal." : "."}`}
      </p>
      {opciones.length === 0 ? (
        <button
          type="button"
          onClick={onPedir}
          className="mt-2 min-h-[var(--iw-size-touch-min)] rounded-[var(--iw-radius-control)] border-2 border-[var(--iw-semantic-action-primary)] bg-[var(--iw-semantic-bg-surface)] px-4 text-sm font-bold text-[var(--iw-semantic-action-primary)] hover:bg-[var(--iw-semantic-bg-feature)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--iw-semantic-focus-ring)]"
        >
          Ver mezclas alternativas
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setAbierto(true)}
          className="mt-2 min-h-[var(--iw-size-touch-min)] rounded-[var(--iw-radius-control)] border-2 border-[var(--iw-semantic-action-primary)] bg-[var(--iw-semantic-bg-surface)] px-4 text-sm font-bold text-[var(--iw-semantic-action-primary)] hover:bg-[var(--iw-semantic-bg-feature)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--iw-semantic-focus-ring)]"
        >
          Ver las {opciones.length} mezclas alternativas
        </button>
      )}

      <OpcionesModal
        abierto={abierto}
        onCerrar={() => setAbierto(false)}
        opciones={variantes}
        puedeVerCostos
        onAplicar={
          onAplicar
            ? (id) => {
                // Se cierra antes de aplicar: al cambiar las listas se recalculan las propias alternativas, y dejar
                // la ventana abierta mostraría tarjetas de la consulta anterior.
                setAbierto(false);
                onAplicar(id);
              }
            : undefined
        }
      />
    </section>
  );
}
