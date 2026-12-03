"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { apiFetch } from "@/lib/fetch";
import { applyConceptCustomizations, type ConceptCatalog, type ConceptCustomization } from "./concept-customizations";

export function useCustomizedConcepts<T extends { id: string; concept: string }>(
  catalog: ConceptCatalog, items: readonly T[], enabled = true,
) {
  const [customizations, setCustomizations] = useState<Record<string, ConceptCustomization>>({});
  const [error, setError] = useState("");
  const [loaded, setLoaded] = useState(false);
  const endpoint = `/api/configuracion/conceptos?catalog=${catalog}`;

  const reload = useCallback(async () => {
    try {
      const response = await apiFetch(endpoint, { cache: "no-store" });
      if (!response.ok) throw new Error("No se pudieron cargar los nombres de la granja");
      setCustomizations(await response.json());
      setError("");
      setLoaded(true);
    } catch (cause) {
      setError((cause as Error).message);
      setLoaded(false);
    }
  }, [endpoint]);

  useEffect(() => {
    if (enabled) void Promise.resolve().then(reload);
  }, [enabled, reload]);

  return {
    items: useMemo(() => applyConceptCustomizations(items, customizations), [items, customizations]),
    reload, error, loaded,
  };
}
