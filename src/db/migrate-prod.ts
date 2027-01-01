import { config as loadEnv } from "dotenv";
loadEnv({ path: ".env.local" });
loadEnv();

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { Pool, type PoolClient } from "pg";

export const BASELINE_MIGRATION_FILE = "drizzle/0000_baseline.sql";
export const CORE_RLS_MIGRATION_FILE = "drizzle/0001_roles_constraints_and_rls.sql";
export const PAYROLL_TAX_SUPPLIES_MIGRATION_FILE = "drizzle/0002_personal_impuestos_insumos.sql";
export const STAFF_DOCUMENT_UNIQUENESS_MIGRATION_FILE = "drizzle/0003_staff_document_unique.sql";
export const PAYROLL_MASTER_SNAPSHOTS_MIGRATION_FILE = "drizzle/0004_payroll_master_snapshots.sql";
export const SPECIES_VALUATION_PRICES_MIGRATION_FILE = "drizzle/0005_species_valuation_prices.sql";
export const EXTERNAL_SOURCE_OBSERVATIONS_MIGRATION_FILE = "drizzle/0006_external_source_observations.sql";
export const AI_ACTIONS_ORIGIN_MIGRATION_FILE = "drizzle/0007_ai_actions_origin.sql";
export const AGENT_BRIEFINGS_MIGRATION_FILE = "drizzle/0008_agent_briefings.sql";
export const TELEGRAM_CHATS_MIGRATION_FILE = "drizzle/0009_telegram_chats.sql";
export const AI_ACTIONS_CHAT_ID_MIGRATION_FILE = "drizzle/0010_ai_actions_chat_id.sql";
export const AI_ACTIONS_TOKEN_ID_MIGRATION_FILE = "drizzle/0011_ai_actions_token_id.sql";
export const DEFAULT_USER_ROLE_MIGRATION_FILE = "drizzle/0012_default_user_role_operario.sql";
export const GINA_USAGE_EVENTS_MIGRATION_FILE = "drizzle/0013_gina_usage_events.sql";
export const BILLING_PROVIDER_TX_UNIQUE_MIGRATION_FILE = "drizzle/0014_billing_provider_tx_unique.sql";
export const FARM_SUBSCRIPTION_EVENTS_MIGRATION_FILE = "drizzle/0015_farm_subscription_events.sql";
export const FEED_STANDARD_CATALOG_MIGRATION_FILE = "drizzle/0016_feed_standard_catalog.sql";
export const EXPENSE_STANDARD_CATALOG_MIGRATION_FILE = "drizzle/0017_expense_standard_catalog.sql";
export const CATALOG_ENUMS_ALIGNMENT_MIGRATION_FILE = "drizzle/0018_catalog_enums_alignment.sql";
export const CAPEX_STANDARD_CATALOG_MIGRATION_FILE = "drizzle/0019_capex_standard_catalog.sql";
export const FARM_SHORT_CODE_MIGRATION_FILE = "drizzle/0020_farm_short_code_and_scoped_users.sql";
export const FEED_SPECIES_IMAGE_DESCRIPTION_MIGRATION_FILE = "drizzle/0021_feed_species_image_description.sql";
export const FEED_SPECIES_ALIGNMENT_BACKFILL_MIGRATION_FILE = "drizzle/0022_feed_species_alignment_backfill.sql";

export const MASTER_CATALOG_CONFIRMATION_MIGRATION_FILE = "drizzle/0037_master_catalog_confirmation.sql";
export const BATCH_PRODUCTION_TARGETS_MIGRATION_FILE = "drizzle/0038_batch_production_targets.sql";
export const MASTER_SETTING_CONFIRMATION_MIGRATION_FILE = "drizzle/0039_master_setting_confirmation.sql";

export const TENANT_OWNED_CATALOGS_MIGRATION_FILE = "drizzle/0040_tenant_owned_catalogs.sql";

export const MEASURED_PRODUCTION_INPUTS_MIGRATION_FILE = "drizzle/0041_measured_production_inputs.sql";
export const CATALOG_CUSTOM_LABELS_MIGRATION_FILE = "drizzle/0042_catalog_custom_labels.sql";
export const DAILY_LAYING_POPULATION_MIGRATION_FILE = "drizzle/0043_daily_laying_population.sql";
export const LIFECYCLE_GUARD_SECURITY_MIGRATION_FILE = "drizzle/0044_lifecycle_guard_security_definer.sql";
export const LIFECYCLE_PURGE_MOVEMENT_CHECKS_MIGRATION_FILE = "drizzle/0045_lifecycle_purge_movement_checks.sql";
export const SCHOOL_MICROLESSONS_COLLECTION_MIGRATION_FILE = "drizzle/0046_school_microlessons_collection.sql";
export const LIFECYCLE_PURGE_SUBSCRIPTION_EVENTS_MIGRATION_FILE = "drizzle/0047_lifecycle_purge_subscription_events.sql";
export const ICA_VADEMECUM_EPIDEMIOLOGY_MIGRATION_FILE = "drizzle/0048_ica_vademecum_epidemiology.sql";
export const NORMATIVE_CATALOG_ITEMS_MIGRATION_FILE = "drizzle/0049_normative_catalog_items.sql";
export const DIVIPOLA_MUNICIPALITIES_MIGRATION_FILE = "drizzle/0050_divipola_municipalities.sql";
export const FEED_MASTER_ITEMS_MIGRATION_FILE = "drizzle/0055_feed_master_items.sql";
export const REFERENCE_SETTINGS_MIGRATION_FILE = "drizzle/0056_reference_settings.sql";
export const REFERENCE_CATALOGS_WRITE_LOCK_MIGRATION_FILE = "drizzle/0057_reference_catalogs_write_lock.sql";
export const WEIGHT_VACCINE_REFERENCE_WRITE_LOCK_MIGRATION_FILE = "drizzle/0058_weight_vaccine_reference_write_lock.sql";
export const FINANCE_QUICK_CAPTURE_FAMILY_MIGRATION_FILE = "drizzle/0059_finance_quick_capture_family.sql";
export const FEED_MASTER_GROUPING_PROVENANCE_MIGRATION_FILE = "drizzle/0060_feed_master_grouping_and_provenance.sql";
export const FEED_MASTER_LIFECYCLE_HISTORY_MIGRATION_FILE =
  "drizzle/0061_feed_master_lifecycle_and_history.sql";
export const FEED_MASTER_MAX_INCLUSION_MIGRATION_FILE =
  "drizzle/0062_feed_master_max_inclusion.sql";
export const FEED_INVENTORY_FUENTE_UNICA_MIGRATION_FILE =
  "drizzle/0063_feed_inventory_fuente_unica.sql";
export const FEED_MASTER_PUBLISHED_ENERGY_MIGRATION_FILE =
  "drizzle/0064_feed_master_energia_publicada.sql";
export const FEED_MASTER_PARENT_ENERGY_MIGRATION_FILE =
  "drizzle/0065_energia_de_las_fichas_padre.sql";
export const FEED_MASTER_CITED_TABLE_MIGRATION_FILE =
  "drizzle/0066_energia_y_minerales_de_las_fichas_citadas.sql";
export const FEED_MASTER_POULTRY_STUDY_ENERGY_MIGRATION_FILE =
  "drizzle/0067_energia_de_estudios_de_aves.sql";
export const FEED_MASTER_GARDEN_ENERGY_MIGRATION_FILE =
  "drizzle/0068_energia_de_hortalizas_y_frutos.sql";

/** Lleva a cada instancia el estado curado del maestro medido en la base de curación. */
export const FEED_MASTER_FUSION_MIGRATION_FILE =
  "drizzle/0069_maestro_curado_fusionado.sql";

/** Saca la zanahoria deshidratada de la categoría que le daba precio de forraje y tope de fresco. */
export const FEED_MASTER_DRIED_CARROT_CATEGORY_MIGRATION_FILE =
  "drizzle/0070_zanahoria_seca_no_es_alimento_de_finca.sql";

/** Llena los seis huecos que dejó 0068 con la ecuación aviar de Wiseman y alinea el veredicto con la columna. */
export const FEED_MASTER_ENERGY_VERDICT_COHERENCE_MIGRATION_FILE =
  "drizzle/0071_energia_completada_y_veredicto_coherente.sql";

/** Da tope de uso a las 121 filas que no lo traían y lisina/Met+Cys digestibles a las nueve con tabla citable. */
export const FEED_MASTER_TOPES_AND_AMINOACIDS_MIGRATION_FILE =
  "drizzle/0072_topes_y_aminoacidos_del_maestro.sql";

/** Declara para qué especies se derivó cada tope: los de 0072 son aviares y no pueden atar a cuy ni conejo. */
export const FEED_MASTER_CAP_SPECIES_MIGRATION_FILE =
  "drizzle/0073_topes_por_especie.sql";

/** Una sola fuente nutricional: borra los avisos de propagación y los espejos que repetían al maestro. */
export const FEED_MASTER_SINGLE_SOURCE_MIGRATION_FILE =
  "drizzle/0074_unica_fuente_nutricional.sql";

/** Completa MS, proteína, energía y calcio de 19 filas del maestro para que entren a la mezcla. */
export const FEED_MASTER_GATE_COMPLETION_MIGRATION_FILE =
  "drizzle/0075_completar_maestro_para_entrar.sql";

/** Anima las 21 filas hortícolas restantes con fichas de USDA FoodData Central (SR Legacy). */
export const FEED_MASTER_HORTALIZAS_FDC_MIGRATION_FILE =
  "drizzle/0076_maestro_desde_fooddata_central.sql";

/** Completa el FVH de maíz y el pasto elefante con el dataset oficial AGROSAVIA AlimenTro (6arb-d547). */
export const FEED_MASTER_AGROSAVIA_MIGRATION_FILE =
  "drizzle/0077_maestro_desde_agrosavia.sql";

/** Publica la TMEn medida en gallos de los restos alimentarios (IG-108) y cierra el barrido de energía aviar. */
export const FEED_MASTER_ROOSTER_MEASURED_LEFTOVERS_MIGRATION_FILE =
  "drizzle/0078_energia_aviar_restos_alimentarios.sql";

/** Devuelve IG-041 e IG-044 a «Preparados»: su materia seca curada es de hoja y rizoma secos, no de forraje. */
export const FEED_MASTER_DRIED_ARACEAE_CATEGORY_MIGRATION_FILE =
  "drizzle/0079_araceas_secas_no_son_alimento_de_finca.sql";

/** Una sola tabla de alimentos: borra del saco las columnas que repetían a la clase del maestro. */
export const FEED_INVENTORY_UNA_TABLA_MIGRATION_FILE =
  "drizzle/0080_una_sola_tabla_de_alimentos.sql";

/** Fibra a los 9 concentrados aviares: sin ella, el tope de fibra de la etapa los deja fuera del plato. */
export const FEED_MASTER_CONCENTRATE_FIBER_MIGRATION_FILE =
  "drizzle/0081_fibra_concentrados_aviares.sql";

/** `stage_keys_json`: qué etapa cubre cada balanceado, para que un plato lleve un solo concentrado. */
export const FEED_MASTER_CONCENTRATE_STAGE_MIGRATION_FILE =
  "drizzle/0082_concentrado_por_etapa.sql";

/** Dietas guardadas: `feed_diets`, `feed_diet_items` y el borrador anónimo sin cuenta. */
export const FEED_DIETS_MIGRATION_FILE = "drizzle/0083_dietas_guardadas.sql";

/**
 * El vestido que 0083 no puso: RLS forzado en las dos tablas con `farm_id` y el acceso de
 * `gallinero_farm_purger`, sin el cual el purgado de finca aborta con 42501.
 */
export const FEED_DIETS_RLS_PURGER_MIGRATION_FILE =
  "drizzle/0085_dietas_rls_y_purgador.sql";

export const ORDERED_MIGRATION_SCRIPTS = [
  BASELINE_MIGRATION_FILE,
  CORE_RLS_MIGRATION_FILE,
  PAYROLL_TAX_SUPPLIES_MIGRATION_FILE,
  STAFF_DOCUMENT_UNIQUENESS_MIGRATION_FILE,
  PAYROLL_MASTER_SNAPSHOTS_MIGRATION_FILE,
  SPECIES_VALUATION_PRICES_MIGRATION_FILE,
  EXTERNAL_SOURCE_OBSERVATIONS_MIGRATION_FILE,
  AI_ACTIONS_ORIGIN_MIGRATION_FILE,
  AGENT_BRIEFINGS_MIGRATION_FILE,
  TELEGRAM_CHATS_MIGRATION_FILE,
  AI_ACTIONS_CHAT_ID_MIGRATION_FILE,
  AI_ACTIONS_TOKEN_ID_MIGRATION_FILE,
  DEFAULT_USER_ROLE_MIGRATION_FILE,
  GINA_USAGE_EVENTS_MIGRATION_FILE,
  BILLING_PROVIDER_TX_UNIQUE_MIGRATION_FILE,
  FARM_SUBSCRIPTION_EVENTS_MIGRATION_FILE,
  FEED_STANDARD_CATALOG_MIGRATION_FILE,
  EXPENSE_STANDARD_CATALOG_MIGRATION_FILE,
  CATALOG_ENUMS_ALIGNMENT_MIGRATION_FILE,
  CAPEX_STANDARD_CATALOG_MIGRATION_FILE,
  FARM_SHORT_CODE_MIGRATION_FILE,
  FEED_SPECIES_IMAGE_DESCRIPTION_MIGRATION_FILE,
  FEED_SPECIES_ALIGNMENT_BACKFILL_MIGRATION_FILE,
  "drizzle/0023_require_tenant_context.sql",
  "drizzle/0024_identity_role.sql",
  "drizzle/0025_control_role_and_tenant_grants.sql",
  "drizzle/0026_atomic_offline_receipts.sql",
  "drizzle/0027_auth_operation_receipts.sql",
  "drizzle/0028_gina_confirmation_recovery.sql",
  "drizzle/0029_ephemeral_session_scope.sql",
  "drizzle/0030_operational_day_boundary.sql",
  "drizzle/0031_feed_movement_precision.sql",
  "drizzle/0032_onboarding_purpose_profiles.sql",
  "drizzle/0033_recovery_code_expiry.sql",
  "drizzle/0034_integration_transaction_change_feed.sql",
  "drizzle/0035_integration_feed_retention_90d.sql",
  "drizzle/0036_farm_lifecycle.sql",
  MASTER_CATALOG_CONFIRMATION_MIGRATION_FILE,
  "drizzle/0037_onboarding_unknown_animal_age.sql",
  BATCH_PRODUCTION_TARGETS_MIGRATION_FILE,
  "drizzle/0038_integration_writer_lifecycle_scope.sql",
  MASTER_SETTING_CONFIRMATION_MIGRATION_FILE,
  TENANT_OWNED_CATALOGS_MIGRATION_FILE,
  MEASURED_PRODUCTION_INPUTS_MIGRATION_FILE,
  CATALOG_CUSTOM_LABELS_MIGRATION_FILE,
  DAILY_LAYING_POPULATION_MIGRATION_FILE,
  LIFECYCLE_GUARD_SECURITY_MIGRATION_FILE,
  LIFECYCLE_PURGE_MOVEMENT_CHECKS_MIGRATION_FILE,
  SCHOOL_MICROLESSONS_COLLECTION_MIGRATION_FILE,
  LIFECYCLE_PURGE_SUBSCRIPTION_EVENTS_MIGRATION_FILE,
  // Orden alfabético por nombre de archivo: getOrderedMigrationScripts descubre
  // drizzle/ con .sort() y los tests comparan descubrimiento vs esta lista.
  // Los prefijos numéricos 0048-0050 se duplican entre la cadena de referencia
  // (ICA/normativa/DIVIPOLA) y la financiera, pero schema_migrations trackea por
  // filename, así que no hay colisión en runtime.
  "drizzle/0048_finance_concepts.sql",
  ICA_VADEMECUM_EPIDEMIOLOGY_MIGRATION_FILE,
  "drizzle/0049_finance_master_control_access.sql",
  NORMATIVE_CATALOG_ITEMS_MIGRATION_FILE,
  DIVIPOLA_MUNICIPALITIES_MIGRATION_FILE,
  "drizzle/0050_finance_purger_access.sql",
  "drizzle/0051_finance_lifecycle_write_guard.sql",
  "drizzle/0052_transactions_capex_catalog_loc.sql",
  "drizzle/0053_finance_catalog_loc_constraints.sql",
  "drizzle/0054_control_usage_read_extended.sql",
  FEED_MASTER_ITEMS_MIGRATION_FILE,
  REFERENCE_SETTINGS_MIGRATION_FILE,
  REFERENCE_CATALOGS_WRITE_LOCK_MIGRATION_FILE,
  WEIGHT_VACCINE_REFERENCE_WRITE_LOCK_MIGRATION_FILE,
  FINANCE_QUICK_CAPTURE_FAMILY_MIGRATION_FILE,
  FEED_MASTER_GROUPING_PROVENANCE_MIGRATION_FILE,
  FEED_MASTER_LIFECYCLE_HISTORY_MIGRATION_FILE,
  FEED_MASTER_MAX_INCLUSION_MIGRATION_FILE,
  FEED_INVENTORY_FUENTE_UNICA_MIGRATION_FILE,
  FEED_MASTER_PUBLISHED_ENERGY_MIGRATION_FILE,
  FEED_MASTER_PARENT_ENERGY_MIGRATION_FILE,
  FEED_MASTER_CITED_TABLE_MIGRATION_FILE,
  FEED_MASTER_POULTRY_STUDY_ENERGY_MIGRATION_FILE,
  FEED_MASTER_GARDEN_ENERGY_MIGRATION_FILE,
  FEED_MASTER_FUSION_MIGRATION_FILE,
  FEED_MASTER_DRIED_CARROT_CATEGORY_MIGRATION_FILE,
  FEED_MASTER_ENERGY_VERDICT_COHERENCE_MIGRATION_FILE,
  FEED_MASTER_TOPES_AND_AMINOACIDS_MIGRATION_FILE,
  FEED_MASTER_CAP_SPECIES_MIGRATION_FILE,
  FEED_MASTER_SINGLE_SOURCE_MIGRATION_FILE,
  FEED_MASTER_GATE_COMPLETION_MIGRATION_FILE,
  FEED_MASTER_HORTALIZAS_FDC_MIGRATION_FILE,
  FEED_MASTER_AGROSAVIA_MIGRATION_FILE,
  FEED_MASTER_ROOSTER_MEASURED_LEFTOVERS_MIGRATION_FILE,
  FEED_MASTER_DRIED_ARACEAE_CATEGORY_MIGRATION_FILE,
  FEED_INVENTORY_UNA_TABLA_MIGRATION_FILE,
  FEED_MASTER_CONCENTRATE_FIBER_MIGRATION_FILE,
  FEED_MASTER_CONCENTRATE_STAGE_MIGRATION_FILE,
  FEED_DIETS_MIGRATION_FILE,
  // Misma colisión de prefijo ya documentada arriba: 0083 y 0085 los comparten la cadena de dietas con la
  // tanda del maestro curado. `schema_migrations` trackea por filename, así que el orden entre ellas es
  // irrelevante en runtime; lo que importa es que esta lista quede en el orden exacto de `.sort()`.
  "drizzle/0083_maestro_completo_llenado.sql",
  "drizzle/0084_maestro_escala_acceso.sql",
  FEED_DIETS_RLS_PURGER_MIGRATION_FILE,
  "drizzle/0085_maestro_procedencia_reparada.sql",
  "drizzle/0086_maestro_purga_no_usar.sql",
] as const;

export function getOrderedMigrationScripts(rootDir = process.cwd()): string[] {
  const drizzleDir = path.resolve(rootDir, "drizzle");
  if (!fs.existsSync(drizzleDir)) {
    return [...ORDERED_MIGRATION_SCRIPTS];
  }
  const discovered = fs
    .readdirSync(drizzleDir)
    .filter((name) => /^\d{4}_.+\.sql$/i.test(name))
    .sort()
    .map((name) => `drizzle/${name}`);

  return discovered.length > 0 ? discovered : [...ORDERED_MIGRATION_SCRIPTS];
}

const MIGRATION_LOCK_KEY = 74820913;

function stripOuterTransaction(sqlText: string): string {
  return sqlText
    .replace(/^\s*BEGIN\s*;\s*$/gim, "")
    .replace(/^\s*COMMIT\s*;\s*$/gim, "")
    .trim();
}

function splitDrizzleStatements(sqlText: string): string[] {
  if (!sqlText.includes("--> statement-breakpoint")) {
    const cleaned = stripOuterTransaction(sqlText);
    return cleaned ? [cleaned] : [];
  }
  return sqlText
    .split("--> statement-breakpoint")
    .map((chunk) => stripOuterTransaction(chunk))
    .filter(Boolean);
}

async function hasExistingBaselineSchema(client: PoolClient): Promise<boolean> {
  const check = await client.query<{ has_tables: boolean }>(`
    SELECT (
      to_regclass('public.farms') IS NOT NULL
      AND to_regclass('public.users') IS NOT NULL
      AND to_regclass('public.catalogos') IS NOT NULL
      AND to_regclass('public.export_tokens') IS NOT NULL
      AND to_regclass('public.external_data_snapshots') IS NOT NULL
    ) AS has_tables
  `);
  return Boolean(check.rows[0]?.has_tables);
}

export interface MigrationRunResult {
  applied: string[];
  skipped: string[];
  adoptedBaseline: boolean;
}

export async function runPendingMigrations(externalPool?: Pool): Promise<MigrationRunResult> {
  const ownsPool = !externalPool;
  const targetPool =
    externalPool ||
    new Pool({
      connectionString: process.env.DATABASE_URL,
    });

  const client = await targetPool.connect();
  const applied: string[] = [];
  const skipped: string[] = [];
  let adoptedBaseline = false;

  try {
    await client.query(`SELECT pg_advisory_lock(${MIGRATION_LOCK_KEY})`);
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        filename varchar(255) PRIMARY KEY,
        checksum varchar(64) NOT NULL,
        applied_at timestamp DEFAULT now() NOT NULL
      )
    `);

    const rootDir = process.cwd();
    const scripts = getOrderedMigrationScripts(rootDir);

    for (const relPath of scripts) {
      const fullPath = path.resolve(rootDir, relPath);
      if (!fs.existsSync(fullPath)) {
        throw new Error(`Script de migración no encontrado: ${relPath}`);
      }

      const rawSql = fs.readFileSync(fullPath, "utf8");
      const checksum = crypto.createHash("sha256").update(rawSql, "utf8").digest("hex");

      const existing = await client.query<{ checksum: string }>(
        "SELECT checksum FROM schema_migrations WHERE filename = $1 LIMIT 1",
        [relPath],
      );

      if (existing.rows[0]?.checksum === checksum) {
        skipped.push(relPath);
        continue;
      }

      // Compatibilidad con instancias previas creadas antes de consolidar 0000_baseline.sql
      if (relPath === BASELINE_MIGRATION_FILE && (await hasExistingBaselineSchema(client))) {
        await client.query(
          `INSERT INTO schema_migrations (filename, checksum, applied_at)
           VALUES ($1, $2, NOW())
           ON CONFLICT (filename) DO UPDATE SET checksum = EXCLUDED.checksum, applied_at = NOW()`,
          [relPath, checksum],
        );
        adoptedBaseline = true;
        applied.push(relPath);
        continue;
      }

      const hasAlterTypeAddValue = /\bALTER\s+TYPE\b[\s\S]*?\bADD\s+VALUE\b/i.test(rawSql);
      const statements = splitDrizzleStatements(rawSql);

      if (hasAlterTypeAddValue) {
        for (const stmt of statements) {
          await client.query(stmt);
        }
        await client.query(
          `INSERT INTO schema_migrations (filename, checksum, applied_at)
           VALUES ($1, $2, NOW())
           ON CONFLICT (filename) DO UPDATE SET checksum = EXCLUDED.checksum, applied_at = NOW()`,
          [relPath, checksum],
        );
      } else {
        await client.query("BEGIN");
        try {
          for (const stmt of statements) {
            await client.query(stmt);
          }
          await client.query(
            `INSERT INTO schema_migrations (filename, checksum, applied_at)
             VALUES ($1, $2, NOW())
             ON CONFLICT (filename) DO UPDATE SET checksum = EXCLUDED.checksum, applied_at = NOW()`,
            [relPath, checksum],
          );
          await client.query("COMMIT");
        } catch (err) {
          await client.query("ROLLBACK");
          throw new Error(`Error aplicando ${relPath}: ${(err as Error).message}`);
        }
      }

      applied.push(relPath);
    }

    return { applied, skipped, adoptedBaseline };
  } finally {
    await client.query(`SELECT pg_advisory_unlock(${MIGRATION_LOCK_KEY})`).catch(() => undefined);
    client.release();
    if (ownsPool) {
      await targetPool.end();
    }
  }
}

const isCli =
  typeof process !== "undefined" &&
  Array.isArray(process.argv) &&
  path.basename(process.argv[1] || "") === "migrate-prod.ts";

if (isCli) {
  runPendingMigrations()
    .then((res) => {
      console.log(
        `[db:migrate] Completado. Aplicadas: ${res.applied.length}, Omitidas (sin cambios): ${res.skipped.length}${res.adoptedBaseline ? " (baseline adoptado sobre esquema existente)" : ""}.`,
      );
      if (res.applied.length > 0) {
        console.log(`[db:migrate] Archivos aplicados: ${res.applied.join(", ")}`);
      }
    })
    .catch((err) => {
      console.error("[db:migrate] Fallo aplicando migraciones:", err);
      process.exit(1);
    });
}
