// tests/apply-reference-to-farms.test.ts
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { controlDb } from "@/db/control";
import { DEFAULT_FARM_ID } from "@/db/tenant-context";
import { applyReferenceToFarms, resolvePropagation } from "../scripts/apply-reference-to-farms";

const REFS = [
  { key: "payroll.smlmv_cop", value: "1826000", previousValue: "1750905" },
  { key: "external.tax_uvt_cop", value: "54000", previousValue: "52374" },
  { key: "tax.ica_default_pct", value: "0.4", previousValue: "0.4" },
];

describe("resolvePropagation", () => {
  it("mueve la granja que sigue la referencia", () => {
    const farm = new Map([["payroll.smlmv_cop", "1750905"]]);
    expect(resolvePropagation(REFS, farm).updates).toEqual([
      { key: "payroll.smlmv_cop", from: "1750905", to: "1826000" },
    ]);
  });

  it("respeta la granja que se desvió a mano y no propone nada sobre ella", () => {
    const farm = new Map([["external.tax_uvt_cop", "40000"]]);
    const result = resolvePropagation(REFS, farm);
    expect(result.updates).toEqual([]);
    expect(result.deviations).toEqual([
      { key: "external.tax_uvt_cop", current: "40000", expected: "52374" },
    ]);
  });

  it("crea la fila que falta y deja en paz lo ya aplicado o sin historia", () => {
    const farm = new Map([["external.tax_uvt_cop", "54000"], ["tax.ica_default_pct", "0.4"]]);
    const result = resolvePropagation(REFS, farm);
    // external ya está en el valor nuevo y tax.ica no tiene historia: intocables.
    // A payroll la granja nunca lo tuvo: es exactamente la fila que la propagación crea.
    expect(result).toEqual({
      updates: [],
      inserts: [{ key: "payroll.smlmv_cop", to: "1826000" }],
      deviations: [],
    });
    expect(resolvePropagation(REFS, new Map()).inserts).toEqual([
      { key: "payroll.smlmv_cop", to: "1826000" },
      { key: "external.tax_uvt_cop", to: "54000" },
    ]);
  });
});

describe("applyReferenceToFarms", () => {
  const KEY = "payroll.__test_propagate__";
  const OLD = "1750905";
  const NEW = "1826000";

  async function seedFixture(): Promise<void> {
    // value = OLD, luego UPDATE a NEW: el trigger deja previous_value = OLD, que es
    // exactamente el estado "la referencia cambió y las granjas siguen el valor viejo".
    await controlDb.execute(sql.raw(
      `INSERT INTO reference_settings ("key","value") VALUES ('${KEY}','${OLD}')
       ON CONFLICT ("key") DO UPDATE SET "value" = '${OLD}', "previous_value" = NULL`,
    ));
    await controlDb.execute(sql.raw(
      `UPDATE reference_settings SET "value" = '${NEW}' WHERE "key" = '${KEY}'`,
    ));
    await controlDb.execute(sql.raw(
      `INSERT INTO app_settings ("farm_id","key","value","confirmed_at")
       VALUES ('${DEFAULT_FARM_ID}','${KEY}','${OLD}', now())
       ON CONFLICT ("farm_id","key") DO UPDATE SET "value" = '${OLD}', "confirmed_at" = now()`,
    ));
  }

  async function readFarm(): Promise<{ value: string; confirmed_at: Date | null } | undefined> {
    const { rows } = await controlDb.execute(sql.raw(
      `SELECT value, confirmed_at FROM app_settings
       WHERE "farm_id" = '${DEFAULT_FARM_ID}' AND "key" = '${KEY}'`,
    ));
    return (rows as Array<{ value: string; confirmed_at: Date | null }>)[0];
  }

  beforeAll(seedFixture);
  afterAll(async () => {
    await controlDb.execute(sql.raw(`DELETE FROM reference_settings WHERE "key" = '${KEY}'`));
    await controlDb.execute(sql.raw(`DELETE FROM app_settings WHERE "key" = '${KEY}'`));
  });

  it("dry-run no escribe y apply propaga, es idempotente y conserva confirmed_at", async () => {
    await seedFixture();
    const preview = await applyReferenceToFarms({ farmId: DEFAULT_FARM_ID, keys: [KEY] });
    expect(preview).toMatchObject({ dryRun: true, farmsScanned: 1, updates: 1, inserts: 0, deviations: 0 });
    expect((await readFarm())?.value).toBe(OLD);

    const applied = await applyReferenceToFarms({ farmId: DEFAULT_FARM_ID, apply: true, keys: [KEY] });
    expect(applied).toMatchObject({ dryRun: false, updates: 1 });
    expect((await readFarm())?.value).toBe(NEW);
    expect((await readFarm())?.confirmed_at).not.toBeNull();

    const again = await applyReferenceToFarms({ farmId: DEFAULT_FARM_ID, apply: true, keys: [KEY] });
    expect(again.updates).toBe(0);
  });

  it("no toca una granja que desvió el valor a mano", async () => {
    await seedFixture();
    await controlDb.execute(sql.raw(
      `UPDATE app_settings SET "value" = '999' WHERE "key" = '${KEY}'`,
    ));
    const result = await applyReferenceToFarms({ farmId: DEFAULT_FARM_ID, apply: true, keys: [KEY] });
    expect(result.updates).toBe(0);
    expect(result.deviations).toBe(1);
    expect((await readFarm())?.value).toBe("999");
  });

  it("crea la fila que la granja nunca tuvo", async () => {
    await seedFixture();
    await controlDb.execute(sql.raw(
      `DELETE FROM app_settings WHERE "key" = '${KEY}'`,
    ));
    const result = await applyReferenceToFarms({ farmId: DEFAULT_FARM_ID, apply: true, keys: [KEY] });
    expect(result.inserts).toBe(1);
    expect((await readFarm())?.value).toBe(NEW);
  });
});
