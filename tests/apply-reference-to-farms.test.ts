// tests/apply-reference-to-farms.test.ts
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { sql } from "drizzle-orm";
import { controlDb } from "@/db/control";
import { DEFAULT_FARM_ID } from "@/db/tenant-context";
import { applyReferenceToFarms, parseArgs, resolvePropagation } from "../scripts/apply-reference-to-farms";

// Observa desde qué contexto de granja se invalida la caché, sin cambiar el comportamiento: la
// función real se sigue llamando. `vi.mock` se eleva por encima de los imports al transformar.
const invalidateCalls = vi.hoisted(() => [] as Array<string | null>);
vi.mock("@/lib/settings", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/settings")>();
  const { getCurrentFarmId } = await import("@/db/tenant-context");
  return {
    ...actual,
    invalidateSettingsCache: () => {
      invalidateCalls.push(getCurrentFarmId());
      actual.invalidateSettingsCache();
    },
  };
});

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

describe("parseArgs", () => {
  it("--apply --farm sin valor falla en vez de barrer todas las granjas", () => {
    expect(() => parseArgs(["--apply", "--farm"])).toThrow(/necesita un valor/);
  });

  it("un flag mal escrito no se ignora en silencio", () => {
    expect(() => parseArgs(["--familiy", "tax"])).toThrow(/Flag no reconocido/);
  });

  it("conserva todos los --key repetidos", () => {
    expect(parseArgs(["--key", "a", "--key", "b"])).toMatchObject({ keys: ["a", "b"] });
  });

  it("--farm repetido es un error, no un último-gana", () => {
    expect(() => parseArgs(["--farm", "x", "--farm", "y"])).toThrow(/se repite/);
  });

  it("un valor no se confunde con un flag", () => {
    expect(parseArgs(["--farm", "x", "--apply"])).toEqual({ apply: true, farmId: "x", keys: [] });
  });

  it("un argumento suelto no reconocido corta antes de tocar la BD", () => {
    expect(() => parseArgs(["todas"])).toThrow(/Argumento suelto/);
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

  async function readFarmValue(farmId: string): Promise<string | undefined> {
    const { rows } = await controlDb.execute(sql.raw(
      `SELECT value FROM app_settings WHERE "farm_id" = '${farmId}' AND "key" = '${KEY}'`,
    ));
    return (rows as Array<{ value: string }>)[0]?.value;
  }

  async function countFixtureRows(): Promise<number> {
    const { rows } = await controlDb.execute(sql.raw(
      `SELECT count(*)::int AS n FROM app_settings WHERE "key" = '${KEY}'`,
    ));
    return (rows as Array<{ n: number }>)[0]?.n ?? 0;
  }

  beforeAll(seedFixture);
  afterAll(async () => {
    const antes = await countFixtureRows();
    await controlDb.execute(sql.raw(`DELETE FROM reference_settings WHERE "key" = '${KEY}'`));
    await controlDb.execute(sql.raw(`DELETE FROM app_settings WHERE "key" = '${KEY}'`));
    const despues = await countFixtureRows();
    // El scan completo crea filas de esta clave en las otras granjas activas. El limpiado se hace
    // por `key` sin contexto de granja, así que solo funciona porque el rol de sesión del pool de
    // control no pasa por la política de tenant en esta BD de prueba. Se comprueba, no se asume.
    console.log(`[fixture] app_settings para ${KEY}: ${antes} filas antes del limpiado, ${despues} despues`);
    expect(despues).toBe(0);
  });

  it("dry-run no escribe y apply propaga, es idempotente y conserva confirmed_at", async () => {
    await seedFixture();
    const preview = await applyReferenceToFarms({ farmId: DEFAULT_FARM_ID, keys: [KEY] });
    expect(preview).toMatchObject({ dryRun: true, farmsScanned: 1, updates: 1, inserts: 0, deviations: 0 });
    expect((await readFarm())?.value).toBe(OLD);
    const confirmedAntes = (await readFarm())?.confirmed_at ?? null;
    expect(confirmedAntes).not.toBeNull();

    const applied = await applyReferenceToFarms({ farmId: DEFAULT_FARM_ID, apply: true, keys: [KEY] });
    expect(applied).toMatchObject({ dryRun: false, updates: 1 });
    expect((await readFarm())?.value).toBe(NEW);
    const confirmedDespues = (await readFarm())?.confirmed_at ?? null;
    expect(confirmedDespues).not.toBeNull();
    // not.toBeNull() no distinguía "conservado" de "recalculado": el apply tiene que dejar el
    // mismo instante, porque recrear confirmed_at re-confirmaría parámetros que nadie revisó.
    expect(confirmedDespues).toEqual(confirmedAntes);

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

  it("rechaza un --farm inexistente con un mensaje claro antes de escribir", async () => {
    await seedFixture();
    // UUID bien formado que no está en `farms`: runWithFarmContext solo valida el formato
    // (src/db/tenant-context.ts:37) y app_settings no tiene FK a farms. Lo que protege hoy es el
    // trigger farm_lifecycle_write_guard (drizzle/0036_farm_lifecycle.sql:179 +
    // drizzle/0044_lifecycle_guard_security_definer.sql:45), que lanza FARM_LIFECYCLE_FARM_MISSING
    // a mitad del bucle: el operador recibe un "Failed query: insert into app_settings ..." del
    // driver en vez de un mensaje que nombre la granja pedida.
    const fantasma = "00000000-0000-0000-0000-00000000e9ff";
    await expect(
      applyReferenceToFarms({ apply: true, farmId: fantasma, keys: [KEY] }),
    ).rejects.toThrow(/no existe/);
    expect(await readFarmValue(fantasma)).toBeUndefined();
    expect((await readFarm())?.value).toBe(OLD);
  });

  it("el scan completo propaga granja por granja sin que unas afecten a otras", async () => {
    await seedFixture();
    const { rows } = await controlDb.execute(sql.raw(
      `SELECT id FROM farms WHERE lifecycle_state = 'active' AND id <> '${DEFAULT_FARM_ID}' ORDER BY id LIMIT 2`,
    ));
    const [seguidora, desviada] = (rows as Array<{ id: string }>).map((r) => r.id);
    expect([seguidora, desviada]).toHaveLength(2);

    await controlDb.execute(sql.raw(
      `INSERT INTO app_settings ("farm_id","key","value","confirmed_at")
       VALUES ('${seguidora}','${KEY}','${OLD}', now())
       ON CONFLICT ("farm_id","key") DO UPDATE SET "value" = '${OLD}', "confirmed_at" = now()`,
    ));
    await controlDb.execute(sql.raw(
      `INSERT INTO app_settings ("farm_id","key","value","confirmed_at")
       VALUES ('${desviada}','${KEY}','999', now())
       ON CONFLICT ("farm_id","key") DO UPDATE SET "value" = '999', "confirmed_at" = now()`,
    ));

    // Sin `--farm`: recorre todas las activas. Cada granja se resuelve dentro de su propio
    // contexto y transacción, así que un fallo en una no puede abortar ni mezclar el resto.
    const result = await applyReferenceToFarms({ apply: true, keys: [KEY] });
    expect(result.dryRun).toBe(false);
    expect(result.farmsScanned).toBeGreaterThanOrEqual(3);
    expect(result.updates).toBeGreaterThanOrEqual(2);
    expect(result.deviations).toBeGreaterThanOrEqual(1);
    expect(result.failed).toBe(0);

    expect(await readFarmValue(DEFAULT_FARM_ID)).toBe(NEW);
    expect(await readFarmValue(seguidora)).toBe(NEW);
    expect(await readFarmValue(desviada)).toBe("999");
  });

  it("invalida la caché desde el contexto de la granja que escribió", async () => {
    await seedFixture();
    const { rows } = await controlDb.execute(sql.raw(
      `SELECT id FROM farms WHERE lifecycle_state = 'active' AND id <> '${DEFAULT_FARM_ID}' ORDER BY id LIMIT 1`,
    ));
    const objetivo = (rows as Array<{ id: string }>)[0]?.id;
    expect(objetivo).toBeTruthy();
    await controlDb.execute(sql.raw(
      `INSERT INTO app_settings ("farm_id","key","value","confirmed_at")
       VALUES ('${objetivo}','${KEY}','${OLD}', now())
       ON CONFLICT ("farm_id","key") DO UPDATE SET "value" = '${OLD}', "confirmed_at" = now()`,
    ));
    invalidateCalls.length = 0;

    const result = await applyReferenceToFarms({ apply: true, farmId: objetivo, keys: [KEY] });
    expect(result).toMatchObject({ updates: 1, failed: 0 });
    expect(await readFarmValue(objetivo)).toBe(NEW);
    // Se comprueba el CONTEXTO, no solo que se haya llamado: `invalidateSettingsCache()` borra
    // únicamente la clave de `getCurrentFarmId()` (src/lib/settings.ts:1680-1684). Llamada fuera de
    // `runWithFarmContext` limpiaba `DEFAULT_FARM_ID` y la granja recién escrita —que por definición
    // no es esa, de ahí el `id <> DEFAULT_FARM_ID` de arriba— seguía sirviendo el valor viejo hasta
    // que venciera la TTL de 30 s. Un test sobre DEFAULT_FARM_ID pasaría con el bug.
    expect(invalidateCalls).toEqual([objetivo]);
  });
});
