"use client";

/**
 * «Reemplazar por…»: cambiar un alimento de la mezcla sin salir de la tarjeta.
 *
 * El productor no quiere editar un formulario para probar si el sorgo le sale mejor que el maíz: quiere tocar
 * la fila y ver la otra. Por eso vive dentro de la tarjeta del ingrediente y no en un modal aparte. Buscar es
 * obligatorio (como en el paso 3): sobre 100 filas del maestro, una lista abierta no es una opción, es un muro.
 *
 * No sabe de precios ni de exclusiones: entrega la id elegida y la pantalla decide qué parámetro manda al motor.
 */
import { useState } from "react";
import { filtrarAlimentos, type FilaAlimento } from "@/lib/feeding/catalogo-alimentos-client";
import { ENFOQUE } from "./Campo";

const CONTROLES = "min-h-[var(--iw-size-touch-min)] rounded-[var(--iw-radius-control)] text-sm";

export function ReemplazarPor(props: { nombre: string; candidatos: FilaAlimento[]; onElegir: (id: string) => void }) {
  const { nombre, candidatos, onElegir } = props;
  const [abierto, setAbierto] = useState(false);
  const [texto, setTexto] = useState("");
  const opciones = filtrarAlimentos(candidatos, texto, 6);

  if (!abierto) {
    return (
      <button
        type="button"
        onClick={() => setAbierto(true)}
        className={`${CONTROLES} px-2 font-semibold text-[var(--iw-semantic-action-primary)] ${ENFOQUE}`}
        aria-label={`Reemplazar ${nombre} por otro alimento`}
      >
        Reemplazar por…
      </button>
    );
  }

  return (
    <div className="w-full">
      <label htmlFor={`reemplazar-${nombre.replace(/\s+/g, "-")}`} className="text-xs font-semibold text-[var(--iw-semantic-text-secondary)]">
        Escribe el alimento que quieres usar en su lugar
      </label>
      <div className="mt-1 flex flex-wrap items-center gap-2">
        <input
          id={`reemplazar-${nombre.replace(/\s+/g, "-")}`}
          type="search"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          autoComplete="off"
          className={`${CONTROLES} w-40 border border-[var(--iw-semantic-border-input)] bg-[var(--iw-semantic-bg-surface)] px-2 text-[var(--iw-semantic-text-primary)] ${ENFOQUE}`}
        />
        {opciones.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => {
              onElegir(f.id);
              setTexto("");
              setAbierto(false);
            }}
            className={`${CONTROLES} border border-[var(--iw-semantic-border-strong)] px-2 font-semibold text-[var(--iw-semantic-text-primary)] hover:bg-[var(--iw-semantic-bg-feature)] ${ENFOQUE}`}
          >
            {f.nombre}
          </button>
        ))}
        {texto !== "" && opciones.length === 0 ? (
          <span className="text-xs text-[var(--iw-semantic-text-secondary)]">Ninguno del catálogo con ese nombre.</span>
        ) : null}
        <button
          type="button"
          onClick={() => {
            setAbierto(false);
            setTexto("");
          }}
          className={`${CONTROLES} px-2 text-sm text-[var(--iw-semantic-text-secondary)] ${ENFOQUE}`}
        >
          Cancelar
        </button>
      </div>
    </div>
  );
}
