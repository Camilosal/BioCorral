"use client";

import Link from "next/link";
import { useFinanceConcepts, type ExpenseFinanceConcept } from "@/lib/finance/use-finance-concepts";
import { useMemo, useState } from "react";
import { AlertTriangle, BookOpen, CheckCircle2, Info, Search, X } from "lucide-react";
import { Input, Select } from "@/components/ui";
import {
  DRIVER_LABELS,
  TREATMENT_LABELS,
  lookupExpenseFamily,
  resolveExpenseClassificationFrom,
  searchStandardExpenseCatalog,
  type StandardExpenseItem,
} from "@/lib/finance/standard-expense-catalog";

export interface StandardExpenseSelection {
  category: string;
  expenseCatalogId: string;
  expenseFamily: string;
  expenseConcept: string;
  expenseTreatment: string;
  expenseDriver: string;
}

export interface StandardExpensePickerMeta {
  standardItem: StandardExpenseItem | null;
  recommendedUnit?: "unidades" | "kg" | "litros" | "otro";
  isPurchaseWorkflow: boolean;
  isFeedPurchase: boolean;
  isSupplyPurchase: boolean;
  isCapex: boolean;
  supportsSupplyLink: boolean;
}

interface StandardExpensePickerProps {
  value: StandardExpenseSelection;
  onChange: (next: StandardExpenseSelection, meta: StandardExpensePickerMeta) => void;
  includeFeedCategory?: boolean;
  includeManualLabor?: boolean;
  compact?: boolean;
  extraCategories?: string[];
}

const FEED_FAMILY_OPTION = "Compra de alimento";
const LABOR_FAMILY_OPTION = "Mano de obra";

export default function StandardExpensePicker({
  value,
  onChange,
  includeFeedCategory = true,
  includeManualLabor = true,
  compact = false,
  extraCategories = [],
}: StandardExpensePickerProps) {
  const [searchQuery, setSearchQuery] = useState("");

  const { items, families } = useFinanceConcepts("egresos");

  // Ruling 21 (Fase 1, 1.C): familias y clasificación SIEMPRE desde BD (payload
  // de las rutas Task-8). El índice de `resolveExpenseClassificationFrom` se cachea
  // por objeto de fuente (WeakMap): se memoiza la fuente para no reindexar por render.
  const catalogSource = useMemo(() => ({ items, families }), [items, families]);

  const resolvedCurrent = useMemo(
    () =>
      resolveExpenseClassificationFrom(
        {
          type: "egreso",
          category: value.category,
          expenseCatalogId: value.expenseCatalogId || null,
          expenseFamily: value.expenseFamily || null,
          expenseConcept: value.expenseConcept || null,
          expenseTreatment: value.expenseTreatment || null,
          expenseDriver: value.expenseDriver || null,
        },
        catalogSource,
      ),
    [value, catalogSource],
  );

  const selectedStandardItem = useMemo<ExpenseFinanceConcept | null>(
    () => {
      const found = items.find((item) => item.id === value.expenseCatalogId);
      if (found) return found;
      // Fallback: el índice de catalogSource (payload DB) casa por trim/mayúsculas
      // cuando la comparación exacta falla. El origen se deriva igual que en la
      // ruta (LOC-### = propio del tenant, resto = maestro). El cast global a
      // ExpenseFinanceConcept era no sonoro (origin quedaba undefined).
      return resolvedCurrent.standardItem
        ? {
            ...resolvedCurrent.standardItem,
            origin: resolvedCurrent.standardItem.id.startsWith("LOC-")
              ? ("propio" as const)
              : ("maestro" as const),
          }
        : null;
    },
    [items, value.expenseCatalogId, resolvedCurrent.standardItem],
  );

  const activeFamilyName = useMemo(() => {
    if (value.category === FEED_FAMILY_OPTION) return FEED_FAMILY_OPTION;
    if (value.category === LABOR_FAMILY_OPTION) return LABOR_FAMILY_OPTION;
    if (value.expenseFamily && lookupExpenseFamily(families, value.expenseFamily)) {
      return value.expenseFamily;
    }
    if (resolvedCurrent.expenseFamily && lookupExpenseFamily(families, resolvedCurrent.expenseFamily)) {
      return resolvedCurrent.expenseFamily;
    }
    return value.category;
  }, [value.category, value.expenseFamily, resolvedCurrent.expenseFamily, families]);

  const activeFamilyMeta = useMemo(
    () => lookupExpenseFamily(families, activeFamilyName),
    [families, activeFamilyName],
  );

  const familyConcepts = useMemo(() => {
    if (!activeFamilyMeta) return [];
    return items.filter((item) => item.family === activeFamilyMeta.name);
  }, [items, activeFamilyMeta]);

  const searchResults = useMemo(() => {
    if (!searchQuery.trim()) return [] as ExpenseFinanceConcept[];
    return searchStandardExpenseCatalog(searchQuery, {
      excludeFood: !includeFeedCategory,
    }, items).slice(0, compact ? 6 : 10) as ExpenseFinanceConcept[];
  }, [items, searchQuery, includeFeedCategory, compact]);

  // Ruling 21: los grupos de familias vienen del payload DB (flags isOpex /
  // isNonFeedExpense curados en finance_concept_families vía el loader).
  const opexFamilies = useMemo(
    () => families.filter((f) => f.isOpex),
    [families],
  );
  const specialFamilies = useMemo(
    () => families.filter((f) => f.isNonFeedExpense && !f.isOpex),
    [families],
  );

  const emitSelection = (next: StandardExpenseSelection, stdItem: StandardExpenseItem | null) => {
    const famMeta = lookupExpenseFamily(families, next.expenseFamily || next.category);
    const isFeed = next.category === FEED_FAMILY_OPTION || famMeta?.code === "24";
    const isCapex = stdItem?.isCapexConcept || famMeta?.code === "22" || next.category === "Equipamiento";
    const isBio = stdItem?.isBiologicalConcept || famMeta?.code === "23" || next.category === "Compra de gallinas";
    const supportsSupplyLink =
      stdItem?.supportsSupplyInventoryLink ||
      Boolean(
        famMeta &&
          ["01", "02", "03", "04", "08", "09", "10", "11", "12", "13"].includes(famMeta.code),
      ) ||
      next.category === "Compra de insumos" ||
      next.category === "Control sanitario";
    const isPurchaseWorkflow =
      isFeed ||
      isCapex ||
      isBio ||
      Boolean(stdItem?.isPurchaseWorkflow) ||
      (!stdItem && Boolean(famMeta?.isPurchaseWorkflow)) ||
      ["Compra de alimento", "Compra de insumos", "Control sanitario", "Equipamiento", "Compra de gallinas"].includes(
        next.category,
      );

    onChange(next, {
      standardItem: stdItem,
      recommendedUnit: stdItem?.defaultSystemUnit,
      isPurchaseWorkflow,
      isFeedPurchase: next.category === FEED_FAMILY_OPTION,
      isSupplyPurchase: supportsSupplyLink && !isFeed && !isCapex,
      isCapex,
      supportsSupplyLink,
    });
  };

  const handleFamilySelect = (selected: string) => {
    setSearchQuery("");
    if (selected === FEED_FAMILY_OPTION) {
      emitSelection(
        {
          category: FEED_FAMILY_OPTION,
          expenseCatalogId: "CST-278",
          // Ruling 23 (Fase 1, 1.C): familia canónica del maestro (la cadena legacy
          // "24 Alimentación (en otro módulo)" ya no existe en el catálogo DB).
          expenseFamily: "24 Alimentación",
          expenseConcept: "Compra concentrado y granos",
          expenseTreatment: "ALIMENTO",
          expenseDriver: "EVENTO",
        },
        items.find((item) => item.id === "CST-278") ?? null,
      );
      return;
    }
    if (selected === LABOR_FAMILY_OPTION) {
      emitSelection(
        {
          category: LABOR_FAMILY_OPTION,
          expenseCatalogId: "",
          expenseFamily: "Mano de obra (Nómina / jornales)",
          expenseConcept: "",
          expenseTreatment: "FIJO",
          expenseDriver: "MES",
        },
        null,
      );
      return;
    }

    const famMeta = lookupExpenseFamily(families, selected);
    if (famMeta) {
      emitSelection(
        {
          category: famMeta.name,
          expenseCatalogId: "",
          expenseFamily: famMeta.name,
          expenseConcept: "",
          expenseTreatment: famMeta.defaultTreatment,
          expenseDriver: famMeta.defaultDriver,
        },
        null,
      );
      return;
    }

    const legacyResolved = resolveExpenseClassificationFrom({ type: "egreso", category: selected }, catalogSource);
    emitSelection(
      {
        category: selected,
        expenseCatalogId: legacyResolved.expenseCatalogId || "",
        expenseFamily: legacyResolved.expenseFamily || "",
        expenseConcept: legacyResolved.expenseConcept || "",
        expenseTreatment: legacyResolved.expenseTreatment || "VARIABLE",
        expenseDriver: legacyResolved.expenseDriver || "UNIDAD_MENSUAL",
      },
      legacyResolved.standardItem,
    );
  };

  const handleConceptSelect = (catalogId: string) => {
    if (!catalogId) {
      const fam = activeFamilyMeta;
      emitSelection(
        {
          category: fam?.name || value.category,
          expenseCatalogId: "",
          expenseFamily: fam?.name || value.expenseFamily,
          expenseConcept: "",
          expenseTreatment: fam?.defaultTreatment || value.expenseTreatment || "VARIABLE",
          expenseDriver: fam?.defaultDriver || value.expenseDriver || "UNIDAD_MENSUAL",
        },
        null,
      );
      return;
    }
    const item = items.find((entry) => entry.id === catalogId);
    if (!item) return;
    emitSelection(
      {
        category: item.familyCode === "24" ? FEED_FAMILY_OPTION : item.family,
        expenseCatalogId: item.id,
        expenseFamily: item.family,
        expenseConcept: item.concept,
        expenseTreatment: item.treatment,
        expenseDriver: item.driver,
      },
      item,
    );
  };

  const applySearchResult = (item: StandardExpenseItem) => {
    setSearchQuery("");
    emitSelection(
      {
        category: item.familyCode === "24" ? FEED_FAMILY_OPTION : item.family,
        expenseCatalogId: item.id,
        expenseFamily: item.family,
        expenseConcept: item.concept,
        expenseTreatment: item.treatment,
        expenseDriver: item.driver,
      },
      item,
    );
  };

  const nonStandardExtras = extraCategories.filter(
    (c) =>
      c !== FEED_FAMILY_OPTION &&
      c !== LABOR_FAMILY_OPTION &&
      !lookupExpenseFamily(families, c),
  );

  return (
    <div className="space-y-3 rounded-[var(--iw-radius-card)] border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-subtle)] p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--iw-semantic-text-primary)]">
          <BookOpen className="h-3.5 w-3.5 text-[var(--iw-semantic-action-primary)]" aria-hidden="true" />
          <span>Catálogo estándar de egresos (Familia / centro y Concepto)</span>
        </span>
        {selectedStandardItem && (
          <span className="rounded border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--iw-semantic-action-primary)]">
            {selectedStandardItem.id} · {selectedStandardItem.priority}
            {selectedStandardItem.origin === "propio" ? " · Propio" : ""}
          </span>
        )}
      </div>

      {/* Búsqueda rápida por concepto o código */}
      <div className="relative">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--iw-semantic-text-secondary)]"
            aria-hidden="true"
          />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar concepto o código (ej: vacuna, cubeta, viruta, luz, CST-090)..."
            className="pl-9 pr-8"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--iw-semantic-text-secondary)] hover:text-[var(--iw-semantic-text-primary)]"
              aria-label="Limpiar búsqueda de concepto"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        {searchResults.length > 0 && (
          <div className="mt-1.5 max-h-56 overflow-y-auto rounded-[var(--iw-radius-control)] border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] p-1 shadow-sm">
            {searchResults.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => applySearchResult(item)}
                className="flex w-full items-start justify-between gap-2 rounded px-2.5 py-2 text-left text-xs transition-colors hover:bg-[var(--iw-semantic-bg-subtle)]"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-[var(--iw-semantic-text-primary)]">
                    <span className="mr-1.5 font-mono text-[11px] text-[var(--iw-semantic-action-primary)]">
                      {item.id}
                    </span>
                    {item.concept}
                    {item.origin === "propio" && (
                      <span className="ml-1.5 rounded border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-subtle)] px-1 py-0.5 text-[10px] font-semibold text-[var(--iw-semantic-text-secondary)]">
                        Propio
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-[var(--iw-semantic-text-secondary)]">
                    {item.family} · {TREATMENT_LABELS[item.treatment]}
                  </div>
                </div>
                <span className="shrink-0 rounded border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-subtle)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--iw-semantic-text-secondary)]">
                  {item.priority}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Selección en 2 niveles: Familia / centro + Concepto individual */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Select
          label="Familia / centro de costo"
          value={activeFamilyName}
          onChange={(e) => handleFamilySelect(e.target.value)}
        >
          <optgroup label="Operación directa / módulos vinculados">
            {includeFeedCategory && (
              <option value={FEED_FAMILY_OPTION}>Compra de alimento (Módulo Alimentación)</option>
            )}
            {includeManualLabor && (
              <option value={LABOR_FAMILY_OPTION}>Mano de obra (Nómina y jornales)</option>
            )}
          </optgroup>
          <optgroup label="Familias operativas estándar (OPEX)">
            {opexFamilies.map((fam) => (
              <option key={fam.name} value={fam.name}>
                {fam.name} ({fam.conceptsCount})
              </option>
            ))}
          </optgroup>
          <optgroup label="No OPEX / CapEx / Financiero / Exclusiones">
            {specialFamilies.map((fam) => (
              <option key={fam.name} value={fam.name}>
                {fam.name} · {TREATMENT_LABELS[fam.defaultTreatment]}
              </option>
            ))}
          </optgroup>
          {nonStandardExtras.length > 0 && (
            <optgroup label="Categorías legadas o personalizadas de la finca">
              {nonStandardExtras.map((extra) => (
                <option key={extra} value={extra}>
                  {extra}
                </option>
              ))}
            </optgroup>
          )}
        </Select>

        <Select
          label="Concepto individual (Catálogo CST)"
          value={value.expenseCatalogId || ""}
          onChange={(e) => handleConceptSelect(e.target.value)}
          disabled={familyConcepts.length === 0}
        >
          <option value="">
            {familyConcepts.length > 0
              ? `General de ${activeFamilyMeta?.label || "la familia"} (${familyConcepts.length} conceptos)`
              : "Usa descripción libre para esta categoría"}
          </option>
          {familyConcepts.map((item) => (
            <option key={item.id} value={item.id}>
              {item.id} · {item.concept} [{item.priority}]
              {item.origin === "propio" ? " · Propio" : ""}
            </option>
          ))}
        </Select>
      </div>

      {/* Metadatos y guías del catálogo */}
      {(selectedStandardItem || activeFamilyMeta) && (
        <div className="space-y-2 rounded-[var(--iw-radius-control)] border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] p-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 rounded border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-subtle)] px-2 py-0.5 text-[11px] font-semibold text-[var(--iw-semantic-text-primary)]">
              <CheckCircle2 className="h-3 w-3 text-[var(--iw-semantic-status-success)]" aria-hidden="true" />
              {TREATMENT_LABELS[
                (selectedStandardItem?.treatment ||
                  activeFamilyMeta?.defaultTreatment ||
                  "VARIABLE") as keyof typeof TREATMENT_LABELS
              ] || "OPEX"}
            </span>
            <span className="rounded border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-subtle)] px-2 py-0.5 text-[11px] text-[var(--iw-semantic-text-secondary)]">
              Driver:{" "}
              {DRIVER_LABELS[
                (selectedStandardItem?.driver ||
                  activeFamilyMeta?.defaultDriver ||
                  "UNIDAD_MENSUAL") as keyof typeof DRIVER_LABELS
              ] || "Por unidad"}
            </span>
            {selectedStandardItem && (
              <span className="rounded border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-subtle)] px-2 py-0.5 text-[11px] text-[var(--iw-semantic-text-secondary)]">
                Unidad: {selectedStandardItem.costUnit}
              </span>
            )}
            {(selectedStandardItem?.isSharedProrationCandidate ||
              (activeFamilyMeta?.sharedConceptsCount ?? 0) > 0) && (
              <span className="rounded border border-[var(--iw-semantic-status-warning)]/40 bg-[var(--iw-color-paper)] px-2 py-0.5 text-[11px] font-medium text-[var(--iw-semantic-status-warning)]">
                Costo compartido · Prorrateo sugerido
              </span>
            )}
          </div>

          {selectedStandardItem && !compact && (
            <div className="space-y-1 text-[11px] text-[var(--iw-semantic-text-secondary)]">
              {selectedStandardItem.measurementEvidence && (
                <p>
                  <strong className="text-[var(--iw-semantic-text-primary)]">Evidencia:</strong>{" "}
                  {selectedStandardItem.measurementEvidence}
                </p>
              )}
              {selectedStandardItem.controlNote && (
                <p className="flex items-start gap-1">
                  <Info className="mt-0.5 h-3 w-3 shrink-0 text-[var(--iw-semantic-action-primary)]" aria-hidden="true" />
                  <span>
                    <strong className="text-[var(--iw-semantic-text-primary)]">Control:</strong>{" "}
                    {selectedStandardItem.controlNote}
                    {selectedStandardItem.noDuplicateWith
                      ? ` · ${selectedStandardItem.noDuplicateWith}`
                      : ""}
                  </span>
                </p>
              )}
            </div>
          )}

          {(activeFamilyMeta?.code === "22" || selectedStandardItem?.isCapexConcept) && (
            <p className="flex items-start gap-1.5 rounded border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-subtle)] px-2.5 py-1.5 text-[11px] text-[var(--iw-semantic-text-primary)]">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--iw-semantic-status-warning)]" aria-hidden="true" />
              <span>
                <strong>No OPEX (CapEx · 242 conceptos CAP-001..CAP-242):</strong> Se excluye del costo operativo mensual y se deprecia según familia, subfamilia y vida útil estándar. Registra la ficha en{" "}
                <Link href="/operaciones/activos?nuevo=1" className="font-semibold underline">
                  Almacén → Activos y CapEx
                </Link>
                .
              </span>
            </p>
          )}

          {(activeFamilyMeta?.code === "23" || selectedStandardItem?.isBiologicalConcept) && (
            <p className="flex items-start gap-1.5 rounded border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-subtle)] px-2.5 py-1.5 text-[11px] text-[var(--iw-semantic-text-primary)]">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--iw-semantic-action-primary)]" aria-hidden="true" />
              <span>
                <strong>Activo biológico:</strong> Recomendado registrarlo en{" "}
                <Link href="/produccion/adquisiciones" className="font-semibold underline">
                  Producción → Adquisiciones
                </Link>{" "}
                para crear el lote/animal automáticamente.
              </span>
            </p>
          )}

          {(activeFamilyMeta?.code === "26" || activeFamilyMeta?.code === "25" || activeFamilyMeta?.code === "21") && (
            <p className="flex items-start gap-1.5 rounded border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-subtle)] px-2.5 py-1.5 text-[11px] text-[var(--iw-semantic-text-secondary)]">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--iw-semantic-status-warning)]" aria-hidden="true" />
              <span>
                <strong>Clasificado como No OPEX ({TREATMENT_LABELS[activeFamilyMeta.defaultTreatment]}):</strong> Registra el movimiento en caja/finanzas pero no altera el costo unitario real por huevo o kg de carne.
              </span>
            </p>
          )}
        </div>
      )}
    </div>
  );
}
