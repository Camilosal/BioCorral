// tests/reference-catalog-privileges.test.ts
import { beforeAll, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import { db, pool } from "@/db";
import { controlDb } from "@/db/control";
import { feedMasterItems, vaccinationTemplates } from "@/db/schema";
import { DEFAULT_FARM_ID, runWithFarmContext } from "@/db/tenant-context";
import {
  ORDERED_MIGRATION_SCRIPTS,
  runPendingMigrations,
  REFERENCE_CATALOGS_WRITE_LOCK_MIGRATION_FILE,
  WEIGHT_VACCINE_REFERENCE_WRITE_LOCK_MIGRATION_FILE,
} from "@/db/migrate-prod";

// Las diez tablas GLOBAL (sin farm_id) cuya escritura pertenece al rol de control: `reference_settings`
// viene de 0056, siete se bloquearon en 0057 y las dos de curvas de peso y plantillas de vacunación en
// 0058. Se listan juntas para que el inventario sea una sola verificación, no una por migración.
// Fuera a propósito `feed_master_edits` y `feed_master_notices` (0061): este arreglo alimenta un `it.each`
// que escribe con el rol de granja y espera `permission denied`, y los avisos son escribibles por diseño
// (la granja acusa el recibo). El inventario de abajo tampoco los ve: `feed_master_notices` tiene farm_id
// y `feed_master_edits` no recibe ningún grant de la granja, así que `farms` sigue siendo la única global
// editable. No añadirlas aquí sin revisar esas dos premisas.
const REFERENCIA_GLOBAL = [
  "ica_vademecum_items",
  "epidemiological_alerts",
  "normative_catalog_items",
  "divipola_municipalities",
  "feed_master_items",
  "school_modules",
  "school_microlessons",
  "breed_weight_standards",
  "vaccination_templates",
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
  // Una tabla de 0057 y una de 0058: el REVOKE solo vale si llega al pool con el que escribe la app.
  it.each([
    ["feed_master_items", () => db.update(feedMasterItems).set({ status: "published" }).where(eq(feedMasterItems.id, "prueba-revoked-0000"))],
    ["vaccination_templates", () => db.update(vaccinationTemplates).set({ isActive: false }).where(eq(vaccinationTemplates.id, "00000000-0000-0000-0000-000000000000"))],
  ])("una escritura real por el pool de runtime la rechaza postgres: %s", async (tabla, escribir) => {
    const error = await runWithFarmContext(DEFAULT_FARM_ID, escribir).then(() => null, (err: unknown) => err);
    expect(error, `el runtime de granja escribió en ${tabla}`).toBeInstanceOf(Error);
    // drizzle envuelve el error de postgres: el mensaje útil vive en `cause`.
    const agregado = [error, (error as { cause?: unknown }).cause].map(String).join(" ");
    expect(agregado).toContain(`permission denied for table ${tabla}`);
  });

  // Inventario, no afirmación suelta: `farms` es la única tabla global que el rol tenant todavía
  // puede escribir (el alta de granja la necesita), y a diferencia de las diez de arriba sí tiene
  // RLS. Si aparece una undécima global editable, este test lo ve.
  it("la única tabla global que el tenant puede escribir es farms, y esa sí tiene RLS", async () => {
    const res = await controlDb.execute(sql.raw(`
      SELECT c.relname, c.relrowsecurity
      FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relkind = 'r'
        AND NOT EXISTS (
          SELECT 1 FROM pg_attribute a
          WHERE a.attrelid = c.oid AND a.attname = 'farm_id' AND a.attnum > 0
        )
        AND (has_table_privilege('gallinero_tenant_role', c.oid, 'INSERT')
          OR has_table_privilege('gallinero_tenant_role', c.oid, 'UPDATE')
          OR has_table_privilege('gallinero_tenant_role', c.oid, 'DELETE'))
      ORDER BY c.relname
    `));
    expect(res.rows).toEqual([{ relname: "farms", relrowsecurity: true }]);
  });

  it("las migraciones que sostienen el bloqueo están registradas en el runner", () => {
    expect(ORDERED_MIGRATION_SCRIPTS).toContain(REFERENCE_CATALOGS_WRITE_LOCK_MIGRATION_FILE);
    expect(ORDERED_MIGRATION_SCRIPTS).toContain(WEIGHT_VACCINE_REFERENCE_WRITE_LOCK_MIGRATION_FILE);
  });
});
