import assert from "node:assert/strict";
import { test } from "vitest";
import { buildFeedCostContract, summarizeFeedReconciliation } from "../src/lib/economic-contract";

test("R5 feed cost coverage and reconciliation", () => {
const common = { from: "2026-11-01", through: "2026-11-26", usefulEggs: 10, modelCost: 900 };
const partial = buildFeedCostContract({ ...common, movements: [
  { quantity: 2, unitCost: 100, fallbackCost: 200 },
  { quantity: 1, unitCost: null, fallbackCost: null },
] });
assert.equal(partial.amount, 200);
assert.equal(partial.perEgg, 20);
assert.equal(partial.quality, "partial");
assert.equal(partial.unpricedMovements, 1);
assert.equal(partial.source, "kardex");
const cleanReconciliation = { state: "conciliado" as const, periodDays: 26,
  closedDaysWithSnapshot: 26, daysWithDifferences: 0 };
const estimated = buildFeedCostContract({ ...common, reconciliation: cleanReconciliation, movements: [
  { quantity: 2, unitCost: 100, fallbackCost: 200 },
  { quantity: 1, unitCost: null, fallbackCost: 300 },
] });
assert.equal(estimated.amount, 500);
assert.equal(estimated.quality, "estimated");
assert.equal(estimated.currentPricedMovements, 1);
assert.equal(estimated.source, "kardex_y_precio_actual");
const mixedCoverage = buildFeedCostContract({ ...common, movements: [
  { quantity: 1, unitCost: 100, fallbackCost: null },
  { quantity: 1, unitCost: null, fallbackCost: null },
  { quantity: 1, unitCost: null, fallbackCost: 300 },
] });
assert.equal(mixedCoverage.quality, "partial");
assert.equal(mixedCoverage.source, "kardex_y_precio_actual");
const complete = buildFeedCostContract({ ...common, reconciliation: cleanReconciliation, movements: [
  { quantity: 1, unitCost: 100, fallbackCost: null },
] });
assert.equal(complete.quality, "complete");
assert.equal(complete.perEgg, 10);
assert.equal(complete.perEggUnit, "COP/huevo");
assert.equal(complete.perEggBasis, "huevos_utiles");
assert.equal(complete.reconciliation.state, "conciliado");
const noMovements = buildFeedCostContract({ ...common, movements: [] });
assert.equal(noMovements.source, "modelo");
assert.equal(noMovements.quality, "estimated");
assert.equal(noMovements.perEgg, 90);
const unpriced = buildFeedCostContract({ ...common, movements: [{ quantity: 1, unitCost: null, fallbackCost: null }] });
assert.equal(unpriced.amount, null);
assert.equal(unpriced.quality, "unavailable");
assert.equal(unpriced.perEgg, null);
const zeroDefaultIsUnknown = buildFeedCostContract({ ...common, reconciliation: cleanReconciliation,
  movements: [{ quantity: 1, unitCost: 0, fallbackCost: 0 }] });
assert.equal(zeroDefaultIsUnknown.amount, null);
assert.equal(zeroDefaultIsUnknown.quality, "unavailable");
assert.equal(zeroDefaultIsUnknown.unpricedMovements, 1);
const zeroSnapshotFallsBack = buildFeedCostContract({ ...common, reconciliation: cleanReconciliation,
  movements: [{ quantity: 1, unitCost: 0, fallbackCost: 300 }] });
assert.equal(zeroSnapshotFallsBack.amount, 300);
assert.equal(zeroSnapshotFallsBack.historicalPricedMovements, 0);
assert.equal(zeroSnapshotFallsBack.currentPricedMovements, 1);
assert.equal(zeroSnapshotFallsBack.quality, "estimated");
const rec = (date: string, differences: unknown[]) => ({ closureDate: date, status: "cerrado",
  summarySnapshot: { reconciliation: { date, status: differences.length ? "discrepancies" : "clean", differences } } });
const inputs = { from: "2026-11-25", through: "2026-11-26" };
assert.equal(summarizeFeedReconciliation({ ...inputs, closures: [] }).state, "sin_cobertura");
assert.equal(summarizeFeedReconciliation({ ...inputs, closures: [rec("2026-11-25", [])] }).state, "parcial");
assert.equal(summarizeFeedReconciliation({ ...inputs, closures: [rec("2026-11-25", []), rec("2026-11-26", [])] }).state, "conciliado");
assert.equal(summarizeFeedReconciliation({ ...inputs, closures: [rec("2026-11-25", [{ domain: "alimentacion" }])] }).state, "diferencias");
assert.equal(summarizeFeedReconciliation({ ...inputs, closures: [{ ...rec("2026-11-25", []), status: "reabierto" }] }).state, "sin_cobertura");
});
