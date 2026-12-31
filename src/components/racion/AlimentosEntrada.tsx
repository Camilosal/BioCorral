"use client";

/**
 * El paso de «qué les das», compartido por la calculadora pública y el formulador de la cuenta.
 *
 * Buscador corto, resultados cortos, y un botón que reabre la lista. No hay listado gigante ni rejilla de casillas
 * porque el productor no está explorando un catálogo: sabe qué le queda en el saco y quiere decirlo en dos toques.
 * Por eso la búsqueda es sobre el nombre y los alias regionales (maíz / choclo / elote), el resultado muestra
 * ocho filas y al agregar se abre «Mis alimentos», que es donde se responde lo demás.
 *
 * `enBodega` es el sello que solo tiene la cuenta: la clase ya tiene saco registrado, así que el precio no hay que
 * escribirlo. Es un aviso, no un filtro —agregar sigue siendo decisión del productor—.
 */
import { useState } from "react";
import { Check, Plus } from "lucide-react";
import { moneda } from "@/lib/numeros-es-co";
import { Tooltip } from "@/components/ui";
import { ListaExcluidos } from "@/components/racion/ListaExcluidos";
import {
  MAX_ALIMENTOS_MARCADOS,
  filtrarAlimentos,
  type FilaAlimento,
} from "@/lib/feeding/catalogo-alimentos-client";

/** El buscador es el único modo de agregar: «Mis alimentos» devuelve el foco acá, y el id es el contrato entre las dos ventanas. */
export const ID_BUSCADOR = "calculadora-buscar";

export function AlimentosEntrada(props: {
  filas: FilaAlimento[];
  cargando: boolean;
  marcados: string[];
  /** $/kg escritos en «Mis alimentos»: la píldora los repite para que se vea que el precio quedó. */
  precios: Record<string, number>;
  /** Clases que ya tienen saco en la despensa de la granja (solo la cuenta las tiene). */
  enBodega?: string[];
  /** Filas que el productor quitó del plato: acá es donde se ven y donde se deshacen. */
  quitados: Array<{ id: string; nombre: string }>;
  onAgregar: (fila: FilaAlimento) => void;
  onAbrirLista: () => void;
  onDevolver: (id: string) => void;
  onDevolverTodos: () => void;
}) {
  const { filas, cargando, marcados, precios, enBodega = [], quitados, onAgregar, onAbrirLista, onDevolver, onDevolverTodos } = props;
  const [q, setQ] = useState("");
  const resultados = filtrarAlimentos(filas, q);
  const llenos = marcados.length >= MAX_ALIMENTOS_MARCADOS;
  const enBodegaSet = new Set(enBodega);

  return (
    <div>
      <div className="flex items-center gap-1">
        <label htmlFor={ID_BUSCADOR} className="block text-sm font-semibold text-[var(--iw-semantic-text-primary)]">
          Busca el alimento y agrégalo
        </label>
        {/* La nota del buscador va en el tooltip, no escrita bajo el botón: la tarjeta ya tiene su frase y el
            productor necesita el aire para la lista de píldoras. */}
        <Tooltip
          text={marcados.length === 0
            ? "Sin agregar nada, la mezcla la arma solo el catálogo, al menor costo."
            : "Lo que agregues intenta entrar a la mezcla y se fuerza dentro; el catálogo completa lo que falta al"
              + " menor costo."}
        />
      </div>
      <input
        id={ID_BUSCADOR}
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="maíz, salvado, ahuyama, hoja de moringa…"
        className="mt-1.5 h-[var(--iw-size-touch-min)] w-full rounded-[var(--iw-radius-control)] border-2 border-[var(--iw-semantic-border-input)] bg-[var(--iw-semantic-bg-surface)] px-3 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--iw-semantic-focus-ring)]"
      />

      {q.trim() !== "" ? (
        cargando ? (
          <p className="mt-2 text-sm text-[var(--iw-semantic-text-secondary)]">Buscando…</p>
        ) : resultados.length === 0 ? (
          <p className="mt-2 text-sm text-[var(--iw-semantic-text-secondary)]">
            Nada con ese nombre. Prueba con otra palabra —en la lista están los nombres de la región—.
          </p>
        ) : (
          <ul className="mt-2 flex flex-wrap gap-2">
            {resultados.map((fila) => {
              const yaEsta = marcados.includes(fila.id);
              return (
                <li key={fila.id}>
                  <button
                    type="button"
                    // Apagarla por estar agregada dejaba a la ventana sin adónde devolver el foco al cerrarse con
                    // Esc; la píldora ya puesta reabre «Mis alimentos», que es donde se quita.
                    onClick={() => (yaEsta ? onAbrirLista() : onAgregar(fila))}
                    disabled={!yaEsta && llenos}
                    aria-pressed={yaEsta}
                    className={`inline-flex min-h-[var(--iw-size-touch-min)] items-center gap-2 rounded-full border-2 px-4 text-sm font-semibold ${
                      yaEsta
                        ? "border-[var(--iw-semantic-action-primary)] bg-[var(--iw-semantic-bg-feature)] text-[var(--iw-semantic-action-primary)]"
                        : "border-[var(--iw-semantic-border-strong)] bg-[var(--iw-semantic-bg-surface)] text-[var(--iw-semantic-text-primary)] hover:bg-[var(--iw-semantic-bg-feature)]"
                    } focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--iw-semantic-focus-ring)]`}
                  >
                    {yaEsta ? <Check className="h-4 w-4" aria-hidden="true" /> : <Plus className="h-4 w-4" aria-hidden="true" />}
                    {fila.nombre}
                    {/* El precio se escribe en «Mis alimentos» y se dice acá: sin este eco, la píldora agregada
                        no distingue la fila tasada de la que sigue valuada al promedio. */}
                    {yaEsta && precios[fila.id] !== undefined
                      ? <span className="text-xs font-normal tabular-nums">· {moneda(precios[fila.id])}/kg</span>
                      : null}
                    {fila.pendiente ? <span className="text-xs font-normal">· dato pendiente</span> : null}
                    {enBodegaSet.has(fila.id) ? <span className="text-xs font-normal">· en tu bodega</span> : null}
                  </button>
                </li>
              );
            })}
          </ul>
        )
      ) : null}

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={onAbrirLista}
          className="inline-flex min-h-[var(--iw-size-touch-min)] items-center rounded-[var(--iw-radius-control)] border-2 border-[var(--iw-semantic-action-primary)] bg-[var(--iw-semantic-bg-surface)] px-4 text-sm font-bold text-[var(--iw-semantic-action-primary)] hover:bg-[var(--iw-semantic-bg-feature)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--iw-semantic-focus-ring)]"
        >
          Ver mi lista ({marcados.length})
        </button>
        {/* Se dice acá y no dentro de la píldora: un tooltip no puede vivir dentro de un botón. */}
        {filas.some((f) => f.pendiente && marcados.includes(f.id)) ? (
          <Tooltip text={"Al catálogo le falta un nutriente obligatorio: la fila está en tu lista pero no puede"
            + " entrar a la mezcla."}>
            <span className="text-xs leading-snug text-[var(--iw-semantic-text-secondary)] underline decoration-dotted underline-offset-2">
              qué significa «dato pendiente»
            </span>
          </Tooltip>
        ) : null}
      </div>

      <ListaExcluidos filas={quitados} onDevolver={onDevolver} onDevolverTodos={onDevolverTodos} />
    </div>
  );
}
