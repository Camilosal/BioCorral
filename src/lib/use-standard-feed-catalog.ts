"use client";

import { useEffect, useState } from "react";
import type { StandardFeedItem } from "@/lib/feeding/standard-feed-catalog";

/**
 * Hook client del catálogo estandarizado de alimentos (IG-001..IG-126).
 * Espejo de use-divipola-catalog: una sola petición a la API
 * /api/produccion/alimentacion/catalogo-estandar (snapshot DB de
 * feed_master_items), caché de módulo compartida entre componentes y
 * remontadas. El enriquecimiento (targetSpecies, regionalNames, description,
 * imageUrl, defaultCategory, defaultFeedType) ya viene en cada item de la API:
 * los componentes solo muestran/filtran sobre `items`.
 */
export interface StandardFeedCatalogData {
  total: number;
  groups: string[];
  items: StandardFeedItem[];
}

const EMPTY_CATALOG: StandardFeedCatalogData = { total: 0, groups: [], items: [] };

let cachedCatalog: StandardFeedCatalogData | null = null;
let pendingFetch: Promise<StandardFeedCatalogData> | null = null;

async function fetchStandardFeedCatalog(): Promise<StandardFeedCatalogData> {
  const res = await fetch("/api/produccion/alimentacion/catalogo-estandar");
  if (!res.ok) throw new Error(`catalogo-estandar ${res.status}`);
  const json = (await res.json()) as Partial<StandardFeedCatalogData>;
  return {
    total: json.total ?? 0,
    groups: json.groups ?? [],
    items: json.items ?? [],
  };
}

export function useStandardFeedCatalog(): {
  items: StandardFeedItem[];
  groups: string[];
  loading: boolean;
} {
  const [catalog, setCatalog] = useState<StandardFeedCatalogData>(cachedCatalog ?? EMPTY_CATALOG);
  const [loading, setLoading] = useState(!cachedCatalog);

  useEffect(() => {
    if (cachedCatalog) {
      // Remount posterior al fetch: sincroniza el estado con la caché de módulo.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setCatalog(cachedCatalog);
      return;
    }
    let cancelled = false;
    pendingFetch = pendingFetch ?? fetchStandardFeedCatalog();
    pendingFetch
      .then((rows) => {
        cachedCatalog = rows;
        if (!cancelled) {
          setCatalog(rows);
          setLoading(false);
        }
      })
      .catch(() => {
        pendingFetch = null;
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return { items: catalog.items, groups: catalog.groups, loading };
}
