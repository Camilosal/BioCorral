"use client";

/**
 * El paso 3 de la calculadora: agregar lo que uno ya tiene.
 *
 * Buscador corto, resultados cortos, y un botón que reabre la lista. No hay listado gigante ni rejilla de casillas
 * porque el productor no está explorando un catálogo: sabe qué le queda en el saco y quiere decirlo en dos toques.
 * Por eso la búsqueda es sobre el nombre y los alias regionales (maíz / choclo / elote), el resultado muestra
 * ocho filas y al agregar se abre «Mis alimentos», que es donde se responde lo demás.
 */
import { useState } from "react";
import { Check, Plus } from "lucide-react";
import {
  MAX_ALIMENTOS_MARCADOS,
  filtrarAlimentos,
  type FilaAlimento,
} from "@/lib/feeding/catalogo-alimentos-client";

export function PasoAlimentos(props: {
  filas: FilaAlimento[];
  cargando: boolean;
  marcados: string[];
  onAgregar: (fila: FilaAlimento) => void;
  onAbrirLista: () => void;
}) {
  const { filas, cargando, marcados, onAgregar, onAbrirLista } = props;
  const [q, setQ] = useState("");
  const resultados = filtrarAlimentos(filas, q);
  const llenos = marcados.length >= MAX_ALIMENTOS_MARCADOS;

  return (
    <div>
      <label htmlFor="calculadora-buscar" className="block text-sm font-semibold text-[var(--iw-semantic-text-primary)]">
        Busca el alimento y agrégalo
      </label>
      <input
        id="calculadora-buscar"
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
                    {fila.pendiente ? <span className="text-xs font-normal">· dato pendiente</span> : null}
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
        <p className="text-xs leading-snug text-[var(--iw-semantic-text-secondary)]">
          {marcados.length === 0
            ? "Sin agregar nada, la mezcla la arma solo el catálogo."
            : "Lo que agregues intenta entrar a la mezcla; el catálogo completa al menor costo."}
        </p>
      </div>
    </div>
  );
}
