// scripts/load-reference-settings-from-json.ts
// One-off de curación: JSON quemado → tabla de control. Se ejecuta una vez por
// entorno; el artefacto que queda versionado es el dump generado después.
import { config as loadEnv } from "dotenv";
loadEnv({ path: ".env.local" });
loadEnv();

import { Pool } from "pg";
import masterReferences from "@/lib/configuration/master-references.json";
import { lit } from "@/lib/db/seed-dump";

async function main() {
  if (!process.env.DATABASE_URL) {
    console.error("[load-reference-settings] Falta DATABASE_URL (usar la BD de test).");
    process.exit(1);
  }
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  try {
    const entries = Object.entries(masterReferences);
    for (const [key, value] of entries) {
      await pool.query(
        `INSERT INTO reference_settings ("key", "value") VALUES (${lit(key)}, ${lit(value)})
         ON CONFLICT ("key") DO UPDATE SET "value" = EXCLUDED."value"`,
      );
    }
    const { rows } = await pool.query(`SELECT count(*)::int AS n FROM reference_settings`);
    console.log(`[load-reference-settings] ${entries.length} claves del JSON → ${rows[0].n} filas en la tabla`);
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error("[load-reference-settings] Fallo:", err);
  process.exit(1);
});
