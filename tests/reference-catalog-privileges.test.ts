// tests/reference-catalog-privileges.test.ts
import { beforeAll, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import { db, pool } from "@/db";
import { controlDb } from "@/db/control";
import { feedMasterItems } from "@/db/schema";
import { DEFAULT_FARM_ID, runWithFarmContext } from "@/db/tenant-context";
import { ORDERED_MIGRATION_SCRIPTS, runPendingMigrations, REFERENCE_CATALOGS_WRITE_LOCK_MIGRATION_FILE } from "@/db/migrate-prod";

// Las ocho tablas de referencia GLOBAL (sin farm_id) que solo cura el rol de control. `reference_settings`
// ya venía de 0056 y se incluye para que el inventario sea una sola lista verificable.
const REFERENCIA_GLOBAL = [
  "ica_vademecum_items",
  "epidemiological_alerts",
  "normative_catalog_items",
  "divipola_municipalities",
  "feed_master_items",
  "school_modules",
  "school_microlessons",
  "reference_settings",
] as const;

type Privs = {
  name: string;
  tenant_read: boolean;
  tenant_insert: boolean;
  tenant_update: boolean;
  tenant_delete: boolean;
  control_insert: boolean;
  control_update: boolean;
  control_delete: boolean;
};

async function privilegios(): Promise<Privs[]> {
  const res = await controlDb.execute(sql.raw(`
    SELECT r.name,
      has_table_privilege('gallinero_tenant_role',  'public.' || r.name, 'SELECT') AS tenant_read,
      has_table_privilege('gallinero_tenant_role',  'public.' || r.name, 'INSERT') AS tenant_insert,
      has_table_privilege('gallinero_tenant_role',  'public.' || r.name, 'UPDATE') AS tenant_update,
      has_table_privilege('gallinero_tenant_role',  'public.' || r.name, 'DELETE') AS tenant_delete,
      has_table_privilege('gallinero_control_role', 'public.' || r.name, 'INSERT') AS control_insert,
      has_table_privilege('gallinero_control_role', 'public.' || r.name, 'UPDATE') AS control_update,
      has_table_privilege('gallinero_control_role', 'public.' || r.name, 'DELETE') AS control_delete
    FROM (SELECT unnest(ARRAY['${REFERENCIA_GLOBAL.join("','")}']) AS name) r
    ORDER BY r.name
  `));
  return res.rows as unknown as Privs[];
}

describe("privilegios sobre las tablas de referencia global", () => {
  beforeAll(async () => {
    await runPendingMigrations(pool);
  });

  // 0001:169 concede ALL PRIVILEGES por defecto a toda tabla creada después, así que la invariante
  // "la referencia se cura desde el control" no la sostiene el código de la app sino el catálogo de
  // postgres. Se consulta con el rol explícito: el pool de control del fixture entra como dueño de la
  // BD y una prueba por sesión siempre diría "puedo escribir".
  it("el rol tenant lee pero no escribe ninguna referencia global", async () => {
    const rows = await privilegios();
    // Se compara como conjunto: el ORDER BY de postgres usa la colación de la BD y no coincide con la
    // de JS en nombres con guion bajo.
    expect(rows.map((r) => r.name).sort()).toEqual([...REFERENCIA_GLOBAL].sort());
    for (const row of rows) {
      expect(
        {
          table: row.name,
          insert: row.tenant_insert,
          update: row.tenant_update,
          delete: row.tenant_delete,
        },
        row.name,
      ).toEqual({ table: row.name, insert: false, update: false, delete: false });
      expect(row.tenant_read, row.name).toBe(true);
    }
  });

  it("el rol de control conserva la curación", async () => {
    for (const row of await privilegios()) {
      expect(
        { table: row.name, insert: row.control_insert, update: row.control_update, delete: row.control_delete },
        row.name,
      ).toEqual({ table: row.name, insert: true, update: true, delete: true });
    }
  });

  // La sonda funcional es lo que prueba que el REVOKE llega al runtime de verdad: `@/db` hace
  // `SET ROLE gallinero_tenant_role` por conexión bajo el fixture (src/db/index.ts:24), así que este
  // UPDATE corre como la granja. Falla por privilegio antes de mirar filas, con una id inexistente.
  it("una escritura real por el pool de runtime la rechaza postgres", async () => {
    const error = await runWithFarmContext(DEFAULT_FARM_ID, () =>
      db.update(feedMasterItems).set({ status: "published" }).where(eq(feedMasterItems.id, "prueba-revoked-0000")),
    ).then(() => null, (err: unknown) => err);
    expect(error, "el runtime de granja escribió en un catálogo de referencia").toBeInstanceOf(Error);
    // drizzle envuelve el error de postgres: el mensaje útil vive en `cause`.
    const agregado = [error, (error as { cause?: unknown }).cause].map(String).join(" ");
    expect(agregado).toMatch(/permission denied for table feed_master_items/);
  });

  // Frontera explícita del incremento 0057: estas dos SON globales y las editan las granjas por el
  // pool tenant (PesosTab/VacunasTab y su espejo offline), por eso no se revocaron. Si alguien las
  // bloquea sin granja-escoparlas primero, esta prueba debe avisar.
  it("breed_weight_standards y vaccination_templates quedan fuera del bloqueo, por ahora", async () => {
    const res = await controlDb.execute(sql.raw(`
      SELECT r.name,
        has_table_privilege('gallinero_tenant_role', 'public.' || r.name, 'UPDATE') AS tenant_update,
        EXISTS (
          SELECT 1 FROM pg_attribute a
          WHERE a.attrelid = to_regclass('public.' || r.name) AND a.attname = 'farm_id' AND a.attnum > 0
        ) AS farm_scoped
      FROM (SELECT unnest(ARRAY['breed_weight_standards','vaccination_templates']) AS name) r ORDER BY r.name
    `));
    const rows = res.rows as unknown as { name: string; tenant_update: boolean; farm_scoped: boolean }[];
    expect(rows.map((r) => [r.name, r.tenant_update, r.farm_scoped])).toEqual([
      ["breed_weight_standards", true, false],
      ["vaccination_templates", true, false],
    ]);
  });

  it("la migración que sostiene el bloqueo está registrada en el runner", () => {
    expect(ORDERED_MIGRATION_SCRIPTS).toContain(REFERENCE_CATALOGS_WRITE_LOCK_MIGRATION_FILE);
  });
});
