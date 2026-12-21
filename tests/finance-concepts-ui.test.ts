import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

function readSource(relPath: string): string {
  return readFileSync(path.join(process.cwd(), relPath), "utf8");
}

const HOOK_PATH = "src/lib/finance/use-finance-concepts.ts";

describe("Hook useFinanceConcepts — fuente DB sin overlay local", () => {
  it("expone useFinanceConcepts consumiendo los endpoints de Task 8 y no reaplica customizations", () => {
    const hook = readSource(HOOK_PATH);
    expect(hook).toContain('export function useFinanceConcepts');
    expect(hook).toContain('"/api/finanzas/catalogo-egresos"');
    expect(hook).toContain('"/api/operaciones/activos/catalogo-capex"');
    expect(hook).not.toContain("applyConceptCustomizations");
    expect(hook).not.toContain("use-customized-concepts");
    expect(hook).toContain("origin");
  });
});

describe("Pestañas de Configuración > Catálogos consumen catálogo DB", () => {
  it("EgresosCatalogTab usa useFinanceConcepts(\"egresos\") y ya no importa el catálogo estático", () => {
    const tab = readSource("src/app/(app)/configuracion/catalogos/_components/EgresosCatalogTab.tsx");
    expect(tab).toContain('useFinanceConcepts("egresos")');
    expect(tab).not.toContain("STANDARD_EXPENSE_CATALOG");
    expect(tab).not.toContain("useCustomizedConcepts");
    // El overlay "Editar" queda restringido al maestro (LOC se edita en Task 10)
    expect(tab).toContain('origin === "maestro"');
  });

  it("CapexCatalogTab usa useFinanceConcepts(\"capex\") y ya no importa el catálogo estático", () => {
    const tab = readSource("src/app/(app)/configuracion/catalogos/_components/CapexCatalogTab.tsx");
    expect(tab).toContain('useFinanceConcepts("capex")');
    expect(tab).not.toContain("STANDARD_CAPEX_CATALOG");
    expect(tab).not.toContain("useCustomizedConcepts");
    expect(tab).toContain('origin === "maestro"');
  });
});

describe("Pickers estándar leen el universo DB (maestro + propio)", () => {
  it("StandardExpensePicker usa el hook y marca los conceptos propios con badge", () => {
    const picker = readSource("src/components/finance/StandardExpensePicker.tsx");
    expect(picker).toContain('useFinanceConcepts("egresos")');
    expect(picker).not.toContain("STANDARD_EXPENSE_CATALOG");
    expect(picker).not.toContain("useCustomizedConcepts");
    expect(picker).toContain('origin === "propio"');
  });

  it("StandardCapexPicker usa el hook y ya no importa el catálogo estático", () => {
    const picker = readSource("src/components/finance/StandardCapexPicker.tsx");
    expect(picker).toContain('useFinanceConcepts("capex")');
    expect(picker).not.toContain("STANDARD_CAPEX_CATALOG");
    expect(picker).not.toContain("useCustomizedConcepts");
    expect(picker).toContain('origin === "propio"');
  });
});

describe("Consumidores client restantes migrated", () => {
  it("QuickCaptureModal usa el hook de egresos en vez del catálogo estático", () => {
    const modal = readSource("src/components/QuickCaptureModal.tsx");
    expect(modal).toContain('useFinanceConcepts("egresos"');
    expect(modal).not.toContain("STANDARD_EXPENSE_CATALOG");
    expect(modal).not.toContain("useCustomizedConcepts");
  });

  it("finanzas/presupuestos usa el hook de egresos (Ruling 9)", () => {
    const page = readSource("src/app/(app)/finanzas/presupuestos/page.tsx");
    expect(page).toContain('useFinanceConcepts("egresos")');
    expect(page).not.toContain("STANDARD_EXPENSE_CATALOG");
    expect(page).not.toContain("useCustomizedConcepts");
  });

  it("operaciones/activos resuelve conceptos CapEx desde el hook (Ruling 9)", () => {
    const page = readSource("src/app/(app)/operaciones/activos/page.tsx");
    expect(page).toContain('useFinanceConcepts("capex")');
    expect(page).not.toContain("findStandardCapexById");
    expect(page).not.toContain("STANDARD_CAPEX_CATALOG");
  });
});

describe("Catálogos estáticos permanecen como semilla", () => {
  it("los exports STANDARD_*_CATALOG siguen existiendo (fuente de seed)", () => {
    expect(readSource("src/lib/finance/standard-expense-catalog.ts")).toContain(
      "export const STANDARD_EXPENSE_CATALOG",
    );
    expect(readSource("src/lib/finance/standard-capex-catalog.ts")).toContain(
      "export const STANDARD_CAPEX_CATALOG",
    );
  });
});