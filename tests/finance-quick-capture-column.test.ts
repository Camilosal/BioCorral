import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { pool } from "@/db";
import { controlDb } from "@/db/control";
import {
  FINANCE_QUICK_CAPTURE_FAMILY_MIGRATION_FILE,
  ORDERED_MIGRATION_SCRIPTS,
  runPendingMigrations,
} from "@/db/migrate-prod";
import { readDumpStatements } from "@/lib/db/seed-dump";
import { FINANCE_MASTER_DUMP_FILE, seedFinanceMasters } from "../scripts/seed-finance-masters";

// Las nueve familias que estaban quemadas en la UI de QuickCapture; hoy la
// lista vive solo en BD (finance_concept_families.is_quick_capture).
const CANONICAS = [
  "01 Sanidad preventiva",
  "03 Bioseguridad",
  "04 Cama y limpieza",
  "06 Energía y clima",
  "07 Equipos e infraestructura",
  "08 Clasificación y empaque",
  "14 Comercialización",
  "15 Transporte y logística",
  "16 Administración y TIC",
];

beforeAll(async () => {
  await runPendingMigrations(pool);
});

afterAll(async () => {
  await pool.end();
});

describe("curación de la lista de 1 toque", () => {
  it("0059 está registrada en el runner", () => {
    expect(ORDERED_MIGRATION_SCRIPTS).toContain(FINANCE_QUICK_CAPTURE_FAMILY_MIGRATION_FILE);
  });

  it("la columna existe, es NOT NULL y con default false", async () => {
    const res = await controlDb.execute(sql.raw(`
      SELECT column_default, is_nullable
      FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'finance_concept_families'
        AND column_name = 'is_quick_capture'
    `));
    expect(res.rows).toHaveLength(1);
    expect(String(res.rows[0].is_nullable)).toBe("NO");
    expect(String(res.rows[0].column_default)).toContain("false");
  });

  it("el dump declara la columna y su lista coincide con las 9 canónicas", () => {
    const stmt = readDumpStatements(FINANCE_MASTER_DUMP_FILE).find((s) =>
      /^INSERT INTO finance_concept_families\b/.test(s.trim()),
    );
    expect(stmt, "el dump debe traer un INSERT de familias").toBeTruthy();
    expect(stmt!).toContain("is_quick_capture");
    expect(CANONICAS.filter((n) => stmt!.includes(`'${n}'`))).toHaveLength(9);
  });

  // 0059 deja la bandera poblada en instalaciones que ya tienen maestro; el dump la deja
  // poblada en instalaciones frescas. Si ambos caminos no convergen, la UI ofrece dos
  // listas distintas según el orden en que se sembró.
  it("migración y dump convergen en las mismas 9 familias del maestro", async () => {
    await seedFinanceMasters(controlDb);
    const res = await controlDb.execute(sql.raw(`
      SELECT name FROM finance_concept_families
      WHERE farm_id IS NULL AND kind = 'egresos' AND is_quick_capture
      ORDER BY code
    `));
    const pobladas = (res.rows as Array<{ name: string }>).map((r) => r.name);
    expect(pobladas).toEqual(expect.arrayContaining(CANONICAS));
    expect(pobladas, `is_quick_capture = ${pobladas.join(" | ")}`).toHaveLength(9);
  });
});
