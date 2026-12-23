// tests/finance-no-embedded-master.test.ts
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildExpenseCategoryNames,
  resolveExpenseClassificationFrom,
  searchStandardExpenseCatalog,
} from "@/lib/finance/standard-expense-catalog";
import {
  resolveCapexClassificationFrom,
  searchStandardCapexCatalog,
} from "@/lib/finance/standard-capex-catalog";

// Los scripts de CLI también cargan el maestro: si algún día un `scripts/*.ts` vuelve a
// traer una hoja embebida, el bundle del servidor no la ve pero el seed sí, y la divergencia
// aparece como datos huérfanos en vez de como error.
const RAICES = [path.join(process.cwd(), "src"), path.join(process.cwd(), "scripts")];

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(path.join(dir, e.name)) : path.join(dir, e.name),
  );
}

const files = () => RAICES.flatMap(walk).filter((f) => /\.(ts|tsx)$/.test(f));

// Símbolos y literales que el bloque 1 saca del código. `resolveExpenseClassification(`
// no coincide con `resolveExpenseClassificationFrom(` porque exige el paréntesis.
const PROHIBIDO =
  /finance-master-map|standard-(expense|capex)-catalog-data|STANDARD_(EXPENSE|CAPEX)_(CATALOG|FAMILIES)|NON_FEED_STANDARD_EXPENSE|PRODUCTIVE_CAPEX_FAMILIES|STATIC_EXPENSE_INDEX|QUICK_CAPTURE_STANDARD_FAMILY_NAMES|resolveExpenseClassification\(/;

describe("el maestro financiero no vive en el código", () => {
  it.each([
    "src/lib/finance/finance-master-map.ts",
    "src/lib/finance/standard-expense-catalog-data.ts",
    "src/lib/finance/standard-capex-catalog-data.ts",
    "scripts/generate-finance-master-map.ts",
  ])("%s está borrado (decisión D2 del Plan D)", (rel) => {
    expect(existsSync(path.join(process.cwd(), rel)), rel).toBe(false);
  });

  it("nadie importa los módulos de datos ni nombra los símbolos quemados", () => {
    const ofensores = files()
      .map((f) => {
        const hits = readFileSync(f, "utf8").split("\n").filter((line) => PROHIBIDO.test(line)).length;
        return [path.relative(process.cwd(), f), hits] as const;
      })
      .filter(([, hits]) => hits > 0);
    expect(ofensores, ofensores.map(([f, n]) => `${f}:${n}`).join("\n")).toEqual([]);
  });

  it("ningún cliente importa datos del maestro", () => {
    // Un "use client" puede importar tipos y builders puros, nunca una hoja de datos.
    const ofensores = files()
      .filter((f) => {
        const src = readFileSync(f, "utf8");
        return src.includes('"use client"') && /@\/lib\/finance\/standard-(expense|capex)-catalog-data|finance-master-map/.test(src);
      })
      .map((f) => path.relative(process.cwd(), f));
    expect(ofensores).toEqual([]);
  });

  it("los wrappers exigen el catálogo inyectado", () => {
    // Aritidad exacta en vez de adivinar la forma del código: un parámetro con valor por
    // defecto no cuenta en `Function.length`, así que estos números prueban que la fuente es
    // obligatoria. Un default re-empaquetaría una hoja de datos con cada import.
    expect(resolveExpenseClassificationFrom.length).toBe(2);
    expect(searchStandardExpenseCatalog.length).toBe(3);
    expect(buildExpenseCategoryNames.length).toBe(1);
    expect(resolveCapexClassificationFrom.length).toBe(2);
    expect(searchStandardCapexCatalog.length).toBe(3);
  });

  it("la fuente canónica del maestro sigue siendo el dump", () => {
    const dump = readFileSync(path.join(process.cwd(), "db/seed/finance-master-canonical.sql"), "utf8");
    expect(dump).toContain("INSERT INTO finance_concept_families (");
    expect(dump).toContain("is_quick_capture");
  });
});
