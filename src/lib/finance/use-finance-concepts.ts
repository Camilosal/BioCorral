"use client";

import { useCallback, useEffect, useState } from "react";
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
  loading: boolean;
  error: string;
  reload: () => Promise<void>;
}

/**
 * Carga el universo ACTIVO de conceptos desde BD (maestro CST/CAP + propios
 * LOC) vía las rutas de Task 8. `items` llega con customizations aplicadas
 * por el loader server-side; `enabled` permite diferir la carga (p. ej.
 * QuickCaptureModal solo cuando está abierto).
 */
export function useFinanceConcepts(
  kind: "egresos",
  enabled?: boolean,
): FinanceConceptsResult<ExpenseFinanceConcept, StandardExpenseFamilyMeta, never>;
export function useFinanceConcepts(
  kind: "capex",
  enabled?: boolean,
): FinanceConceptsResult<CapexFinanceConcept, StandardCapexFamilyMeta, StandardCapexSubfamilyMeta>;
export function useFinanceConcepts(
  kind: "egresos" | "capex",
  enabled = true,
):
  | FinanceConceptsResult<ExpenseFinanceConcept, StandardExpenseFamilyMeta, never>
  | FinanceConceptsResult<CapexFinanceConcept, StandardCapexFamilyMeta, StandardCapexSubfamilyMeta> {
  const endpoint =
    kind === "egresos" ? "/api/finanzas/catalogo-egresos" : "/api/operaciones/activos/catalogo-capex";
  const [items, setItems] = useState<ExpenseFinanceConcept[]>([]);
  const [families, setFamilies] = useState<StandardExpenseFamilyMeta[]>([]);
  const [subfamilies, setSubfamilies] = useState<StandardCapexSubfamilyMeta[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch(endpoint, { cache: "no-store" });
      if (!res.ok) throw new Error("No se pudo cargar el catálogo");
      const data = await res.json();
      setItems(data.items ?? []);
      setFamilies(data.families ?? []);
      setSubfamilies(data.subfamilies ?? []);
      setError("");
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setLoading(false);
    }
  }, [endpoint]);

  useEffect(() => {
    if (!enabled) return;
    void Promise.resolve().then(reload);
  }, [enabled, reload]);

  return {
    items,
    families,
    subfamilies,
    loading,
    error,
    reload,
  } as unknown as
    | FinanceConceptsResult<ExpenseFinanceConcept, StandardExpenseFamilyMeta, never>
    | FinanceConceptsResult<CapexFinanceConcept, StandardCapexFamilyMeta, StandardCapexSubfamilyMeta>;
}