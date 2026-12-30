"use client";
// src/components/FeedPicker.tsx
/**
 * «¿Qué les das?» — el buscador-agrega de la despensa, compartido por la calculadora pública y el formulador. El
 * productor escribe, agrega uno por uno y ve «Tu lista» siempre a la vista: lo agregado se fuerza dentro de la
 * mezcla y el catálogo la completa. Trae del picker público solo identidad y sellos; el sello «a veces» vive en
 * `estacionales ⊆ marcados`. La bajada del catálogo, la búsqueda sin acentos y el tope de 40 viven en
 * `catalogo-alimentos-client.ts`, que es lo mismo que usa la ventana «Mis alimentos» de la calculadora. La
 * pregunta del campo la renderiza el formulario sobre `picker-buscar`.
 */
import { useCallback, useMemo, useState } from "react";
import {
  MAX_ALIMENTOS_MARCADOS,
  filtrarAlimentos,
  useCatalogoAlimentos,
  type FilaAlimento,
} from "@/lib/feeding/catalogo-alimentos-client";
import type { FeedingSpecies } from "@/lib/species";

export type { FilaAlimento };

export function FeedPicker(props: {
  especie: FeedingSpecies;
  marcados: string[];
  estacionales: string[];
  onCambiar: (marcados: string[], estacionales: string[]) => void;
  /**
   * Origen declarado por el productor, por fila: `producidos` lo cría él, `comprados` lo compra. La marca manda
   * sobre la deducción del catálogo —que mira cuánta agua trae el bocado y se equivoca cuando el forraje viene de
   * la plaza o el maíz se cosecha acá— y viaja al motor como `producidos=`/`comprados=`.
   */
  producidos: string[];
  comprados: string[];
  onOrigen: (id: string, criado: boolean) => void;
  /**
   * Solo la cuenta: el origen con el que el motor calculó LO QUE YA ENTRÓ al plato, por clase del maestro. Sin
   * marca, el motor deduce por presentación y además mira si el saco tiene costo registrado, así que una fila
   * puede estar contándose como propia mientras el chip, que solo ve el catálogo, diría lo contrario.
   */
  origenEnMezcla?: Record<string, boolean>;
  /**
   * Solo la cuenta: las clases del maestro que ya tienen saco en la despensa de la granja. Es un sello, no un
   * filtro —agregar sigue siendo decisión del productor— y sirve para que sepa qué puede marcar sin escribir
   * precio, porque el precio ya está en su ficha.
   */
  enBodega?: string[];
}) {
  const {
    especie, marcados, estacionales, onCambiar, producidos, comprados, onOrigen, origenEnMezcla = {},
    enBodega = [],
  } = props;
  const [q, setQ] = useState("");
  const { filas, cargando } = useCatalogoAlimentos(especie);
  const [aviso, setAviso] = useState("");
  // El sello de origen de una fila marcada no puede depender de la búsqueda actual, o el campo de precio de
  // finca desaparece al buscar otra palabra.
  const porId = useMemo(() => new Map(filas.map((f) => [f.id, f])), [filas]);
  const enBodegaSet = useMemo(() => new Set(enBodega), [enBodega]);

  const informar = useCallback((siguientes: string[], estacionalesSiguientes: string[]) => {
    onCambiar(siguientes, estacionalesSiguientes);
  }, [onCambiar]);

  const agregar = (id: string) => {
    if (marcados.includes(id)) return;
    if (marcados.length >= MAX_ALIMENTOS_MARCADOS) {
      setAviso(`Puedes marcar hasta ${MAX_ALIMENTOS_MARCADOS} alimentos.`);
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

  const resultados = filtrarAlimentos(filas, q);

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
      {q.trim() !== "" ? (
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
                    {enBodegaSet.has(fila.id) ? " · en tu bodega" : ""}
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
        <p className="mt-1 text-xs">
          Lista vacía: la mezcla se busca en todo el catálogo al menor costo. Agrega solo lo que de verdad les
          das, que lo agregado se obliga a entrar.
        </p>
      ) : (
        <ul className="mt-2 flex flex-wrap gap-2">
          {marcados.map((id) => {
            const fila = porId.get(id);
            // Efectivo: la marca si el productor habló; si no, lo que el motor resolvió para esta fila (`origenEnMezcla`)
            // y, entre las que no entraron, la deducción del catálogo —que es solo una sugerencia: el motor también
            // mira si la granja tiene ficha del alimento.
            const criado = comprados.includes(id) ? false : producidos.includes(id) ? true
              : origenEnMezcla[id] ?? fila?.deLaFinca ?? false;
            return (
              <li
                key={id}
                className="flex items-center gap-1 rounded-full border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] px-3"
              >
                <span className="text-sm">
                  {fila?.nombre ?? id}
                  {fila?.pendiente ? " · pendiente" : ""}
                </span>
                <button
                  type="button"
                  aria-pressed={criado}
                  onClick={() => onOrigen(id, !criado)}
                  title="Márcalo si lo crías tú, desmárcalo si lo compras en la plaza. Sin marcar, la calculadora lo deduce del tipo de alimento."
                  className={`min-h-[48px] rounded-full border px-2 text-xs ${
                    criado
                      ? "border-[var(--iw-semantic-action-primary)] text-[var(--iw-semantic-action-primary)]"
                      : "border-[var(--iw-semantic-border-default)]"
                  }`}
                >
                  de la finca
                </button>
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
