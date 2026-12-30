"use client";

/**
 * Cliente del catálogo abierto (`GET /api/public/alimentos`), compartido por el picker de la app y por la
 * calculadora pública.
 *
 * Vive separado de los componentes porque los dos lectores necesitan exactamente lo mismo —una fila por especie,
 * traída una sola vez, buscada sobre el nombre y sus alias sin acentos, con el mismo tope de marcado que valida la
 * frontera de entrada— y la buscaba cada uno por su lado. El catálogo se cachea por especie en el módulo: cambiar
 * de animal y volver no vuelve a bajar 100 filas.
 */
import { useEffect, useState } from "react";
import type { FeedingSpecies } from "@/lib/species";

export interface FilaAlimento {
  id: string;
  nombre: string;
  alias: string[];
  /**
   * Deducción por presentación —forraje, subproducto, semiprocesada—, no afirmación de propiedad: vale para
   * proponer el sello, y el productor la corrige cuando compra el forraje en la plaza o cría el grano acá.
   */
  deLaFinca: boolean;
  /** El maestro todavía no le curó los datos duros; puede estar en la lista pero no entrar a la mezcla. */
  pendiente: boolean;
}

/** Mismo tope que rechaza la frontera de entrada con 400; duplicarlo aquí era prometer algo distinto. */
export const MAX_ALIMENTOS_MARCADOS = 40;

const CACHE = new Map<FeedingSpecies, FilaAlimento[]>();

export const sinAcentos = (v: string): string =>
  v.trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("es");

export function useCatalogoAlimentos(especie: FeedingSpecies): {
  filas: FilaAlimento[];
  cargando: boolean;
} {
  const [estado, setEstado] = useState<{ especie: FeedingSpecies; filas: FilaAlimento[] } | null>(() => {
    const enCache = CACHE.get(especie);
    return enCache ? { especie, filas: enCache } : null;
  });

  useEffect(() => {
    const enCache = CACHE.get(especie);
    if (enCache) {
      setEstado({ especie, filas: enCache });
      return;
    }
    const controlador = new AbortController();
    fetch(`/api/public/alimentos?especie=${encodeURIComponent(especie)}`, { signal: controlador.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error(`El catálogo no respondió (HTTP ${res.status}).`);
        const cuerpo = (await res.json()) as { alimentos: FilaAlimento[] };
        CACHE.set(especie, cuerpo.alimentos);
        setEstado({ especie, filas: cuerpo.alimentos });
      })
      .catch((e: Error) => {
        // El abort es el cambio de especie, no un fallo. Sin red, la lista marcada sigue a la vista.
        if (e.name === "AbortError") return;
        setEstado({ especie, filas: [] });
      });
    return () => controlador.abort();
  }, [especie]);

  return {
    // Mientras el catálogo en vuelo no coincida con la especie de arriba, está cargando: mostrar las filas viejas
    // como si fueran de la especie nueva mezclaría nombres de gallina en una lista de cuy.
    filas: estado?.especie === especie ? estado.filas : [],
    cargando: CACHE.has(especie) ? estado?.especie !== especie : true,
  };
}

/** Búsqueda local sobre nombre y alias, con el tope corto de siempre: suficiente para escoger, nunca el listado gigante. */
export const RESULTADOS_A_LA_VISTA = 8;

export function filtrarAlimentos(filas: readonly FilaAlimento[], texto: string): FilaAlimento[] {
  const busqueda = sinAcentos(texto);
  if (busqueda === "") return [];
  return filas
    .filter((f) => sinAcentos(f.nombre).includes(busqueda) || f.alias.some((n) => sinAcentos(n).includes(busqueda)))
    .slice(0, RESULTADOS_A_LA_VISTA);
}
