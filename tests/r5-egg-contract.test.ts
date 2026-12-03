import assert from "node:assert/strict";
import { test } from "vitest";
import { buildEggMicroInsight, buildSaleMicroInsight } from "../src/lib/micro-insights";
import { buildEggPeriodContract, buildFeedCostContract } from "../src/lib/economic-contract";

test("R5 egg and sale contracts preserve destinations and partial margins", () => {
const base = { date: "2026-11-26", species: "gallina", totalCollected: 30, broken: 0,
  unitPrice: 600, quantityAutoconsumo: 12, quantityExcedente: 18, todayFeedCostCOP: 8000 };
const result = buildEggMicroInsight(base);
assert.equal(result.economicContract?.saleableValueCOP, 10800);
assert.equal(result.economicContract?.householdSubstitutionCOP, 7200);
assert.equal(result.economicContract?.partialFeedMarginCOP, 2800);
assert.ok(result.metrics.some(m => m.value.includes("10.800")));
assert.ok(result.metrics.some(m => m.value.includes("2.800")));
assert.match(result.whatsappText, /10\.800/);
assert.match(result.whatsappText, /7\.200/);
assert.match(result.whatsappText, /2\.800/);
assert.doesNotMatch(result.whatsappText, /Utilidad Neta/);
const pending = buildEggMicroInsight({ ...base, quantityExcedente: 10 });
assert.equal(pending.economicContract?.eggDetails?.destinations.pending, 8);
assert.equal(pending.economicContract?.saleableValueCOP, 6000);
assert.match(pending.whatsappText, /pendientes: 8/);
const missingPrice = buildEggMicroInsight({ ...base, unitPrice: 0 });
assert.equal(missingPrice.economicContract?.saleableValueCOP, undefined);
assert.equal(missingPrice.economicContract?.partialFeedMarginCOP, undefined);
const sale = buildSaleMicroInsight({ date: "2026-11-26", itemSummary: "Huevos", totalUnits: 3,
  unitLabel: "huevos", unitPrice: 1000 / 3, totalAmount: 1000 });
assert.equal(sale.economicContract?.saleDetails?.costSource, "parametrico");
assert.equal(sale.economicContract?.saleDetails?.unitCostUnit, "COP/huevos");
assert.equal(sale.economicContract?.saleDetails?.totalMargin, -260);
assert.match(sale.whatsappText, /\$-260/);
assert.ok(sale.metrics.some(m => m.value.includes("$-260")));
assert.match(sale.whatsappText, /estimado de referencia/);
assert.doesNotMatch(sale.nudgeTitle, /equilibrio confirmado/i);
const provided = buildSaleMicroInsight({ date: "2026-11-26", itemSummary: "Huevos", totalUnits: 3,
  unitLabel: "huevos", unitPrice: 1000 / 3, totalAmount: 1000, referenceUnitCost: 200 });
assert.equal(provided.economicContract?.saleDetails?.costSource, "informado");
assert.equal(provided.economicContract?.saleDetails?.totalMargin, 400);
assert.match(provided.whatsappText, /parcial con costo informado/);
const from = "2026-11-26";
const cost = buildFeedCostContract({ from, through: from, usefulEggs: 30,
  movements: [{ quantity: 8, unitCost: 1000, fallbackCost: null }], modelCost: null });
const row = { date: from, totalCollected: 30, broken: 0, discarded: 0, forIncubation: 0,
  quantityAutoconsumo: 12, quantityExcedente: 18, referenceUnitPrice: "600" };
const period = buildEggPeriodContract({ from, through: from, records: [row], feedCost: cost });
assert.equal(period.values.saleable, result.economicContract?.saleableValueCOP);
assert.equal(period.values.householdSubstitution, result.economicContract?.householdSubstitutionCOP);
assert.equal(period.partialFeedMargin, result.economicContract?.partialFeedMarginCOP);
assert.equal(period.feedCost.perEgg, 266.67);
assert.equal(period.feedCost.perEggUnit, "COP/huevo");
assert.equal(period.feedCost.perEggBasis, "huevos_utiles");
const noPrice = buildEggPeriodContract({ from, through: from,
  records: [{ ...row, referenceUnitPrice: null }], feedCost: cost });
assert.equal(noPrice.values.saleable, null);
assert.equal(noPrice.values.unpricedSaleable, 18);
assert.equal(noPrice.partialFeedMargin, null);
});
