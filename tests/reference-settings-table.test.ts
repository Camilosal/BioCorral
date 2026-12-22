// tests/reference-settings-table.test.ts
import { describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { controlDb } from "@/db/control";

// `controlDb.execute` devuelve el resultado de node-postgres ({ rows }), no el array:
// mismo patrón que los demás tests de tablas de control.
async function scalarRows<T>(query: string): Promise<T[]> {
  const res = await controlDb.execute(sql.raw(query));
  return res.rows as unknown as T[];
}

describe("tabla de control reference_settings", () => {
  it("declara key/value/previous_value/updated_at con value obligatorio", async () => {
    const cols = await scalarRows<{ column_name: string; is_nullable: string }>(`
      SELECT column_name, is_nullable FROM information_schema.columns
      WHERE table_name = 'reference_settings' ORDER BY column_name
    `);
    expect(cols.map((c) => c.column_name)).toEqual(["key", "previous_value", "updated_at", "value"]);
    expect(cols.find((c) => c.column_name === "value")?.is_nullable).toBe("NO");
    expect(cols.find((c) => c.column_name === "previous_value")?.is_nullable).toBe("YES");
  });

  it("indexa la familia por expresión sobre el key", async () => {
    const idx = await scalarRows<{ indexdef: string }>(
      `SELECT indexdef FROM pg_indexes WHERE tablename = 'reference_settings'`,
    );
    expect(idx.map((i) => i.indexdef).join(" ")).toContain("split_part");
  });

  it("el trigger registra previous_value solo cuando cambia el valor", async () => {
    await controlDb.execute(sql.raw(
      `INSERT INTO reference_settings ("key", "value") VALUES ('__test.trigger__', 'uno') ON CONFLICT ("key") DO NOTHING`,
    ));
    try {
      await controlDb.execute(sql.raw(
        `UPDATE reference_settings SET value = 'dos' WHERE "key" = '__test.trigger__'`,
      ));
      const trasCurar = await scalarRows<{ value: string; previous_value: string }>(
        `SELECT value, previous_value FROM reference_settings WHERE "key" = '__test.trigger__'`,
      );
      expect(trasCurar[0]).toEqual({ value: "dos", previous_value: "uno" });

      await controlDb.execute(sql.raw(
        `UPDATE reference_settings SET value = 'dos' WHERE "key" = '__test.trigger__'`,
      ));
      const trasReescribir = await scalarRows<{ value: string; previous_value: string }>(
        `SELECT value, previous_value FROM reference_settings WHERE "key" = '__test.trigger__'`,
      );
      expect(trasReescribir[0]).toEqual({ value: "dos", previous_value: "uno" });
    } finally {
      await controlDb.execute(sql.raw(`DELETE FROM reference_settings WHERE "key" = '__test.trigger__'`));
    }
  });
});
