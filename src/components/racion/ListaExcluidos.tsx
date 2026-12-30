"use client";

/**
 * «Quitados de la mezcla»: los alimentos que el productor sacó de una tarjeta, con la vuelta a la vista.
 *
 * El botón «Quitar» es deliberado pero reversible, y hasta ahora el único camino de vuelta era volver a agregar
 * la fila desde el buscador —que no levanta la exclusión si la fila ya estaba en la lista, así que la casilla
 * quedaba marcada y el alimento seguía fuera—. La lista se renderiza sola con lo que el productor quitó, no con
 * lo que el motor decidió: su exclusión y la del optimizador son cosas distintas. Vacía, no ocupa pantalla.
 */
import { Tooltip } from "@/components/ui";
import { BOTON_REMEDIO } from "./Campo";

export function ListaExcluidos(props: {
  filas: Array<{ id: string; nombre: string }>;
  /** Devolver una fila: vuelve al plato en el próximo cálculo. */
  onDevolver: (id: string) => void;
  onDevolverTodos: () => void;
}) {
  const { filas, onDevolver, onDevolverTodos } = props;
  if (filas.length === 0) return null;

  return (
    <section className="mt-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <span className="flex items-center gap-1">
          <h3 className="text-sm font-semibold text-[var(--iw-semantic-text-primary)]">
            Quitados de la mezcla ({filas.length})
          </h3>
          <Tooltip text={"Son los que tú sacaste de la lista de ingredientes, no los que el optimador dejó fuera. "
            + "Devolverlo lo vuelve a poner en el plato y se recalcula; si ya no cabe, abajo dirá por qué."} />
        </span>
        {filas.length > 1 ? (
          <button type="button" onClick={onDevolverTodos} className={BOTON_REMEDIO}>
            Devolver todos
          </button>
        ) : null}
      </div>
      <ul className="mt-2 flex flex-wrap gap-2">
        {filas.map((f) => (
          <li
            key={f.id}
            className="flex items-center gap-2 rounded-full border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-subtle)] py-1 pl-3 pr-1"
          >
            <span className="text-sm [overflow-wrap:anywhere] text-[var(--iw-semantic-text-primary)]">{f.nombre}</span>
            <button type="button" onClick={() => onDevolver(f.id)} className={BOTON_REMEDIO} aria-label={`Devolver ${f.nombre} a la mezcla`}>
              Devolver
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
