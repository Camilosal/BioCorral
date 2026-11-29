import { AsyncLocalStorage } from "node:async_hooks";
import { config } from "dotenv";
config({ path: ".env.local" });

import { drizzle } from "drizzle-orm/node-postgres";
import { Pool, type PoolClient } from "pg";
import { getCurrentFarmId, hasActiveFarmContext } from "./tenant-context";
import { runtimePool, usesDatabaseFixture } from "./runtime-pool";

const TENANT_PATCHED = Symbol.for("gallinero.pool.tenantPatched");

type PatchedPool = Pool & { [TENANT_PATCHED]?: boolean };

function instrumentPoolForRls(targetPool: PatchedPool): PatchedPool {
  if (targetPool[TENANT_PATCHED]) return targetPool;
  targetPool[TENANT_PATCHED] = true;

  const rawConnect = targetPool.connect.bind(targetPool) as (...args: any[]) => any;
  const rawQuery = targetPool.query.bind(targetPool) as (...args: any[]) => Promise<any>;

  const applyTenantToClient = async (client: PoolClient, farmId: string) => {
    await client.query("SELECT set_config('app.current_farm_id', $1, false)", [farmId]);
    if (usesDatabaseFixture) await client.query("SET ROLE gallinero_tenant_role");

    const rawRelease = client.release.bind(client);
    let released = false;
    client.release = ((err?: Error | boolean) => {
      if (released) return;
      released = true;
      if (err) {
        rawRelease(err);
        return;
      }
      client
        .query("RESET ROLE; SELECT set_config('app.current_farm_id', '', false);")
        .then(() => rawRelease())
        .catch((resetErr) => rawRelease(resetErr));
    }) as typeof client.release;
  };

  const connectWithTenant = async (): Promise<PoolClient> => {
    if (!hasActiveFarmContext() && !usesDatabaseFixture) {
      throw new Error("La conexión de negocio requiere un contexto de granja");
    }
    const client: PoolClient = await rawConnect();
    if (!hasActiveFarmContext()) return client;

    const farmId = getCurrentFarmId();
    try {
      await applyTenantToClient(client, farmId);
    } catch (err) {
      client.release(err instanceof Error ? err : true);
      throw err;
    }
    return client;
  };

  targetPool.connect = ((cb?: any) => {
    if (typeof cb === "function") {
      void connectWithTenant().then(
        (client) => cb(undefined, client, client.release),
        (error) => cb(error),
      );
      return;
    }
    return connectWithTenant();
  }) as unknown as typeof targetPool.connect;

  targetPool.query = (async (...args: any[]) => {
    if (usesDatabaseFixture && !hasActiveFarmContext()) {
      return rawQuery(...args);
    }
    const client = await connectWithTenant();
    try {
      return await (client.query as (...qArgs: any[]) => Promise<any>)(...args);
    } finally {
      client.release();
    }
  }) as unknown as typeof targetPool.query;

  return targetPool;
}

const globalForDb = globalThis as typeof globalThis & {
  __arenaNextJsPostgresqlPool?: PatchedPool;
};

export const pool = instrumentPoolForRls(
  globalForDb.__arenaNextJsPostgresqlPool ??
  runtimePool("TENANT_DATABASE_URL", "gallinero_tenant_role", [
    "gallinero_identity_role",
    "gallinero_control_role",
    "gallinero_farm_purger",
  ]),
);

if (process.env.NODE_ENV !== "production") {
  globalForDb.__arenaNextJsPostgresqlPool = pool;
}

const rootDb = drizzle(pool);
type BusinessTransaction = Parameters<Parameters<typeof rootDb.transaction>[0]>[0];
const transactionScope = new AsyncLocalStorage<{ tx: BusinessTransaction; farmId: string | null }>();

export const db = new Proxy(rootDb, {
  get(target, property) {
    const scoped = transactionScope.getStore();
    const farmId = hasActiveFarmContext() ? getCurrentFarmId() : null;
    if (scoped && scoped.farmId !== farmId) {
      throw new Error("No se puede cambiar de granja dentro de una transacción de captura");
    }
    const client = scoped?.tx ?? target;
    const value = Reflect.get(client, property, client);
    return typeof value === "function" ? value.bind(client) : value;
  },
});

export function runInBusinessTransaction<T>(work: () => Promise<T>): Promise<T> {
  const farmId = hasActiveFarmContext() ? getCurrentFarmId() : null;
  return db.transaction((tx) => transactionScope.run({ tx, farmId }, work));
}
