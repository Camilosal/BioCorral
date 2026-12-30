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
}) {
  const { opciones, onPedir } = props;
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
      {opciones.length === 0 ? (
        <button
          type="button"
          onClick={onPedir}
          className="min-h-[var(--iw-size-touch-min)] rounded-[var(--iw-radius-control)] border-2 border-[var(--iw-semantic-action-primary)] bg-[var(--iw-semantic-bg-surface)] px-4 text-sm font-bold text-[var(--iw-semantic-action-primary)] hover:bg-[var(--iw-semantic-bg-feature)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--iw-semantic-focus-ring)]"
        >
          Ver opciones
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setAbierto(true)}
          className="min-h-[var(--iw-size-touch-min)] rounded-[var(--iw-radius-control)] border-2 border-[var(--iw-semantic-action-primary)] bg-[var(--iw-semantic-bg-surface)] px-4 text-sm font-bold text-[var(--iw-semantic-action-primary)] hover:bg-[var(--iw-semantic-bg-feature)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--iw-semantic-focus-ring)]"
        >
          Ver las {opciones.length} mezclas alternativas
        </button>
      )}

      <OpcionesModal
        abierto={abierto}
        onCerrar={() => setAbierto(false)}
        opciones={variantes}
        puedeVerCostos
      />
    </section>
  );
}
