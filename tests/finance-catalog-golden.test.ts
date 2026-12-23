import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { pool } from "@/db";
import { controlDb } from "@/db/control";
import { runPendingMigrations } from "@/db/migrate-prod";
import { seedFinanceMasters } from "../scripts/seed-finance-masters";
import { getFinanceCapexSnapshot, getFinanceExpenseSnapshot } from "@/lib/finance/finance-catalog-snapshot";
import {
  buildExpenseCategoryNames,
  resolveExpenseClassificationFrom,
  searchStandardExpenseCatalog,
} from "@/lib/finance/standard-expense-catalog";
import {
  computeSuggestedResidualCop,
  resolveCapexClassificationFrom,
  searchStandardCapexCatalog,
} from "@/lib/finance/standard-capex-catalog";

const FIXTURE = path.join(process.cwd(), "tests", "fixtures", "finance-catalog-golden.json");
const GENERATE = process.env.GOLDEN_GENERATE === "1";

// Corpus elegido para tocar todas las ramas de la heurística, no para ser exhaustivo:
// un caso por vía de resolución (id, familia, categoría legada, texto) más entradas
// patológicas (vacío, id inexistente, LOC, tipo ingreso).
const EXPENSE_INPUTS = [
  { label: "catalogId directo", input: { type: "egreso", expenseCatalogId: "CST-001" } },
  { label: "family por nombre", input: { type: "egreso", expenseFamily: "01 Sanidad preventiva" } },
  { label: "family por código", input: { type: "egreso", expenseFamily: "03" } },
  { label: "categoría legada", input: { type: "egreso", category: "mantenimiento" } },
  { label: "descripción sanitaria", input: { type: "egreso", description: "Vacuna Newcastle 1000 dosis" } },
  { label: "descripción alimento", input: { type: "egreso", description: "Bulto alimento postura 40 kg" } },
  { label: "descripción servicios", input: { type: "egreso", description: "Factura de energía servicio mensual" } },
  { label: "ingreso (fuera del maestro)", input: { type: "ingreso", category: "Venta de huevos" } },
  { label: "id inexistente", input: { type: "egreso", expenseCatalogId: "CST-9999" } },
  { label: "LOC propio", input: { type: "egreso", expenseCatalogId: "LOC-001", expenseFamily: "Otros" } },
  { label: "vacío", input: {} },
];

const CAPEX_INPUTS = [
  { label: "capexId directo", input: { capexCatalogId: "CAP-001", name: "Galpón 60 m" } },
  { label: "family por código", input: { capexFamily: "01", name: "Construcción bodega" } },
  { label: "categoría legada estructura", input: { category: "estructura", name: "Remodelación" } },
  { label: "categoría legada herramienta", input: { category: "herramienta", name: "Set de llaves" } },
  { label: "categoría legada vehiculo", input: { category: "vehiculo", name: "Camioneta" } },
  { label: "categoría legada equipo", input: { category: "equipo", name: "Comedor automático" } },
  { label: "texto de concepto", input: { name: "Malla ciclonica perimetral", description: "cierre de predio" } },
  { label: "vida útil en meses", input: { name: "Placa solar", suggestedLifeMonths: 120 } },
  { label: "sin coincidencia", input: { name: "ZZZ inexistente" } },
];

// Los filtros de egreso y de CAPEX no comparten claves (treatment/priority/opexOnly/
// excludeFood vs subfamily/classification/destination/excludeFrontier): dos corpus.
const EXPENSE_SEARCH_CASES = [
  { label: "vacío", q: "", filters: {} },
  { label: "alimento", q: "alimento", filters: { excludeFood: false } },
  { label: "alimento excluyendo comida", q: "alimento", filters: { excludeFood: true } },
  { label: "tratamiento VARIABLE", q: "", filters: { treatment: "VARIABLE" } },
  { label: "opex only", q: "", filters: { opexOnly: true } },
  { label: "P1", q: "", filters: { priority: "P1" } },
  { label: "family 03", q: "", filters: { family: "03 Bioseguridad" } },
];

const CAPEX_SEARCH_CASES = [
  { label: "vacío", q: "", filters: {} },
  { label: "gallon", q: "galpon", filters: {} },
  { label: "sin frontera", q: "", filters: { excludeFrontier: true } },
  { label: "no depreciables", q: "", filters: { classification: "CAPEX_NO_DEPRECIABLE" } },
  { label: "destino huevos", q: "huevo", filters: { destination: "Huevos" } },
  { label: "P1", q: "", filters: { priority: "P1" } },
];

beforeAll(async () => {
  await runPendingMigrations(pool);
  await seedFinanceMasters(controlDb);
});

afterAll(async () => {
  await pool.end();
});

async function buildGolden() {
  const expense = await getFinanceExpenseSnapshot({ includeInactive: true });
  const capex = await getFinanceCapexSnapshot({ includeInactive: true });
  return {
    meta: { expenses: expense.items.length, capex: capex.items.length },
    expenses: EXPENSE_INPUTS.map(({ label, input }) => ({
      label,
      out: resolveExpenseClassificationFrom(input, expense),
    })),
    capex: CAPEX_INPUTS.map(({ label, input }) => ({ label, out: resolveCapexClassificationFrom(input, capex) })),
    families: {
      expenseNames: expense.families.map((f) => f.name),
      expenseCategoryNames: buildExpenseCategoryNames(expense.families),
      nonFeedNames: expense.families.filter((f) => f.isNonFeedExpense).map((f) => f.name),
      capexNames: capex.families.map((f) => f.name),
      productiveCapexNames: capex.families.filter((f) => !f.isFrontierFamily).map((f) => f.name),
    },
    search: [
      ...EXPENSE_SEARCH_CASES.map(({ label, q, filters }) => ({
        label: `egreso · ${label}`,
        ids: searchStandardExpenseCatalog(q, filters, expense.items).map((i) => i.id),
      })),
      ...CAPEX_SEARCH_CASES.map(({ label, q, filters }) => ({
        label: `capex · ${label}`,
        ids: searchStandardCapexCatalog(q, filters, capex.items).map((i) => i.id),
      })),
    ],
    residual: [0, 100000, 850000].map((cost) => computeSuggestedResidualCop(cost, 0.1)),
  };
}

describe("golden del maestro financiero", () => {
  it("congela conteos, clasificaciones, familias y búsquedas", async () => {
    if (!existsSync(FIXTURE) && !GENERATE) {
      // El fixture es el oracle anterior a la migración: escribirlo al vuelo convertiría un
      // maestro roto en "esperado" y la regresión dejaría de verse. Fallo explícito.
      throw new Error(
        `Falta el oracle golden en ${FIXTURE}. Si es intencional, regenerarlo de forma ` +
          "explícita con GOLDEN_GENERATE=1 npx vitest run tests/finance-catalog-golden.test.ts " +
          "y revisar el diff antes de commitear.",
      );
    }
    const actual = await buildGolden();
    if (GENERATE) {
      mkdirSync(path.dirname(FIXTURE), { recursive: true });
      writeFileSync(FIXTURE, `${JSON.stringify(actual, null, 2)}\n`);
      console.warn(`[golden] fixture (re)generado en ${FIXTURE}`);
      return;
    }
    const expected = JSON.parse(readFileSync(FIXTURE, "utf8"));
    // Comparamos el objeto completo: cualquier cambio de heurística, de orden o de id
    // aparece como diff legible en la salida de vitest.
    expect(actual).toEqual(expected);
  });
});
