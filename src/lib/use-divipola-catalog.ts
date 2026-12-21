"use client";

import { useEffect, useState } from "react";
import type { DivipolaMunicipality } from "@/lib/divipola-catalog";

let cachedMunicipalities: DivipolaMunicipality[] | null = null;
let pendingFetch: Promise<DivipolaMunicipality[]> | null = null;

async function fetchDivipola(): Promise<DivipolaMunicipality[]> {
  const res = await fetch("/api/configuracion/divipola");
  if (!res.ok) throw new Error(`divipola ${res.status}`);
  const json = (await res.json()) as { municipalities?: DivipolaMunicipality[] };
  return json.municipalities ?? [];
}

export function useDivipolaCatalog(): DivipolaMunicipality[] {
  const [municipalities, setMunicipalities] = useState<DivipolaMunicipality[]>(cachedMunicipalities ?? []);

  useEffect(() => {
    if (cachedMunicipalities) {
      // Remount posterior al fetch: sincroniza el estado con la caché de módulo.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setMunicipalities(cachedMunicipalities);
      return;
    }
    let cancelled = false;
    pendingFetch = pendingFetch ?? fetchDivipola();
    pendingFetch
      .then((rows) => {
        cachedMunicipalities = rows;
        if (!cancelled) setMunicipalities(rows);
      })
      .catch(() => {
        pendingFetch = null;
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return municipalities;
}