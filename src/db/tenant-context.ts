import { AsyncLocalStorage } from "node:async_hooks";

export const DEFAULT_FARM_ID = "00000000-0000-0000-0000-000000000001";

export function isFarmId(farmId: unknown): farmId is string {
  return typeof farmId === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(farmId);
}

interface TenantStore {
  farmId: string;
  enforceRls: boolean;
}

const globalForTenant = globalThis as typeof globalThis & {
  __iwagranjaDevelopmentFarmStorage?: AsyncLocalStorage<TenantStore>;
};

// The development pool survives route reloads and must read the same tenant context.
const farmStorage = process.env.NODE_ENV === "development"
  ? (globalForTenant.__iwagranjaDevelopmentFarmStorage ??= new AsyncLocalStorage<TenantStore>())
  : new AsyncLocalStorage<TenantStore>();

export function getCurrentFarmId(): string {
  return farmStorage.getStore()?.farmId ?? DEFAULT_FARM_ID;
}

export function hasActiveFarmContext(): boolean {
  return Boolean(farmStorage.getStore()?.enforceRls);
}

/**
 * Ejecuta una operación delimitada a una granja específica activando RLS
 * en PostgreSQL (`app.current_farm_id` + rol no-superusuario).
 */
export function runWithFarmContext<T>(farmId: string, fn: () => Promise<T>): Promise<T> {
  if (!isFarmId(farmId)) return Promise.reject(new Error("Contexto de granja inválido"));
  // Envolver en `async () => await fn()` garantiza que incluso thenables perezosos (Drizzle)
  // ejecuten su I/O antes de salir del contexto AsyncLocalStorage.
  return farmStorage.run({ farmId: farmId.toLowerCase(), enforceRls: true }, async () => await fn());
}

