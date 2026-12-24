import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import { pool } from "@/db";
import { controlDb } from "@/db/control";
import { runPendingMigrations } from "@/db/migrate-prod";
import { feedMasterItems } from "@/db/schema";

describe("Procedencia y agrupación del maestro de alimentos", () => {
  beforeAll(async () => {
    await runPendingMigrations(pool);
  });

  afterAll(async () => {
    // Convención de reference-catalog-migrations.test.ts: la limpieza de fixtures
    // va en afterAll, no inline, para que un fallo a mitad de aserciones no deje residuos.
    await controlDb.execute(sql.raw(`DELETE FROM feed_master_items WHERE id = 'IG-901'`));
  });

  it("expone las columnas de agrupación y procedencia con sus valores por defecto", async () => {
    await controlDb.execute(
      sql.raw(
        `INSERT INTO feed_master_items (id, "group", name, sanitary_status, target_species_json, regional_names_json, status)
         VALUES ('IG-901', 'Balanceados', 'Fixture de columnas nuevas', 'CONDICIONAL', '[]'::jsonb, '[]'::jsonb, 'published')
         ON CONFLICT (id) DO NOTHING`,
      ),
    );
    const rows = await controlDb
      .select()
      .from(feedMasterItems)
      .where(eq(feedMasterItems.id, "IG-901"));
    expect(rows).toHaveLength(1);
    expect(rows[0].rowRole).toBe("alimento");
    expect(rows[0].baseLabel).toBeNull();
    expect(rows[0].fraction).toBeNull();
    expect(rows[0].state).toBeNull();
    expect(rows[0].stateNote).toBeNull();
    expect(rows[0].compositionReviewedAt).toBeNull();
    expect(rows[0].publishedRange).toBeNull();
    expect(rows[0].fieldVerdict).toBeNull();
    expect(rows[0].fieldSources).toBeNull();
  });

  it("rechaza un rol de fila fuera del vocabulario cerrado", async () => {
    // DrizzleQueryError (drizzle-orm 0.45) reescribe el message sin el nombre de la
    // restricción y deja el error de pg en `cause`; el patrón causa-antes-del-envoltorio
    // es el mismo de tests/finance-catalog-snapshot.test.ts:167.
    const error = await controlDb
      .execute(
        sql.raw(
          `INSERT INTO feed_master_items (id, "group", name, row_role, target_species_json, regional_names_json, status)
           VALUES ('IG-901', 'Balanceados', 'Rol inválido', 'ingrediente', '[]'::jsonb, '[]'::jsonb, 'published')`,
        ),
      )
      .then(() => null, (err: Error & { cause?: Error }) => err.cause ?? err);
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toMatch(/feed_master_items_row_role_chk/);
  });

  it("indexa base_label para la agrupación del selector", async () => {
    const indexes = await controlDb.execute(
      sql.raw(
        `SELECT indexname FROM pg_indexes WHERE tablename = 'feed_master_items' AND indexname = 'feed_master_items_base_label_idx'`,
      ),
    );
    expect(indexes.rows).toHaveLength(1);
  });
});
