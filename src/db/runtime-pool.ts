import { Pool, type PoolClient, type PoolConfig } from "pg";

export const usesDatabaseFixture =
  process.env.NODE_ENV === "test" && !process.env.TENANT_DATABASE_URL;

export function runtimePool(
  variable: "TENANT_DATABASE_URL" | "CONTROL_DATABASE_URL",
  requiredRole: string,
  forbiddenRoles: string[],
): Pool {
  const configured = process.env[variable];
  const fixture = process.env.NODE_ENV === "test" ? process.env.DATABASE_URL : undefined;
  const config: PoolConfig & { verify?: (client: PoolClient, done: (error?: Error) => void) => void } = {
    connectionString: configured || fixture || "postgresql://unconfigured@127.0.0.1:1/unconfigured",
    connectionTimeoutMillis: 5000,
  };
  if (configured) {
    config.verify = (client, done) => {
      void client.query<{ allowed: boolean }>(`
        SELECT current_user = session_user
          AND NOT rolsuper AND NOT rolbypassrls AND NOT rolcreaterole AND NOT rolcreatedb
          AND pg_has_role(current_user, $1, 'USAGE')
          AND NOT EXISTS (
            SELECT 1 FROM pg_roles forbidden
            WHERE forbidden.rolname = ANY($2::text[])
              AND pg_has_role(current_user, forbidden.oid, 'MEMBER')
          ) AS allowed
        FROM pg_roles WHERE rolname = current_user
      `, [requiredRole, forbiddenRoles]).then(
        ({ rows }) => done(rows[0]?.allowed ? undefined : new Error(`Rol PostgreSQL inválido para ${variable}`)),
        () => done(new Error(`No se pudo verificar el rol PostgreSQL para ${variable}`)),
      );
    };
  }
  const pool = new Pool(config);
  if (!configured && !fixture) {
    const error = () => new Error(`${variable} es obligatorio`);
    pool.connect = ((callback?: (reason: Error) => void) => {
      if (callback) queueMicrotask(() => callback(error()));
      else return Promise.reject(error());
    }) as Pool["connect"];
  }
  return pool;
}
