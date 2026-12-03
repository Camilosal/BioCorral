import assert from "node:assert/strict";
import { test } from "vitest";
import {
  FEED_ECONOMIC_CONSUMPTION_TYPES,
  feedEconomicConsumptionQuery,
} from "../src/lib/analytics/feed-consumption";

test("the economic feed source selects only recorded consumption movements", () => {
  const query = feedEconomicConsumptionQuery("2026-01-01", "2026-01-31").toSQL();
  const excluded = ["venta", "uso_interno", "merma", "traslado", "ajuste", "otro", "compra"];
  const suppliedTypes = query.params.filter(
    (value): value is string => typeof value === "string" && value.startsWith("consumo_"),
  );

  assert.deepEqual([...FEED_ECONOMIC_CONSUMPTION_TYPES].sort(), [
    "consumo_manual",
    "consumo_programa",
  ]);
  assert.match(query.sql, /"movement_type" in \(\$\d+, \$\d+\)/i);
  assert.deepEqual(suppliedTypes.sort(), [
    "consumo_manual",
    "consumo_programa",
  ]);
  assert.deepEqual(excluded.filter((value) => query.params.includes(value)), []);
});
