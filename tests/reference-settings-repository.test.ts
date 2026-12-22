// tests/reference-settings-repository.test.ts
// `controlDb.execute` devuelve el resultado de node-postgres ({ rows, rowCount }), NO un array:
// siempre destructurar `.rows` (patrón de tests/reference-catalog-seed.test.ts).
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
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

/** Restauración de `finally` sin enmascarar (espejo de
 *  tests/feed-master-repository.test.ts:33, que es local a ese archivo): si el dump falla
 *  se consola el fallo y prevalece el error de aserción original de la prueba. */
async function reSembrarSinEnmascarar(contexto: string): Promise<void> {
  try {
    await reloadFromDump();
  } catch (err) {
    console.warn(`[reference-settings] fallo restaurando la referencia (${contexto}); el error original de la prueba prevalece:`, err);
  }
}

// Fixture auto-curado: ningún `it` de este archivo puede asumir las 216 filas de una
// corrida anterior — tres archivos hacen DELETE FROM reference_settings y uno de ellos
// puede morir antes de restaurar. El dump termina en ON CONFLICT ("key") DO NOTHING, así
// que reloadFromDump() es idempotente y no duplica filas.
beforeAll(reloadFromDump);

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

  it("dos lecturas concurrentes comparten UN solo SELECT (dedupe en vuelo)", async () => {
    invalidateReferenceSettingsCache();
    const spy = vi.spyOn(controlDb, "select");
    try {
      const [primera, segunda] = await Promise.all([
        getReferenceSettingsSnapshot({ bypassCache: true }),
        getReferenceSettingsSnapshot({ bypassCache: true }),
      ]);
      expect(spy).toHaveBeenCalledTimes(1);
      // Mismo objeto: la segunda lectura se unió a la promesa en vuelo.
      expect(primera).toBe(segunda);
      expect(Object.keys(primera.values)).toHaveLength(216);
    } finally {
      spy.mockRestore();
    }
  });

  it("fuera de datos devuelve database_empty con mapa vacío, sin inventar valores", async () => {
    await controlDb.execute(sql.raw("DELETE FROM reference_settings"));
    try {
      invalidateReferenceSettingsCache();
      const snapshot = await getReferenceSettingsSnapshot();
      expect(snapshot).toEqual({ source: "database_empty", values: {} });
    } finally {
      await reSembrarSinEnmascarar("vaciado para database_empty");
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
      await reSembrarSinEnmascarar("vaciado y resiemembra del seed");
      const { rows: total } = await controlDb.execute(sql.raw(`SELECT count(*)::int AS n FROM reference_settings`));
      expect((total as Array<{ n: number }>)[0].n).toBe(216);
    }
  });

  it("un seed de dump fallido no deja database_empty sirviendo desde la caché", async () => {
    await controlDb.execute(sql.raw("DELETE FROM reference_settings"));
    invalidateReferenceSettingsCache();
    // El bypassCache de seedReferenceSettingsIfEmpty lee la tabla vacía y cachea ese
    // vacío; el dump revienta a mitad. Sin el finally del repositorio, ese snapshot
    // quedaría vivo los 60 s de la TTL aunque la tabla volviera a estar poblada.
    const spy = vi.spyOn(controlDb, "execute").mockRejectedValueOnce(new Error("dump caído a mitad"));
    try {
      await expect(seedReferenceSettingsIfEmpty()).rejects.toThrow("dump caído a mitad");
    } finally {
      spy.mockRestore();
    }

    try {
      // Restauración deliberadamente SIN invalidar: la lectura no-bypass de abajo solo
      // ve 216 claves si la siembra fallida limpió la caché por su cuenta.
      await executeDumpStatementsGrouped(
        readDumpStatements(REFERENCE_DUMP_FILES.referenceSettings),
        controlDb,
      );
      expect(Object.keys((await getReferenceSettingsSnapshot()).values)).toHaveLength(216);
    } finally {
      invalidateReferenceSettingsCache();
      await reSembrarSinEnmascarar("seed con dump fallido");
    }
  });
});
