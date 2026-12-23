import { getCurrentFarmId } from "@/db/tenant-context";
import {
  buildCapexCatalogIndex,
  type CapexCatalogIndex,
  type StandardCapexFamilyMeta,
  type StandardCapexItem,
  type StandardCapexSubfamilyMeta,
} from "@/lib/finance/standard-capex-catalog";
import {
  buildExpenseCatalogIndex,
  type ExpenseCatalogIndex,
  type StandardExpenseFamilyMeta,
  type StandardExpenseItem,
} from "@/lib/finance/standard-expense-catalog";
import {
  loadCapexCatalog,
  loadExpenseCatalog,
  type LoadCatalogOptions,
} from "@/lib/finance/concepts-db";

/**
 * Único acceso a los datos del maestro financiero. Reemplaza la hoja embebida de
 * finance-master-map.ts (Plan D, bloque 1, decisión D2): si la BD está vacía la app lo
 * dice, no resuelve contra un catálogo copiado en el bundle.
 *
 * Espejo de src/lib/configuration/reference-settings-repository.ts (TTL, dedupe en vuelo,
 * invalidación que suelta la promesa en curso) con una diferencia obligatoria: la fuente
 * es por granja —maestro global + LOC de ESA granja (concepts-db.ts:139-207)—, así que la
 * clave es `farmId:includeInactive`. Una caché global mezclaría LOC de dos granjas.
 */

const CACHE_TTL_MS = 60_000;

export interface FinanceExpenseSnapshot {
  source: "database" | "database_empty";
  farmId: string;
  items: StandardExpenseItem[];
  families: StandardExpenseFamilyMeta[];
  index: ExpenseCatalogIndex;
  quickCaptureFamilyNames: string[];
}

export interface FinanceCapexSnapshot {
  source: "database" | "database_empty";
  farmId: string;
  items: StandardCapexItem[];
  families: StandardCapexFamilyMeta[];
  subfamilies: StandardCapexSubfamilyMeta[];
  index: CapexCatalogIndex;
}

export interface FinanceSnapshotOptions extends LoadCatalogOptions {
  farmId?: string;
  bypassCache?: boolean;
}

type Entry<T> = { expiresAt: number; data: T };

const expenseCache = new Map<string, Entry<FinanceExpenseSnapshot>>();
const capexCache = new Map<string, Entry<FinanceCapexSnapshot>>();
const expenseLoads = new Map<string, Promise<FinanceExpenseSnapshot>>();
const capexLoads = new Map<string, Promise<FinanceCapexSnapshot>>();

const cacheKey = (farmId: string, includeInactive: boolean) =>
  `${farmId}:${includeInactive ? "historia" : "activo"}`;

/**
 * Sin `farmId` cae todo: es el camino de la curación del maestro global
 * (POST /api/superadmin/conceptos-maestros/seed), que afecta a todas las granjas.
 * Con `farmId` solo se invalidan las claves de esa granja (escrituras LOC).
 */
export function invalidateFinanceCatalogCache(farmId?: string): void {
  const owns = (k: string) => farmId === undefined || k.startsWith(`${farmId}:`);
  for (const k of [...expenseCache.keys()]) if (owns(k)) expenseCache.delete(k);
  for (const k of [...capexCache.keys()]) if (owns(k)) capexCache.delete(k);
  // Soltar la lectura en vuelo para que al resolver no rescriba la caché invalidada.
  for (const k of [...expenseLoads.keys()]) if (owns(k)) expenseLoads.delete(k);
  for (const k of [...capexLoads.keys()]) if (owns(k)) capexLoads.delete(k);
}

// Un catálogo solo con LOC (maestro borrado o aún no sembrado) no es referencia: es
// "database_empty", y los consumidores lo muestran como tal en vez de fingir un maestro.
const sourceOf = (items: readonly { id: string }[]) =>
  items.some((item) => !item.id.startsWith("LOC-")) ? "database" : "database_empty";

async function buildExpenseSnapshot(
  farmId: string,
  options: LoadCatalogOptions,
): Promise<FinanceExpenseSnapshot> {
  const { items, families } = await loadExpenseCatalog(farmId, options);
  return {
    source: sourceOf(items),
    farmId,
    items,
    families,
    index: buildExpenseCatalogIndex({ items, families }),
    quickCaptureFamilyNames: families.filter((f) => f.isQuickCapture).map((f) => f.name),
  };
}

async function buildCapexSnapshot(
  farmId: string,
  options: LoadCatalogOptions,
): Promise<FinanceCapexSnapshot> {
  const { items, families, subfamilies } = await loadCapexCatalog(farmId, options);
  return {
    source: sourceOf(items),
    farmId,
    items,
    families,
    subfamilies,
    index: buildCapexCatalogIndex({ items, families }),
  };
}

function memoize<T>(
  cache: Map<string, Entry<T>>,
  loads: Map<string, Promise<T>>,
  key: string,
  bypassCache: boolean | undefined,
  build: () => Promise<T>,
): Promise<T> {
  if (!bypassCache) {
    const hit = cache.get(key);
    if (hit && hit.expiresAt > Date.now()) return Promise.resolve(hit.data);
  }
  // `bypassCache` salta los datos pero puede reutilizar lo que ya está en vuelo: dos
  // lecturas simultáneas no deben abrir dos consultas (mismo matiz que loadStoredSettings).
  const pending = loads.get(key);
  if (pending) return pending;

  const request = build();
  loads.set(key, request);
  return request.then(
    (data) => {
      // Si una invalidación ocurrió mientras esto leía, no rescribimos la caché.
      if (loads.get(key) === request) cache.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, data });
      return data;
    },
    (err) => {
      // El error de BD propaga y no se cachea: la siguiente lectura reintenta.
      if (loads.get(key) === request) {
        loads.delete(key);
        cache.delete(key);
      }
      throw err;
    },
  ).finally(() => {
    if (loads.get(key) === request) loads.delete(key);
  });
}

export function getFinanceExpenseSnapshot(
  options: FinanceSnapshotOptions = {},
): Promise<FinanceExpenseSnapshot> {
  const farmId = options.farmId ?? getCurrentFarmId();
  const includeInactive = options.includeInactive === true;
  return memoize(expenseCache, expenseLoads, cacheKey(farmId, includeInactive), options.bypassCache, () =>
    buildExpenseSnapshot(farmId, { includeInactive }),
  );
}

export function getFinanceCapexSnapshot(
  options: FinanceSnapshotOptions = {},
): Promise<FinanceCapexSnapshot> {
  const farmId = options.farmId ?? getCurrentFarmId();
  const includeInactive = options.includeInactive === true;
  return memoize(capexCache, capexLoads, cacheKey(farmId, includeInactive), options.bypassCache, () =>
    buildCapexSnapshot(farmId, { includeInactive }),
  );
}
