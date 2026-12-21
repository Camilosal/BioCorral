import { describe, expect, it } from "vitest";
import { pool } from "@/db";
import { ORDERED_MIGRATION_SCRIPTS, runPendingMigrations } from "@/db/migrate-prod";
import { NORMATIVE_PACK_VERSION } from "@/db/seed-config";

describe("Automated Migration Runner & Normative Pack Version", () => {
  it("aplica migraciones idempotentemente y la segunda ejecución aplica 0 pendientes", async () => {
    const firstRun = await runPendingMigrations(pool);
    expect(firstRun.applied.length + firstRun.skipped.length).toBe(ORDERED_MIGRATION_SCRIPTS.length);

    const secondRun = await runPendingMigrations(pool);
    expect(secondRun.applied).toEqual([]);
    expect(secondRun.skipped).toEqual([...ORDERED_MIGRATION_SCRIPTS]);

    const confirmedSettingsSchema = await pool.query<{ has_confirmation: boolean; delete_rule: string }>(`
      SELECT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'app_settings' AND column_name = 'confirmed_at'
      ) AS has_confirmation,
      delete_rule
      FROM information_schema.referential_constraints
      WHERE constraint_schema = 'public' AND constraint_name = 'app_settings_updated_by_users_id_fk'
    `);
    expect(confirmedSettingsSchema.rows).toEqual([{ has_confirmation: true, delete_rule: "SET NULL" }]);

    const schemaCheck = await pool.query<{ table_name: string }>(`
      SELECT table_name FROM information_schema.tables
      WHERE table_schema = 'public'
        AND table_name IN ('schema_migrations', 'farms', 'farm_subscriptions', 'billing_payments', 'farm_subscription_events', 'external_source_observations')
    `);
    expect(schemaCheck.rows.map((r) => r.table_name).sort()).toEqual([
      "billing_payments",
      "external_source_observations",
      "farm_subscription_events",
      "farm_subscriptions",
      "farms",
      "schema_migrations",
    ]);

    const subscriptionEventSecurity = await pool.query<{
      relrowsecurity: boolean;
      relforcerowsecurity: boolean;
      can_update: boolean;
      can_delete: boolean;
      can_truncate: boolean;
    }>(`
      SELECT c.relrowsecurity, c.relforcerowsecurity,
        has_table_privilege('gallinero_tenant_role', 'farm_subscription_events', 'UPDATE') AS can_update,
        has_table_privilege('gallinero_tenant_role', 'farm_subscription_events', 'DELETE') AS can_delete,
        has_table_privilege('gallinero_tenant_role', 'farm_subscription_events', 'TRUNCATE') AS can_truncate
      FROM pg_class c
      WHERE c.oid = 'farm_subscription_events'::regclass
    `);
    expect(subscriptionEventSecurity.rows[0]).toEqual({
      relrowsecurity: true,
      relforcerowsecurity: true,
      can_update: false,
      can_delete: false,
      can_truncate: false,
    });

    const subscriptionEventTriggers = await pool.query<{ tgname: string }>(`
      SELECT tgname FROM pg_trigger
      WHERE tgrelid = 'farm_subscription_events'::regclass AND NOT tgisinternal
      ORDER BY tgname
    `);
    expect(subscriptionEventTriggers.rows.map(({ tgname }) => tgname)).toEqual([
      "farm_lifecycle_write_guard",
      "farm_subscription_events_no_truncate",
      "farm_subscription_events_no_update_delete",
    ]);

    const lifecycleGuardSecurity = await pool.query<{ prosecdef: boolean }>(`
      SELECT prosecdef FROM pg_proc
      WHERE oid = 'public.guard_farm_lifecycle_write()'::regprocedure
    `);
    expect(lifecycleGuardSecurity.rows).toEqual([{ prosecdef: true }]);

    const salesCols = await pool.query<{ column_name: string }>(`
      SELECT column_name FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'chicken_sales'
        AND column_name IN ('species', 'location_id')
    `);
    expect(salesCols.rows.map((r) => r.column_name).sort()).toEqual(["location_id", "species"]);

    const memoryIndexes = await pool.query<{ indexname: string }>(`
      SELECT indexname FROM pg_indexes
      WHERE schemaname = 'public' AND tablename = 'agent_memories'
        AND indexname IN ('agent_memories_farm_user_subject_idx', 'agent_memories_user_subject_idx')
    `);
    expect(memoryIndexes.rows.map((r) => r.indexname)).toEqual([
      "agent_memories_farm_user_subject_idx",
    ]);

    const staffDocumentIndex = await pool.query<{ indexname: string }>(`
      SELECT indexname FROM pg_indexes
      WHERE schemaname = 'public' AND tablename = 'staff_profiles'
        AND indexname = 'staff_profiles_farm_document_unique_idx'
    `);
    expect(staffDocumentIndex.rows.map((r) => r.indexname)).toEqual([
      "staff_profiles_farm_document_unique_idx",
    ]);

    // Verificación de migración 0054: SELECT del rol control sobre cost_allocations y purchase_products
    const controlUsageReadExtended = await pool.query<{ table_name: string; has_select: boolean }>(`
      SELECT t.table_name,
        has_table_privilege('gallinero_control_role', t.table_name::text, 'SELECT') AS has_select
      FROM information_schema.tables t
      WHERE t.table_schema = 'public'
        AND t.table_name IN ('cost_allocations', 'purchase_products')
      ORDER BY t.table_name
    `);
    expect(controlUsageReadExtended.rows).toEqual([
      { table_name: "cost_allocations", has_select: true },
      { table_name: "purchase_products", has_select: true },
    ]);
  });

  it("expone NORMATIVE_PACK_VERSION actualizado para paquete ICA / NTC 1240", () => {
    expect(NORMATIVE_PACK_VERSION).toBe("2026.11-ICA-NTC1240");
  });
});

