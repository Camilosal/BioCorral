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
    expect(tab).toContain('useFinanceConcepts("egresos"');
    expect(tab).not.toContain("STANDARD_EXPENSE_CATALOG");
    expect(tab).not.toContain("useCustomizedConcepts");
    // El overlay "Editar" queda restringido al maestro (LOC se gestiona en Task 10)
    expect(tab).toContain('origin === "maestro"');
  });

  it("CapexCatalogTab usa useFinanceConcepts(\"capex\") y ya no importa el catálogo estático", () => {
    const tab = readSource("src/app/(app)/configuracion/catalogos/_components/CapexCatalogTab.tsx");
    expect(tab).toContain('useFinanceConcepts("capex"');
    expect(tab).not.toContain("STANDARD_CAPEX_CATALOG");
    expect(tab).not.toContain("useCustomizedConcepts");
    expect(tab).toContain('origin === "maestro"');
  });
});

describe("Task 10 — UI de tenant gestiona conceptos propios (LOC)", () => {
  it("las pestañas de egresos y CAPEX ofrecen gestión de conceptos propios", () => {
    const egresos = readSource("src/app/(app)/configuracion/catalogos/_components/EgresosCatalogTab.tsx");
    const capex = readSource("src/app/(app)/configuracion/catalogos/_components/CapexCatalogTab.tsx");
    expect(egresos).toContain("Nuevo concepto");
    expect(egresos).toContain("conceptos-propios");
    expect(capex).toContain("Nuevo concepto");
    expect(capex).toContain("conceptos-propios");
  });

  it("las pestañas de configuración piden includeInactive y marcan los LOC inactivos (Ruling 11)", () => {
    for (const relPath of [
      "src/app/(app)/configuracion/catalogos/_components/EgresosCatalogTab.tsx",
      "src/app/(app)/configuracion/catalogos/_components/CapexCatalogTab.tsx",
    ]) {
      const tab = readSource(relPath);
      // La pestaña de gestión necesita ver LOC inactivos para poder reactivarlos.
      expect(tab).toContain("includeInactive: true");
      expect(tab).toContain("Inactivo");
      // Las acciones de gestión (crear/editar/desactivar/eliminar) exigen catalogs:write.
      expect(tab).toContain('"catalogs:write"');
    }
  });

  it("el hook acepta la opción includeInactive sin alterar el endpoint por defecto", () => {
    const hook = readSource(HOOK_PATH);
    expect(hook).toContain("includeInactive");
    expect(hook).toContain("includeInactive=true");
  });

  it("ConceptLocalForm consume la API de conceptos propios y usa vocabularios controlados", () => {
    const form = readSource("src/app/(app)/configuracion/catalogos/_components/ConceptLocalForm.tsx");
    expect(form).toContain("/api/configuracion/conceptos-propios");
    expect(form).toContain("TREATMENT_LABELS");
    expect(form).toContain("DRIVER_LABELS");
    expect(form).toContain("CAPEX_CLASSIFICATION_LABELS");
    expect(form).toContain("role=\"alert\"");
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

describe("QuickCapture con lista de 1 toque curada en BD", () => {
  it("ni el modal ni las convenciones conocen familias por literal", () => {
    const modal = readSource("src/components/QuickCaptureModal.tsx");
    const conventions = readSource("src/lib/finance/finance-conventions.ts");
    const wrapper = readSource("src/lib/finance/standard-expense-catalog.ts");
    for (const src of [modal, conventions, wrapper]) {
      expect(src.includes("QUICK_CAPTURE_STANDARD_FAMILY_NAMES")).toBe(false);
    }
    expect(modal).toContain("quickCaptureFamilies");
    expect(modal.includes('"16 Administración y TIC"')).toBe(false);
    // La ruta debe servir la bandera y el hook debe exponerla.
    expect(readSource("src/app/api/finanzas/catalogo-egresos/route.ts")).toContain("isQuickCapture");
    expect(readSource("src/lib/finance/use-finance-concepts.ts")).toContain("quickCaptureFamilies");
  });
});

describe("Catálogos estáticos ya no existen", () => {
  it("los exports STANDARD_*_CATALOG se borraron (la fuente es BD)", () => {
    expect(readSource("src/lib/finance/standard-expense-catalog.ts")).not.toContain(
      "export const STANDARD_EXPENSE_CATALOG",
    );
    expect(readSource("src/lib/finance/standard-capex-catalog.ts")).not.toContain(
      "export const STANDARD_CAPEX_CATALOG",
    );
  });
});

describe("Fix-round 1 (review Task 9) — defectos corregidos", () => {
  it("QuickCaptureModal resuelve el concepto enviado desde los items DB del hook, no desde el índice estático", () => {
    const modal = readSource("src/components/QuickCaptureModal.tsx");
    // findStandardExpenseById solo indexa el catálogo estático: con LOC-### el
    // submit enviaba expenseCatalogId/expenseConcept null y evadía la validación Task 6.
    expect(modal).not.toContain("findStandardExpenseById");
    expect(modal).toContain("farmExpenseConcepts.find((item) => item.id === expCatalogId)");
  });

  it("StandardExpensePicker deriva origin del item DB y etiqueta el fallback por prefijo LOC- sin cast global", () => {
    const picker = readSource("src/components/finance/StandardExpensePicker.tsx");
    expect(picker).not.toContain("as ExpenseFinanceConcept | null");
    // M1 (review Fase 1): el fallback ya no asume "maestro" — el origen se deriva
    // igual que en la ruta Task 8 (LOC-### = propio del tenant).
    expect(picker).toContain('id.startsWith("LOC-")');
  });

  it("las pestañas de catálogos indican carga en vez del empty state mientras loading", () => {
    for (const relPath of [
      "src/app/(app)/configuracion/catalogos/_components/EgresosCatalogTab.tsx",
      "src/app/(app)/configuracion/catalogos/_components/CapexCatalogTab.tsx",
    ]) {
      const tab = readSource(relPath);
      const loadingIdx = tab.indexOf("Cargando");
      const emptyIdx = tab.indexOf("<EmptyState");
      expect(loadingIdx).toBeGreaterThan(-1);
      expect(emptyIdx).toBeGreaterThan(-1);
      expect(loadingIdx).toBeLessThan(emptyIdx);
    }
  });

  it("el hook no deja loading en true cuando enabled=false y descarta respuestas obsoletas", () => {
    const hook = readSource(HOOK_PATH);
    expect(hook).not.toContain("if (!enabled) return;");
    expect(hook).toContain("useRef");
  });
});

describe("Fix-round 1 (review Task 10) — defectos corregidos", () => {
  it("ConceptLocalForm envía family junto a newFamily al crear familia nueva (contrato API Task 5)", () => {
    const form = readSource("src/app/(app)/configuracion/catalogos/_components/ConceptLocalForm.tsx");
    // Critical #1: la API POST exige `family` siempre (route.ts:254-256) incluso
    // cuando procesa `newFamily`. Sin `body.family = familyValue` en la rama
    // useNewFamily, el submit de "➕ Nueva familia" devuelve 400. La rama debe
    // enviar ambos campos con el mismo nombre; familyCode/familyLabel se derivan
    // server-side vía ensureLocalFamily (route.ts:260-267), igual que el test
    // Task-5 (conceptos-propios.test.ts:365-372) que envía family+newFamily.
    expect(form).toContain(
      "if (useNewFamily) {\n        body.family = familyValue;\n        body.newFamily = familyValue;",
    );
  });
});

describe("Task 11 — UI super-admin de curaduría del maestro", () => {
  it("la pestaña super-admin de conceptos maestros existe y está gateada", () => {
    const page = readSource("src/app/(app)/configuracion/conceptos-maestros/page.tsx");
    expect(page).toContain("canManagePlatformTenants");
    const nav = readSource("src/lib/navigation.ts");
    expect(nav).toContain("conceptos-maestros");
  });
});

describe("Task 11 fix-round 1 — Minors de review corregidos", () => {
  const TABLE_PATH =
    "src/app/(app)/configuracion/conceptos-maestros/_components/MaestrosConceptosTable.tsx";

  it("#1 no declara un estado saving muerto en la tabla (solo el formulario lo usa)", () => {
    const table = readSource(TABLE_PATH);
    const matches = table.match(/const \[saving, setSaving\] = useState\(false\);/g) ?? [];
    expect(matches).toHaveLength(1);
  });

  it("#2 loadFamilies tiene guard de respuesta obsoleta y propaga el error a actionError", () => {
    const table = readSource(TABLE_PATH);
    const block = table.slice(table.indexOf("const loadFamilies"), table.indexOf("// Microtask"));
    expect(block.length).toBeGreaterThan(0);
    expect(block).toContain("familiesSeq");
    expect(block).toContain("seq !== familiesSeq.current");
    expect(block).toContain("setActionError");
  });

  it("#3 el payload de edición omite familyCode/familyLabel cuando la familia no matchea (PUT es patch)", () => {
    const table = readSource(TABLE_PATH);
    // Defecto de datos: familyCode: "" llegaba a str("") y blank-earaba la
    // columna — la API solo omite el campo cuando viene undefined
    // (assign() en route.ts PUT), no cuando es string vacío.
    expect(table).not.toContain('familyCode: selectedFamily?.code ?? ""');
    expect(table).toContain("if (selectedFamily?.code) {");
    expect(table).toContain("body.familyCode = selectedFamily.code;");
  });

  it("#4 el 409 al eliminar con historia muestra el conteo de usos", () => {
    const table = readSource(TABLE_PATH);
    expect(table).toContain("Usos registrados");
    expect(table).toContain("json.usos");
  });

  it("#5 el banner de éxito lleva role=\"status\" (accesibilidad)", () => {
    const table = readSource(TABLE_PATH);
    expect(table).toContain('<p role="status"');
  });

  it("#7 la tarjeta de Configuración no promete escritura de familias", () => {
    const page = readSource("src/app/(app)/configuracion/page.tsx");
    expect(page).not.toContain("conceptos y familias");
  });
});

describe("Ruling 15 — el re-seed desde la app deja de existir (siembra única)", () => {
  const TABLE_PATH =
    "src/app/(app)/configuracion/conceptos-maestros/_components/MaestrosConceptosTable.tsx";

  it("la tabla ya no ofrece el botón Re-sembrar ni su handler/confirm", () => {
    const table = readSource(TABLE_PATH);
    expect(table).not.toContain("Re-sembrar del código");
    expect(table).not.toContain("Re-sembrando");
    expect(table).not.toContain("const reseed");
    expect(table).not.toContain("/api/superadmin/conceptos-maestros/seed");
    // El estado de siembra queda obsoleto junto con el botón.
    expect(table).not.toContain("setSeeding");
  });

  it("la tarjeta de Configuración deja de anunciar el re-seed desde el código", () => {
    const page = readSource("src/app/(app)/configuracion/page.tsx");
    expect(page).not.toContain("re-sembrar desde el código");
  });
});

describe("Spec §3.5 — QuickCapture distingue error de maestro vacío", () => {
  const MODAL_PATH = "src/components/QuickCaptureModal.tsx";

  it("las tres ramas existen: carga, fallo de red con reintento, vacío curable", () => {
    const modal = readSource(MODAL_PATH);
    expect(modal).toContain("quickFamilies.length === 0");
    expect(modal).toContain("expenseCatalogLoading");
    expect(modal).toContain("expenseCatalogError");
    expect(modal).toContain("No se pudo cargar el maestro");
    expect(modal).toContain("Reintentar");
    expect(modal).toContain("reloadExpenseCatalog");
    expect(modal).toContain("Sin familias curadas");
  });

  it("el fallo de red no reutiliza la copia de curación pendiente", () => {
    // Fundir los dos estados manda al usuario a Superadmin a sembrar un maestro que
    // ya está sembrado; cada estado tiene exactamente su propia copia.
    const modal = readSource(MODAL_PATH);
    const error = modal.indexOf("No se pudo cargar el maestro");
    const vacio = modal.indexOf("Sin familias curadas");
    expect(error).toBeGreaterThanOrEqual(0);
    expect(vacio).toBeGreaterThan(error);
    expect(modal.split("No se pudo cargar el maestro").length - 1).toBe(1);
    expect(modal.split("Sin familias curadas").length - 1).toBe(1);
  });

  it("la lista de 1 toque no tiene respaldo embebido", () => {
    const modal = readSource(MODAL_PATH);
    expect(modal).not.toContain("QUICK_CAPTURE_STANDARD_FAMILY_NAMES");
    expect(modal).not.toContain("DEFAULT_EXPENSE_CATEGORIES");
    expect(modal).not.toContain("16 Administración y TIC");
  });
});
