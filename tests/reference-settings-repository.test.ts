// tests/reference-settings-repository.test.ts
// `controlDb.execute` devuelve el resultado de node-postgres ({ rows, rowCount }), NO un array:
// siempre destructurar `.rows` (patrón de tests/reference-catalog-seed.test.ts).
import { afterEach, describe, expect, it, vi } from "vitest";
import { sql } from "drizzle-orm";
import { controlDb } from "@/db/control";
import {
  getReferenceSettingsSnapshot,
  getReferenceValues,
  invalidateReferenceSettingsCache,
  seedReferenceSettingsIfEmpty,
} from "@/lib/configuration/reference-settings-repository";
import { readDumpStatements, executeDumpStatementsGrouped, REFERENCE_DUMP_FILES } from "@/lib/db/seed-dump";

async function reloadFromDump(): Promise<void> {
  await executeDumpStatementsGrouped(
    readDumpStatements(REFERENCE_DUMP_FILES.referenceSettings),
    controlDb,
  );
  invalidateReferenceSettingsCache();
}

describe("repositorio de referencia de parámetros", () => {
  afterEach(() => invalidateReferenceSettingsCache());

  it("sirve los 216 valores desde BD", async () => {
    const snapshot = await getReferenceSettingsSnapshot({ bypassCache: true });
    expect(snapshot.source).toBe("database");
    expect(Object.keys(snapshot.values)).toHaveLength(216);
    expect(snapshot.values["payroll.smlmv_cop"]).toBe("1750905");
    expect(await getReferenceValues()).toBe(snapshot.values);
  });

  it("cachea dentro de la TTL y relee tras invalidar", async () => {
    await getReferenceSettingsSnapshot();
    await controlDb.execute(sql.raw(
      `INSERT INTO reference_settings ("key","value") VALUES ('__test.cache__','x') ON CONFLICT ("key") DO NOTHING`,
    ));
    try {
      // La TTL no vence: sin lectura nueva a BD.
      expect((await getReferenceSettingsSnapshot()).values["__test.cache__"]).toBeUndefined();
      invalidateReferenceSettingsCache();
      expect((await getReferenceSettingsSnapshot()).values["__test.cache__"]).toBe("x");
    } finally {
      await controlDb.execute(sql.raw(`DELETE FROM reference_settings WHERE "key" = '__test.cache__'`));
      invalidateReferenceSettingsCache();
    }
  });

  it("fuera de datos devuelve database_empty con mapa vacío, sin inventar valores", async () => {
    await controlDb.execute(sql.raw("DELETE FROM reference_settings"));
    try {
      invalidateReferenceSettingsCache();
      const snapshot = await getReferenceSettingsSnapshot();
      expect(snapshot).toEqual({ source: "database_empty", values: {} });
    } finally {
      await reloadFromDump();
    }
    expect(Object.keys((await getReferenceSettingsSnapshot()).values)).toHaveLength(216);
  });

  it("un fallo de BD propaga y no deja snapshot en cache", async () => {
    invalidateReferenceSettingsCache();
    const spy = vi.spyOn(controlDb, "select").mockImplementationOnce(() => {
      throw new Error("caida transitoria");
    });
    await expect(getReferenceSettingsSnapshot()).rejects.toThrow("caida transitoria");
    spy.mockRestore();
    expect(Object.keys((await getReferenceSettingsSnapshot()).values)).toHaveLength(216);
  });

  it("seedReferenceSettingsIfEmpty solo escribe cuando falta la siembra", async () => {
    const poblada = await seedReferenceSettingsIfEmpty();
    expect(poblada).toEqual({ seeded: false, valuesCount: 216 });

    await controlDb.execute(sql.raw("DELETE FROM reference_settings"));
    try {
      invalidateReferenceSettingsCache();
      const vacia = await seedReferenceSettingsIfEmpty();
      expect(vacia.seeded).toBe(true);
      expect(vacia.valuesCount).toBe(216);
      expect((await seedReferenceSettingsIfEmpty()).seeded).toBe(false);
    } finally {
      await reloadFromDump();
      const { rows: total } = await controlDb.execute(sql.raw(`SELECT count(*)::int AS n FROM reference_settings`));
      expect((total as Array<{ n: number }>)[0].n).toBe(216);
    }
  });
});
