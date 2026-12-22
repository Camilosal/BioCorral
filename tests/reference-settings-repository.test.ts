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
// corrida anterior. Dos archivos vacían la tabla completa — este y
// tests/reference-catalog-dumps.test.ts:52 — y uno de ellos puede morir antes de restaurar;
// tests/reference-settings-table.test.ts:52 solo borra una clave `__test.trigger__`.
// El dump commiteado termina literalmente en ON CONFLICT (key) DO NOTHING (sin comillas en
// `key`, db/seed/reference-settings-canonical.sql:225), así que reloadFromDump() es idempotente
// y no duplica filas. Límite honesto del auto-cura: recupera FILAS FALTANTES, no valores
// alterados — un `UPDATE` sobre una clave real no lo revierte el `beforeAll`. Hoy ningún test
// actualiza claves reales; queda escrito para que la revisión final no lo lea como una cota general.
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
    try {
      // Toda mutación de BD del archivo vive dentro de su `try`: si el `INSERT` se aplica pero
      // el `await` pierde el ack, el `finally` igual cura la clave.
      await controlDb.execute(sql.raw(
        `INSERT INTO reference_settings ("key","value") VALUES ('__test.cache__','x') ON CONFLICT ("key") DO NOTHING`,
      ));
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

  it("una invalidación en vuelo gana: la lectura vieja no rescribe la caché", async () => {
    // Carrera que cierra el guard de identidad (espejo de settings.ts:1578-1580). Sin él, el
    // SELECT en vuelo rescribe `cachedSnapshot` al resolver y anula el
    // `invalidateReferenceSettingsCache()` que cayó a mitad: hasta 60 s de datos
    // pre-invalidación sirviendo desde la caché.
    // El spy se instala ANTES del dispatch del primer SELECT: `loadReferenceSettingsSnapshot()`
    // llama `controlDb.select(...)` de forma síncrona dentro de la llamada sin `await`, así que
    // abrir el spy dentro del `try` solo vería la relectura (1 llamada) y la aserción de conteo
    // perdería su poder discriminante. El spy no muta la BD: la red de restauración del `finally`
    // sigue cubriendo todas las escrituras.
    const spySelect = vi.spyOn(controlDb, "select");
    invalidateReferenceSettingsCache();
    const enVuelo = getReferenceSettingsSnapshot(); // SELECT despachado, sin await todavía
    invalidateReferenceSettingsCache();             // invalidación mientras está en vuelo
    try {
      await controlDb.execute(sql.raw(
        `INSERT INTO reference_settings ("key","value") VALUES ('__test.race__','x') ON CONFLICT ("key") DO NOTHING`,
      ));
      const vieja = await enVuelo;
      // La lectura arrancó antes del INSERT: prueba que la interleaving ocurrió de verdad.
      expect(vieja.values["__test.race__"]).toBeUndefined();
      // Si la lectura vieja hubiera rescrito la caché, esta lectura serviría ese snapshot
      // stale en vez de releer; con el guard, `vieja` no dejó nada cacheado.
      const nueva = await getReferenceSettingsSnapshot();
      expect(nueva.values["__test.race__"]).toBe("x");
      expect(nueva).not.toBe(vieja);
      // El guard fuerza un SEGUNDO SELECT real: sin él, `nueva` saldría de la caché envenenada
      // y el contador se quedaría en 1, pasando en falso por otra ruta de caché. No se fija un
      // número exacto porque drizzle puede emitir más de una llamada por lectura; lo que se
      // prueba es que hubo relectura.
      expect(spySelect.mock.calls.length).toBeGreaterThanOrEqual(2);
    } finally {
      spySelect.mockRestore();
      await controlDb.execute(sql.raw(`DELETE FROM reference_settings WHERE "key" = '__test.race__'`));
      invalidateReferenceSettingsCache();
      await reSembrarSinEnmascarar("carrera de invalidación");
    }
  });

  it("fuera de datos devuelve database_empty con mapa vacío, sin inventar valores", async () => {
    try {
      await controlDb.execute(sql.raw("DELETE FROM reference_settings"));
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

    try {
      await controlDb.execute(sql.raw("DELETE FROM reference_settings"));
      invalidateReferenceSettingsCache();
      const vacia = await seedReferenceSettingsIfEmpty();
      expect(vacia.seeded).toBe(true);
      expect(vacia.valuesCount).toBe(216);
      expect((await seedReferenceSettingsIfEmpty()).seeded).toBe(false);
      // El conteo canónico va al final del try, no en el finally: un `expect` en `finally`
      // puede enmascarar el fallo de la aserción previa, que es lo que este archivo cura.
      const { rows: total } = await controlDb.execute(sql.raw(`SELECT count(*)::int AS n FROM reference_settings`));
      expect((total as Array<{ n: number }>)[0].n).toBe(216);
    } finally {
      await reSembrarSinEnmascarar("vaciado y resiemembra del seed");
    }
  });

  it("un seed de dump fallido no deja database_empty sirviendo desde la caché", async () => {
    // Todo el cuerpo, desde el DELETE, vive dentro de UN try: si cualquier aserción falla,
    // la restauración del finally exterior corre igual y la tabla no queda en 0 filas para
    // el resto de la corrida (el `rejects.toThrow` fallado era justo el agujero de aislamiento).
    try {
      await controlDb.execute(sql.raw("DELETE FROM reference_settings"));
      invalidateReferenceSettingsCache();
      // El bypassCache de seedReferenceSettingsIfEmpty lee la tabla vacía y cachea ese
      // vacío; el mock tumba el dump entero. El dump canónico no tiene ni un
      // `--> statement-breakpoint`, así que `splitDumpStatements` produce UNA única
      // sentencia INSERT ... ON CONFLICT DO NOTHING y por eso basta un mockRejectedValueOnce.
      // Sin el finally del repositorio, ese snapshot vacío quedaría vivo los 60 s de la TTL
      // aunque la tabla volviera a estar poblada.
      const spy = vi.spyOn(controlDb, "execute").mockRejectedValueOnce(new Error("dump caído"));
      try {
        await expect(seedReferenceSettingsIfEmpty()).rejects.toThrow("dump caído");
      } finally {
        spy.mockRestore();
      }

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
