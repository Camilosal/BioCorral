import assert from "node:assert/strict";
import { test } from "vitest";
import { normalizeFeedQuantityToKg as kg } from "../src/lib/feeding/units";
import { buildFeedMicroInsight } from "../src/lib/micro-insights";

test("R5 feed units normalize quantities and report non-convertible units", () => {
assert.equal(kg(1, "kg").quantityKg, 1);
assert.equal(kg(4, "g").quantityKg, 0.004);
assert.equal(kg(2, "lb").quantityKg, 1);
assert.equal(kg(2, "bulto_50kg").quantityKg, 100);
assert.equal(kg(2, "Bulto 50 kg").quantityKg, 100);
assert.equal(kg(2, "saco", 25).quantityKg, 50);
assert.equal(kg(2, "bulto").quantityKg, 80);
assert.equal(kg(2, "bulto").source, "legacy_presentation");
assert.equal(kg(1, "litros").quantityKg, null);
assert.equal(kg(1, "litros").isConvertible, false);
const liquid = buildFeedMicroInsight({ date: "2026-11-26", feedName: "Líquido",
  unit: "litros", quantity: 2, isEntry: false, remainingStockAfter: 8, activeAnimalsCount: 10 });
assert.ok(liquid.metrics.some(m => m.value === "No convertible"));
assert.match(liquid.whatsappText, /sin equivalencia a kg/);
assert.doesNotMatch(liquid.whatsappText, /g\/animal/);
const grams = buildFeedMicroInsight({ date: "2026-11-26", feedName: "Ración",
  unit: "g", quantity: 1000, isEntry: false, remainingStockAfter: 3000, activeAnimalsCount: 10 });
assert.ok(grams.metrics.some(m => m.value === "3 días"));
assert.ok(grams.metrics.some(m => m.value === "100 g/día"));
});
