import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { FINANCE_MASTER_DUMP_FILE } from "../scripts/seed-finance-masters";

/**
 * Guard de los identificadores del maestro que quedan escritos en las hojas de datos.
 *
 * El bloque 1 del Plan D sacó el maestro del bundle, pero tres módulos siguen citando
 * códigos concretos: `standard-expense-catalog.ts` y `finance-conventions.ts` los usan como
 * default de una categoría legada, `standard-capex-catalog.ts` los nombra como sugerencia.
 * Cada uno de esos códigos es una promesa sobre la curaduría de BD: si el concepto deja de
 * existir, la heurística escribe en la historia un id que ninguna granja puede resolver.
 *
 * Este test no abre conexión ni importa los módulos: lee el dump canónico (la fuente única
 * del seed, Rulings 15-17) y el texto de las hojas, así que corre en milisegundos y vale
 * igual en una BD recién creada.
 */

const HOJAS = [
  "src/lib/finance/standard-expense-catalog.ts",
  "src/lib/finance/standard-capex-catalog.ts",
  "src/lib/finance/finance-conventions.ts",
] as const;

const ID_RE = /\b(?:CST|CAP)-\d{3}\b/g;

/**
 * Códigos que emite `inferSuggestedExpenseCatalogId` (y su fallback en
 * `resolveCapexClassificationFrom`) y que NO son conceptos del maestro: la heurística CAPEX→OPEX
 * nombra la categoría de gasto que acompañaría al activo, pero el maestro curado no tiene
 * esos conceptos (venían del maestro embebido que el CSV nunca trayó). Disposición:
 * diferidos a curaduría — el campo solo viaja como sugerencia en la respuesta de
 * `POST /api/operaciones/activos` y la columna del egreso espejado se resuelve por código
 * validado, nunca persiste este id. Está congelado en el fixture golden como
 * `suggestedExpenseCatalogId`, por lo que cambiarlo ahora exigiría regenerar el oracle.
 */
const SUGERIDOS_DIFERIDOS = [
  "CST-255",
  "CST-256",
  "CST-257",
  "CST-258",
  "CST-259",
  "CST-260",
  "CST-261",
  "CST-262",
  "CST-263",
  "CST-264",
  "CST-265",
  "CST-266",
  "CST-267",
  "CST-268",
] as const;

/** Tuplas de `finance_concepts` / `finance_capex_items`: `(NULL, 'CST-###', …)`. */
function codigosDelDump(): Set<string> {
  const texto = readFileSync(path.resolve(process.cwd(), FINANCE_MASTER_DUMP_FILE), "utf8");
  const codigos = new Set<string>();
  for (const linea of texto.split("\n")) {
    const m = /^\s*\(NULL,\s*'((?:CST|CAP)-\d{3})',/.exec(linea);
    if (m) codigos.add(m[1]);
  }
  return codigos;
}

function literalesPorHoja(): Map<string, string[]> {
  const porHoja = new Map<string, string[]>();
  for (const hoja of HOJAS) {
    const encontrada = readFileSync(path.resolve(process.cwd(), hoja), "utf8").match(ID_RE) ?? [];
    porHoja.set(hoja, [...new Set(encontrada)].sort());
  }
  return porHoja;
}

describe("literales de ids del maestro en las hojas de datos", () => {
  const dump = codigosDelDump();
  const porHoja = literalesPorHoja();
  const todos = [...new Set([...porHoja.values()].flat())].sort();

  it("el dump canónico trae los 531 conceptos (289 egresos + 242 CAPEX)", () => {
    // Fija el universo contra el que se coteja todo lo demás: si el dump se trunca,
    // las aserciones de abajo pasarían por vacío.
    expect(dump.size).toBe(531);
  });

  it("cada id literal de las hojas existe en el dump o está en la lista diferida", () => {
    const diferidos = new Set<string>(SUGERIDOS_DIFERIDOS);
    expect(todos.filter((id) => !dump.has(id) && !diferidos.has(id))).toEqual([]);
  });

  it("los ids verificados en el maestro son exactamente los que no están diferidos", () => {
    const verificados = todos.filter((id) => dump.has(id));
    expect(verificados).toHaveLength(todos.length - SUGERIDOS_DIFERIDOS.length);
    expect(verificados.every((id) => /^(?:CST|CAP)-\d{3}$/.test(id))).toBe(true);
  });

  it("la lista diferida no se oxide: sigue siendo ausencia del maestro, no olvido", () => {
    // Si Superadmin siembra CST-255…CST-268, esta aserción falla y obliga a retirar el id de
    // la lista (y, en su caso, del fixture golden). Sin ella, el allowlist perdonaría para
    // siempre códigos que ya podrían validarse.
    expect(SUGERIDOS_DIFERIDOS.filter((id) => dump.has(id))).toEqual([]);
  });

  it("los diferidos solo viven en la hoja CAPEX (son sugerencia, no concepto)", () => {
    const origen = new Map(HOJAS.map((h) => [path.basename(h), h]));
    for (const id of SUGERIDOS_DIFERIDOS) {
      const hojas = HOJAS.filter((h) => (porHoja.get(h) ?? []).includes(id));
      expect(hojas, `${id} citado en ${hojas.map((x) => path.basename(x)).join(", ")}`).toEqual(
        [origen.get("standard-capex-catalog.ts")!],
      );
    }
  });

  it("el inventario de literales no crece en silencio", () => {
    // Umbral explícito: 41 códigos (27 verificables + 14 diferidos). Cualquier id nuevo es una
    // decisión de curaduría y debe actualizarse aquí, con su verificación contra el dump.
    expect(todos).toHaveLength(41);
    expect(porHoja.get("src/lib/finance/finance-conventions.ts")).toEqual([
      "CST-001",
      "CST-269",
      "CST-270",
      "CST-278",
    ]);
    expect(porHoja.get("src/lib/finance/standard-capex-catalog.ts")).toEqual([
      "CAP-001",
      "CAP-049",
      "CAP-228",
      ...SUGERIDOS_DIFERIDOS,
    ]);
  });
});
