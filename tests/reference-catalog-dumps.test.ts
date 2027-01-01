// tests/reference-catalog-dumps.test.ts
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { sql } from "drizzle-orm";
import { controlDb } from "@/db/control";
import { readDumpStatements, executeDumpStatementsGrouped, REFERENCE_DUMP_FILES } from "@/lib/db/seed-dump";

const REFERENCE_TABLES = [
  "ica_vademecum_items",
  "epidemiological_alerts",
  "normative_catalog_items",
  "divipola_municipalities",
] as const;

type Ejecutor = Pick<typeof controlDb, "execute">;

async function clearReferenceTables(ejecutor: Ejecutor = controlDb): Promise<void> {
  for (const t of REFERENCE_TABLES) {
    await ejecutor.execute(sql.raw(`DELETE FROM ${t}`));
  }
}

describe("dumps canónicos de referencia", () => {
  it("round-trip: carga los 3 dumps y aserta los conteos canónicos", async () => {
    await clearReferenceTables();
    // El maestro se vacía antes de cargar: el INSERT del dump es `ON CONFLICT DO NOTHING`, así que sobre
    // las 132 filas ya presentes no inserta ninguna y el conteo sería 0 sin decir nada. Contar sobre la
    // tabla vacía es justo lo que faltaba para que M-1 pasara: el dump del maestro se cargaba pero nadie
    // verificaba que cargara algo. Todo va en una transacción porque vaciar el catálogo sin FK entrante
    // y no restaurarlo deja vacíos los archivos que lo esperan (feed-composition-provenance); con el
    // `finally` bastaba que el proceso muriera entre el DELETE y la restauración.
    await controlDb.transaction(async (tx) => {
      await clearReferenceTables(tx);
      await tx.execute(sql.raw("DELETE FROM feed_master_items"));
      const counts: Record<string, number> = {};
      for (const file of Object.values(REFERENCE_DUMP_FILES)) {
        Object.assign(counts, await executeDumpStatementsGrouped(readDumpStatements(file), tx));
      }
      expect(counts["ica_vademecum_items"]).toBe(17);
      expect(counts["epidemiological_alerts"]).toBe(6);
      expect(counts["normative_catalog_items"]).toBe(12);
      expect(counts["divipola_municipalities"]).toBe(95);
      expect(counts["feed_master_items"], "el dump del maestro carga las 132 filas curadas").toBe(132);
      // La curación viaja en el dump, no solo en la BD donde se trabajó: si «conejo» y «cuy» se pierden al
      // regenerarlo, la tanda C8 no es reproducible en CI y las cuatro etapas vuelven a `infeasible`.
      const dcp = await tx.execute(sql.raw(
        `SELECT target_species_json::text AS especies FROM feed_master_items WHERE id = 'IG-117'`,
      )) as unknown as { rows: Array<{ especies: string }> };
      expect([...(JSON.parse(dcp.rows[0].especies) as string[])].sort())
        .toEqual(["codorniz", "conejo", "cuy", "gallina", "gallo", "pato", "pollo"]);
      // El dump es la fuente de los granjeros nuevos, así que la tanda de energía tiene que viajar dentro
      // del archivo y no solo en la BD donde se trabajó. Estas dos mediciones son las que `drizzle/0071`
      // dejó en 80 y 0 sobre las 126 filas; con el dump anterior a 0071 daban 74 y 21, que es exactamente
      // el estado que el round-trip escribía en `gallinero_ci` sin que nadie se enterara. Regenerado el
      // dump el 01-ene-2027 tras drizzle/0083/0085/0086, la cobertura medida sobre las 132 filas es 130 —las
      // purgadas llevaban 3 números— y siguen en 0 las contradicciones; los seis números de 0071 viajan intactos.
      const energia = await tx.execute(sql.raw(`
        SELECT count(*) FILTER (WHERE energy_kcal_kg_dm IS NOT NULL) AS con_energia,
               count(*) FILTER (WHERE energy_kcal_kg_dm IS NOT NULL
                                AND row_role = 'alimento'
                                AND field_verdict LIKE '%EM: no_generalizable (%') AS contradicciones,
               count(*) FILTER (WHERE energy_kcal_kg_dm IN (1263.65, 2102.58, 2190.87, 1884.91, 2599.28, 3334.89))
                 AS seis_de_0071
        FROM feed_master_items
      `)) as unknown as { rows: Array<{ con_energia: string; contradicciones: string; seis_de_0071: string }> };
      expect(energia.rows[0].con_energia).toBe("130");
      expect(energia.rows[0].contradicciones, "el dump no puede sembrar un veredicto que desautoriza su número").toBe("0");
      expect(energia.rows[0].seis_de_0071, "los seis números de la tanda 0071 viajan en el dump").toBe("6");
      // `drizzle/0072` dio tope de uso a las filas alimento. Un granjero nuevo se siembra con este
      // archivo: si los topes no viajan en él, su maestro es el de anteayer y el formulador le reporta cero
      // techos aunque la instancia curada los tenga todos.
      // Aquí solo se prueba que el tope viaja en el archivo sembrable. La partición de cláusulas (120/12/0
      // tras drizzle/0085 y 0086) y la cobertura de aminoácidos ya están en tests/feed-composition-provenance.test.ts:
      // repetirlas sobre el dump sería mantener una segunda tabla de los mismos números.
      const topes = await tx.execute(sql.raw(`
        SELECT count(*) FILTER (WHERE max_inclusion_pct IS NOT NULL) AS con_tope,
               count(*) FILTER (WHERE row_role <> 'alimento' AND max_inclusion_pct IS NOT NULL) AS tope_en_condicion,
               count(*) FILTER (WHERE max_inclusion_pct = 100) AS topes_de_cien
        FROM feed_master_items
      `)) as unknown as { rows: Array<Record<string, string>> };
      expect(topes.rows[0]).toEqual({
        con_tope: "132", // las 132 filas alimento (117 + 16 altas de drizzle/0083 − el aguacate purgado), ninguna sin curar
        tope_en_condicion: "0", // drizzle/0086 purgó las condición/referencia: no queda ninguna con techo
        topes_de_cien: "12", // los balanceados: 100 explícito, que es distinto de un hueco
      });
      // Estado final esperado por el resto de la corrida: maestro cargado, las cuatro tablas de
      // referencia vacías (así estaban al entrar este test).
      await clearReferenceTables(tx);
    });
  });

  it("idempotencia: re-cargar el dump ICA no inserta duplicados", async () => {
    await clearReferenceTables();
    try {
      await executeDumpStatementsGrouped(readDumpStatements(REFERENCE_DUMP_FILES.icaVademecum), controlDb);
      const second = await executeDumpStatementsGrouped(readDumpStatements(REFERENCE_DUMP_FILES.icaVademecum), controlDb);
      expect(second["ica_vademecum_items"]).toBe(0);
      expect(second["epidemiological_alerts"]).toBe(0);
    } finally {
      await clearReferenceTables();
    }
  });

  it("round-trip de la referencia: 216 claves y los valores con JSON embebido sobreviven", async () => {
    await controlDb.execute(sql.raw("DELETE FROM reference_settings"));
    try {
      const counts = await executeDumpStatementsGrouped(
        readDumpStatements(REFERENCE_DUMP_FILES.referenceSettings),
        controlDb,
      );
      expect(counts["reference_settings"]).toBe(216);

      const res = await controlDb.execute(sql.raw(
        `SELECT "key", "value" FROM reference_settings`,
      ));
      const rows = res.rows as unknown as Array<{ key: string; value: string }>;
      const values = Object.fromEntries(rows.map((r) => [r.key, r.value]));
      expect(values["external.banrep_series_json"]).toBe('["DF_IBR","DF_DTF","DF_TPM","DF_TIB","DF_UVR"]');
      expect(values["payroll.smlmv_cop"]).toBe("1750905");
      expect(values["payroll.transport_allowance_cop"]).toBe("249095");
      expect(values["external.tax_uvt_cop"]).toBe("52374");
      expect(values["tax.ica_default_pct"]).toBe("0.4");
      expect(values["lifecycle.fin_postura_weeks"]).toBe("80");
      expect(Object.values(values).filter((v) => v.trim() === "")).toEqual([]);
    } finally {
      await executeDumpStatementsGrouped(
        readDumpStatements(REFERENCE_DUMP_FILES.referenceSettings),
        controlDb,
      );
    }
  });

  it("el dump del maestro excluye la contabilidad de runtime", () => {
    // Misma convención que `reference_settings`: la columna que un trigger escribe al guardar no es dato
    // curado. Mientras viajaba en el archivo, las dos instancias curadas generaban dumps distintos sobre
    // filas idénticas —30 KB de diferencia sin un solo nutriente diferente— y sembrar un granjero nuevo
    // reescribía la hora de edición con la del entorno.
    const dump = fs.readFileSync(path.resolve(process.cwd(), REFERENCE_DUMP_FILES.feedMaster), "utf8");
    const encabezado = dump.split("\n").find((line) => line.startsWith("INSERT INTO feed_master_items")) ?? "";
    expect(encabezado, "el dump del maestro debe traer su INSERT con lista de columnas").not.toBe("");
    expect(encabezado).not.toContain('"updated_at"');
    // `composition_reviewed_at` sí viaja: es la fecha de la sesión de curación y la consume
    // tests/feed-composition-provenance.test.ts como prueba de procedencia.
    expect(encabezado).toContain('"composition_reviewed_at"');
  });

  it("el dump excluye la contabilidad de runtime y coincide con la siembra de la migración", async () => {
    const dump = fs.readFileSync(path.resolve(process.cwd(), REFERENCE_DUMP_FILES.referenceSettings), "utf8");
    const migration = fs.readFileSync(path.resolve(process.cwd(), "drizzle/0056_reference_settings.sql"), "utf8");
    // previous_value/updated_at son contabilidad de runtime (el trigger y el
    // timestamp del entorno): si viajaran en el dump, restaurar la referencia
    // borraría la historia de curación de cada granja.
    expect(dump).not.toContain("previous_value");
    expect(dump).not.toContain("updated_at");

    // El prefijo "  ('" es el que emite buildInsertStatement: una línea por tupla
    // con dos espacios de sangrado. La comparación es byte a byte de las tuplas,
    // no un conteo: un valor divergente entre la migración y el dump rompe aquí.
    const tuples = (sqlText: string) =>
      sqlText
        .split("\n")
        .filter((line) => line.startsWith("  ('"))
        .map((line) => line.replace(/,?$/, ""))
        .sort();
    const fromDump = tuples(dump);
    expect(fromDump).toHaveLength(216);
    expect(tuples(migration)).toEqual(fromDump);
  });
});