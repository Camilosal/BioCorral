import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool, type PoolClient, type PoolConfig } from "pg";

let identityDb: NodePgDatabase | undefined;

function verifyIdentityRole(client: PoolClient, done: (error?: Error) => void) {
  void client.query<{ restricted: boolean }>(`
    SELECT (
      current_user = session_user
      AND NOT rolsuper AND NOT rolbypassrls AND NOT rolcreaterole AND NOT rolcreatedb
      AND pg_has_role(current_user, 'gallinero_identity_role', 'USAGE')
      AND NOT EXISTS (
        SELECT 1 FROM pg_roles forbidden
        WHERE forbidden.rolname IN ('gallinero_tenant_role', 'gallinero_control_role', 'gallinero_farm_purger')
          AND pg_has_role(current_user, forbidden.oid, 'MEMBER')
      )
      AND NOT has_table_privilege(current_user, 'public.transactions', 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE')
    ) AS restricted
    FROM pg_roles WHERE rolname = current_user
  `).then(
    ({ rows }) => done(rows[0]?.restricted ? undefined : new Error("Rol de identidad de PostgreSQL inválido")),
    () => done(new Error("No se pudo validar el rol de identidad de PostgreSQL")),
  );
}

/**
 * Credential and tenant discovery happen before tenant RLS applies.
 * Runtime identity queries use a separate, narrowly granted PostgreSQL login.
 */
export function getIdentityDb(): NodePgDatabase {
  if (identityDb) return identityDb;

  const identityUrl = process.env.IDENTITY_DATABASE_URL;
  const fixtureUrl = process.env.NODE_ENV === "test" ? process.env.DATABASE_URL : undefined;
  const connectionString = identityUrl || fixtureUrl;
  if (!connectionString) {
    throw new Error("IDENTITY_DATABASE_URL is required for identity queries");
  }

  // pg-pool invokes verify before releasing a newly acquired client to callers.
  const config: PoolConfig & { verify?: typeof verifyIdentityRole } = { connectionString };
  if (identityUrl) config.verify = verifyIdentityRole;
  identityDb = drizzle(new Pool(config));
  return identityDb;
}
