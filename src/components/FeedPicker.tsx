"use client";
// src/components/FeedPicker.tsx
/**
 * «¿Qué les das?» — el buscador-agrega de la despensa, compartido por la calculadora pública y el formulador. El
 * productor escribe, agrega uno por uno y ve «Tu lista» siempre a la vista: lo agregado se fuerza dentro de la
 * mezcla y el catálogo la completa. Trae del picker público solo identidad y sellos; el sello «a veces» vive en
 * `estacionales ⊆ marcados`. Máximo 40 marcadas, el mismo tope que valida la frontera de entrada. La pregunta del
 * campo la renderiza el formulario sobre `picker-buscar`.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import type { FeedingSpecies } from "@/lib/species";

export type FilaAlimento = { id: string; nombre: string; alias: string[]; deLaFinca: boolean; pendiente: boolean };

const sinAcentos = (v: string) =>
  v.trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("es");

export function FeedPicker(props: {
  especie: FeedingSpecies;
  marcados: string[];
  estacionales: string[];
  onCambiar: (marcados: string[], estacionales: string[], filasDeFinca: string[]) => void;
}) {
  const { especie, marcados, estacionales, onCambiar } = props;
  const [q, setQ] = useState("");
  /** Catálogo de la especie ya traído: mientras no coincida con la especie de arriba, está cargando. */
  const [catalogo, setCatalogo] = useState<{ especie: FeedingSpecies; filas: FilaAlimento[] } | null>(null);
  const [aviso, setAviso] = useState("");
  const filas = useMemo(() => (catalogo?.especie === especie ? catalogo.filas : []), [catalogo, especie]);
  const cargando = catalogo?.especie !== especie;
  // El sello «de la finca» de una fila marcada no puede depender de la búsqueda actual, o el campo de precio de
  // finca desaparece al buscar otra palabra.
  const porId = useMemo(() => new Map(filas.map((f) => [f.id, f])), [filas]);

  // El catálogo se trae UNA vez por especie y se busca sobre la copia local: respuesta instantánea al escribir y
  // nombre garantizado para «Tu lista», aunque el producto se haya precargado sin buscarlo nunca.
  useEffect(() => {
    const controlador = new AbortController();
    fetch(`/api/public/alimentos?especie=${encodeURIComponent(especie)}`, { signal: controlador.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error(`El catálogo no respondió (HTTP ${res.status}).`);
        const cuerpo = (await res.json()) as { alimentos: FilaAlimento[] };
        setCatalogo({ especie, filas: cuerpo.alimentos });
      })
      .catch((e: Error) => {
        if (e.name === "AbortError") return; // el abort es el cambio de especie, no un fallo.
        // Sin red no hay catálogo nuevo; lo que ya está en tu lista sigue a la vista.
        setCatalogo({ especie, filas: [] });
      });
    return () => controlador.abort();
  }, [especie]);

  const informar = useCallback((siguientes: string[], estacionalesSiguientes: string[]) => {
    const deFinca = siguientes.filter((id) => porId.get(id)?.deLaFinca);
    onCambiar(siguientes, estacionalesSiguientes, deFinca);
  }, [onCambiar, porId]);

  const agregar = (id: string) => {
    if (marcados.includes(id)) return;
    if (marcados.length >= 40) {
      setAviso("Puedes marcar hasta 40 alimentos.");
      return; // el validador lo rechazaría con 400
    }
    setAviso("");
    informar([...marcados, id], estacionales);
  };

  const quitar = (id: string) => {
    setAviso("");
    informar(marcados.filter((x) => x !== id), estacionales.filter((x) => x !== id));
  };

  const alternarEstacional = (id: string) => {
    const estacionalesSiguientes = estacionales.includes(id)
      ? estacionales.filter((x) => x !== id)
      : [...estacionales, id];
    informar(marcados, estacionalesSiguientes);
  };

  const busqueda = q.trim();
  const coincidentes = filas.filter(
    (f) => sinAcentos(f.nombre).includes(sinAcentos(busqueda)) || f.alias.some((n) => sinAcentos(n).includes(sinAcentos(busqueda))),
  );
  // Ocho a la vez: suficiente para escoger, corto para que el buscador nunca vuelva a ser el listado gigante.
  const resultados = busqueda === "" ? [] : coincidentes.slice(0, 8);

  return (
    <div>
      <p className="mt-1 text-xs">
        Escribe y agrega lo que les das. Todo lo que agregues entra en la mezcla; el catálogo la completa al menor
        costo.
      </p>
      <input
        id="picker-buscar"
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Escribe: maíz, ahuyama, hoja…"
        className="mt-2 min-h-[48px] w-full rounded-[var(--iw-radius-card)] border border-[var(--iw-semantic-border-default)] px-3"
      />
      {busqueda !== "" ? (
        resultados.length === 0 ? (
          <p className="mt-1 text-xs">Nada con ese nombre. Prueba con otra palabra.</p>
        ) : (
          <ul className="mt-2 flex flex-wrap gap-2">
            {resultados.map((fila) => {
              const yaEsta = marcados.includes(fila.id);
              return (
                <li key={fila.id} className="flex items-center gap-1">
                  <span className="text-sm">
                    {fila.nombre}
                    {fila.pendiente ? " · pendiente" : ""}
                    {fila.deLaFinca ? " · de la finca" : ""}
                  </span>
                  <button
                    type="button"
                    onClick={() => agregar(fila.id)}
                    disabled={yaEsta}
                    className={`min-h-[48px] rounded-full border px-3 text-sm ${
                      yaEsta
                        ? "border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-subtle)] text-[var(--iw-semantic-text-secondary)]"
                        : "border-[var(--iw-semantic-action-primary)] bg-[var(--iw-semantic-action-primary)] text-[var(--iw-semantic-action-primary-text)]"
                    }`}
                  >
                    {yaEsta ? "Agregado" : "Agregar"}
                  </button>
                </li>
              );
            })}
          </ul>
        )
      ) : null}
      <h3 className="mt-4 text-sm font-semibold text-[var(--iw-semantic-text-primary)]">Tu lista</h3>
      {marcados.length === 0 ? (
        <p className="mt-1 text-xs">Todavía no agregas nada.</p>
      ) : (
        <ul className="mt-2 flex flex-wrap gap-2">
          {marcados.map((id) => {
            const fila = porId.get(id);
            return (
              <li
                key={id}
                className="flex items-center gap-1 rounded-full border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] px-3"
              >
                <span className="text-sm">
                  {fila?.nombre ?? id}
                  {fila?.pendiente ? " · pendiente" : ""}
                  {fila?.deLaFinca ? " · de la finca" : ""}
                </span>
                <button
                  type="button"
                  aria-pressed={estacionales.includes(id)}
                  onClick={() => alternarEstacional(id)}
                  className={`min-h-[48px] rounded-full border px-2 text-xs ${
                    estacionales.includes(id)
                      ? "border-[var(--iw-semantic-action-primary)] text-[var(--iw-semantic-action-primary)]"
                      : "border-[var(--iw-semantic-border-default)]"
                  }`}
                >
                  a veces
                </button>
                <button
                  type="button"
                  onClick={() => quitar(id)}
                  aria-label={`Quitar ${fila?.nombre ?? id}`}
                  className="min-h-[48px] rounded-full px-2 text-xs text-[var(--iw-semantic-text-secondary)]"
                >
                  Quitar
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {cargando ? <p className="mt-1 text-xs">Buscando…</p> : null}
      {aviso ? <p className="mt-1 text-xs text-[var(--iw-semantic-status-warning)]" role="status">{aviso}</p> : null}
    </div>
  );
}
