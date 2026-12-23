"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { apiFetch } from "@/lib/fetch";
import type { StandardExpenseFamilyMeta, StandardExpenseItem } from "./standard-expense-catalog";
import type {
  StandardCapexFamilyMeta,
  StandardCapexItem,
  StandardCapexSubfamilyMeta,
} from "./standard-capex-catalog";

export type FinanceConceptOrigin = "maestro" | "propio";

/**
 * Forma genérica de un concepto financiero tal como lo devuelven las rutas
 * Task 8 (`origin` ya viene en el payload; el overlay de customizations se
 * aplica server-side en los loaders y el hook NO lo vuelve a aplicar).
 */
export interface FinanceConceptItem {
  id: string;
  concept: string;
  origin: FinanceConceptOrigin;
  [key: string]: unknown;
}

export type ExpenseFinanceConcept = StandardExpenseItem & { origin: FinanceConceptOrigin };
export type CapexFinanceConcept = StandardCapexItem & { origin: FinanceConceptOrigin };

export interface FinanceConceptsResult<TItem, TFamilies, TSubfamilies> {
  items: TItem[];
  families: TFamilies[];
  subfamilies: TSubfamilies[];
  /** Familias marcadas de 1 toque en BD (ruta de egresos; capex devuelve []). */
  quickCaptureFamilies: string[];
  loading: boolean;
  error: string;
  reload: () => Promise<void>;
}

export interface FinanceConceptsOptions {
  /**
   * Pide al endpoint el universo de gestión (Ruling 11): maestros activos + TODOS
   * los LOC de la granja (activos e inactivos), para que la UI de Configuración
   * pueda reactivar/editar conceptos propios desactivados. Los pickers y el
   * resto de consumidores NO usan esta opción: siguen con universo activo.
   */
  includeInactive?: boolean;
}

/**
 * Carga el universo ACTIVO de conceptos desde BD (maestro CST/CAP + propios
 * LOC) vía las rutas de Task 8. `items` llega con customizations aplicadas
 * por el loader server-side; `enabled` permite diferir la carga (p. ej.
 * QuickCaptureModal solo cuando está abierto). Con
 * `{ includeInactive: true }` se solicita el universo de gestión de la pestaña
 * de Configuración (ver FinanceConceptsOptions).
 */
export function useFinanceConcepts(
  kind: "egresos",
  enabled?: boolean,
  options?: FinanceConceptsOptions,
): FinanceConceptsResult<ExpenseFinanceConcept, StandardExpenseFamilyMeta, never>;
export function useFinanceConcepts(
  kind: "capex",
  enabled?: boolean,
  options?: FinanceConceptsOptions,
): FinanceConceptsResult<CapexFinanceConcept, StandardCapexFamilyMeta, StandardCapexSubfamilyMeta>;
export function useFinanceConcepts(
  kind: "egresos" | "capex",
  enabled = true,
  options?: FinanceConceptsOptions,
):
  | FinanceConceptsResult<ExpenseFinanceConcept, StandardExpenseFamilyMeta, never>
  | FinanceConceptsResult<CapexFinanceConcept, StandardCapexFamilyMeta, StandardCapexSubfamilyMeta> {
  const endpoint =
    kind === "egresos" ? "/api/finanzas/catalogo-egresos" : "/api/operaciones/activos/catalogo-capex";
  const includeInactive = options?.includeInactive === true;
  const url = includeInactive ? `${endpoint}?includeInactive=true` : endpoint;
  const [items, setItems] = useState<ExpenseFinanceConcept[]>([]);
  const [families, setFamilies] = useState<StandardExpenseFamilyMeta[]>([]);
  const [subfamilies, setSubfamilies] = useState<StandardCapexSubfamilyMeta[]>([]);
  const [quickCaptureFamilies, setQuickCaptureFamilies] = useState<string[]>([]);
  // Estado interno del fetch; `loading` expuesto se deriva abajo para que
  // deshabilitado reporte false de inmediato (antes quedaba colgado en true).
  const [fetching, setFetching] = useState(enabled);
  const [error, setError] = useState("");
  // Secuencia de peticiones: solo la última respuesta puede escribir estado
  // (evita que un fetch obsoleto pise a uno posterior al alternar `enabled`).
  const requestSeq = useRef(0);

  const reload = useCallback(async () => {
    const seq = ++requestSeq.current;
    setFetching(true);
    try {
      const res = await apiFetch(url, { cache: "no-store" });
      if (seq !== requestSeq.current) return; // respuesta obsoleta
      if (!res.ok) throw new Error("No se pudo cargar el catálogo");
      const data = await res.json();
      setItems(data.items ?? []);
      setFamilies(data.families ?? []);
      setSubfamilies(data.subfamilies ?? []);
      setQuickCaptureFamilies(data.quickCaptureFamilies ?? []);
      setError("");
    } catch (cause) {
      if (seq !== requestSeq.current) return; // respuesta obsoleta
      setError((cause as Error).message);
    } finally {
      if (seq === requestSeq.current) setFetching(false);
    }
  }, [url]);

  useEffect(() => {
    if (!enabled) {
      // Deshabilitado: invalida cualquier fetch en vuelo; `loading` derivado
      // abajo ya reporta false sin necesidad de setState en el efecto.
      requestSeq.current += 1;
      return;
    }
    void Promise.resolve().then(reload);
  }, [enabled, reload]);

  // Honesto: deshabilitado nunca hay fetch propio → false; habilitado refleja
  // el fetch en vuelo (incluido el inicial diferido por microtask).
  const loading = enabled && fetching;

  return {
    items,
    families,
    subfamilies,
    quickCaptureFamilies,
    loading,
    error,
    reload,
  } as unknown as
    | FinanceConceptsResult<ExpenseFinanceConcept, StandardExpenseFamilyMeta, never>
    | FinanceConceptsResult<CapexFinanceConcept, StandardCapexFamilyMeta, StandardCapexSubfamilyMeta>;
}
