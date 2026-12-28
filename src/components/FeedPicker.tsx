"use client";
// src/components/FeedPicker.tsx
/**
 * «¿Qué les das?» — los chips de la despensa, compartidos por la calculadora pública y el formulador. Trae del
 * picker público solo identidad y sellos; el sello «a veces» vive en `estacionales ⊆ marcados`. Máximo 40
 * marcadas, el mismo tope que valida la frontera de entrada. La pregunta del campo la renderiza el formulario
 * sobre `picker-buscar` (los cinco textos viven juntos en quien arma el formulario).
 */
import { useCallback, useEffect, useRef, useState } from "react";
import type { FeedingSpecies } from "@/lib/species";

export type FilaAlimento = { id: string; nombre: string; alias: string[]; deLaFinca: boolean; pendiente: boolean };

export function FeedPicker(props: {
  especie: FeedingSpecies;
  marcados: string[];
  estacionales: string[];
  onCambiar: (marcados: string[], estacionales: string[], filasDeFinca: string[]) => void;
}) {
  const { especie, marcados, estacionales, onCambiar } = props;
  const [q, setQ] = useState("");
  const [filas, setFilas] = useState<FilaAlimento[]>([]);
  const [cargando, setCargando] = useState(false);
  const [aviso, setAviso] = useState("");
  // Lo que ya se mostró, por si acaso: el sello «de la finca» de una fila marcada no puede depender de que la
  // búsqueda actual la tenga a la vista, o el campo de precio de finca desaparece al buscar otra palabra.
  const conocidas = useRef(new Map<string, FilaAlimento>());

  useEffect(() => {
    const controlador = new AbortController();
    const tramo = setTimeout(async () => {
      setCargando(true);
      const params = new URLSearchParams({ especie });
      if (q.trim() !== "") params.set("q", q.trim());
      try {
        const res = await fetch(`/api/public/alimentos?${params}`, { signal: controlador.signal });
        if (!res.ok) return;
        const cuerpo = (await res.json()) as { alimentos: FilaAlimento[] };
        for (const fila of cuerpo.alimentos) conocidas.current.set(fila.id, fila);
        setFilas(cuerpo.alimentos);
      } catch {
        // Sin red no hay chips nuevos; los marcados siguen visibles abajo.
      } finally {
        setCargando(false);
      }
    }, 250);
    return () => { clearTimeout(tramo); controlador.abort(); };
  }, [especie, q]);

  const informar = useCallback((siguientes: string[], estacionalesSiguientes: string[]) => {
    const deFinca = siguientes.filter((id) => conocidas.current.get(id)?.deLaFinca);
    onCambiar(siguientes, estacionalesSiguientes, deFinca);
  }, [onCambiar]);

  const alternar = (id: string) => {
    const marcado = marcados.includes(id);
    const siguientes = marcado ? marcados.filter((x) => x !== id) : [...marcados, id];
    if (!marcado && siguientes.length > 40) {
      setAviso("Puedes marcar hasta 40 alimentos.");
      return; // el validador lo rechazaría con 400
    }
    setAviso("");
    informar(siguientes, estacionales.filter((x) => siguientes.includes(x)));
  };

  const alternarEstacional = (id: string) => {
    const estacionalesSiguientes = estacionales.includes(id)
      ? estacionales.filter((x) => x !== id)
      : [...estacionales, id];
    informar(marcados, estacionalesSiguientes);
  };

  return (
    <div>
      <p className="mt-1 text-xs">Marca lo que tienes, produces o quieres usar. Lo demás no entra a la mezcla.</p>
      <input
        id="picker-buscar"
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Buscar: maíz, ahuyama, hoja…"
        className="mt-2 min-h-[48px] w-full rounded-[var(--iw-radius-card)] border border-[var(--iw-semantic-border-default)] px-3"
      />
      <ul className="mt-2 flex flex-wrap gap-2">
        {filas.map((fila) => {
          const marcado = marcados.includes(fila.id);
          return (
            <li key={fila.id} className="flex items-center gap-1">
              <button
                type="button"
                aria-pressed={marcado}
                onClick={() => alternar(fila.id)}
                className={`min-h-[48px] rounded-full border px-3 text-sm ${
                  marcado
                    ? "border-[var(--iw-semantic-action-primary)] bg-[var(--iw-semantic-action-primary)] text-[var(--iw-semantic-action-primary-text)]"
                    : "border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)]"
                }`}
              >
                {fila.nombre}
                {fila.pendiente ? " · pendiente" : ""}
                {fila.deLaFinca ? " · de la finca" : ""}
              </button>
              {marcado ? (
                <button
                  type="button"
                  aria-pressed={estacionales.includes(fila.id)}
                  onClick={() => alternarEstacional(fila.id)}
                  className="min-h-[48px] rounded-full border border-[var(--iw-semantic-border-default)] px-2 text-xs"
                >
                  a veces
                </button>
              ) : null}
            </li>
          );
        })}
      </ul>
      {cargando ? <p className="mt-1 text-xs">Buscando…</p> : null}
      {aviso ? <p className="mt-1 text-xs text-[var(--iw-semantic-status-warning)]" role="status">{aviso}</p> : null}
      {filas.length === 0 && !cargando ? (
        <p className="mt-1 text-xs">Nada con ese nombre. Prueba con otra palabra.</p>
      ) : null}
    </div>
  );
}
