// scripts/apply-reference-to-farms.ts
/**
 * Propaga la curación de reference_settings a las granjas que siguen la referencia
 * (app_settings.value === previous_value) y crea las filas que nunca existieron.
 * Una granja que desvió el valor a mano no se toca. confirmed_at se conserva:
 * limpiarlo dejaría a todas las granjas en estado "review" y los guards de
 * requireConfiguredNumbers responderían 428 tras cada actualización legal.
 *
 * reference_settings se lee con el pool de control (el rol tenant solo tiene
 * SELECT); app_settings se lee y escribe dentro de runWithFarmContext porque el
 * rol de control no tiene una política amplia sobre esa tabla
 * (drizzle/0025_control_role_and_tenant_grants.sql:62-65).
 *
 * Uso: npm run db:apply-reference [-- --farm <id> --family tax|payroll|kpi --key <clave>]  (dry-run)
 *      npm run db:apply-reference -- --apply
 * `--key` se repite para curar un solo parámetro legal sin tocar el resto.
 */
import { asc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { controlDb } from "@/db/control";
import { appSettings, farms, referenceSettings } from "@/db/schema";
import { runWithFarmContext } from "@/db/tenant-context";
import { invalidateSettingsCache } from "@/lib/settings";

export interface ReferenceForPropagation {
  key: string;
  value: string;
  previousValue: string | null;
}

export function resolvePropagation(
  references: readonly ReferenceForPropagation[],
  farmRows: ReadonlyMap<string, string>,
) {
  const updates: { key: string; from: string; to: string }[] = [];
  const inserts: { key: string; to: string }[] = [];
  const deviations: { key: string; current: string; expected: string }[] = [];
  for (const ref of references) {
    if (ref.previousValue === null || ref.previousValue === ref.value) continue;
    const current = farmRows.get(ref.key);
    if (current === undefined) inserts.push({ key: ref.key, to: ref.value });
    else if (current === ref.previousValue) updates.push({ key: ref.key, from: current, to: ref.value });
    else if (current !== ref.value) deviations.push({ key: ref.key, current, expected: ref.previousValue });
  }
  return { updates, inserts, deviations };
}

export async function applyReferenceToFarms(options: {
  apply?: boolean;
  farmId?: string;
  family?: string;
  /** Acota a claves concretas (el caso de curación anual: mover solo el SMLMV). */
  keys?: readonly string[];
} = {}) {
  const refs = await controlDb
    .select({
      key: referenceSettings.key,
      value: referenceSettings.value,
      previousValue: referenceSettings.previousValue,
    })
    .from(referenceSettings)
    .orderBy(asc(referenceSettings.key));
  const only = options.keys ? new Set(options.keys) : null;
  const curated = refs.filter(
    (r) => r.previousValue !== null
      && r.previousValue !== r.value
      && (!options.family || r.key.startsWith(`${options.family}.`))
      && (!only || only.has(r.key)),
  );

  // `farms.lifecycle_state` admite 'active' | 'deletion_pending' | 'purging' | 'purged'
  // (src/db/schema.ts:134,149). Curar la referencia no debe escribir en una granja en curso de
  // borrado: reavivaría filas de app_settings de un tenant que se está purgando. Con `--farm <id>` el
  // operador manda explícitamente y ese id se respeta aunque la granja no esté active (caso de
  // recuperación puntual). El resumen final loguea `farmList.length`, que es lo que hay que revisar.
  const farmList = options.farmId
    ? [{ id: options.farmId }]
    : await controlDb
        .select({ id: farms.id })
        .from(farms)
        .where(eq(farms.lifecycleState, "active"));

  let updates = 0;
  let inserts = 0;
  let deviations = 0;

  for (const farm of farmList) {
    const plan = await runWithFarmContext(farm.id, async () => {
      const rows = curated.length === 0
        ? []
        : await db
            .select({ key: appSettings.key, value: appSettings.value })
            .from(appSettings)
            .where(inArray(appSettings.key, curated.map((r) => r.key)));
      const result = resolvePropagation(curated, new Map(rows.map((r) => [r.key, r.value])));
      if (options.apply) {
        for (const change of result.updates) {
          await db
            .update(appSettings)
            .set({ value: change.to })
            .where(eq(appSettings.key, change.key));
        }
        if (result.inserts.length > 0) {
          await db
            .insert(appSettings)
            .values(result.inserts.map((row) => ({ farmId: farm.id, key: row.key, value: row.to })))
            .onConflictDoNothing({ target: [appSettings.farmId, appSettings.key] });
        }
        invalidateSettingsCache();
      }
      return result;
    });
    updates += plan.updates.length;
    inserts += plan.inserts.length;
    deviations += plan.deviations.length;
    for (const change of plan.updates) {
      console.log(`${options.apply ? "actualiza" : "propondria"} ${farm.id} ${change.key}: ${change.from} -> ${change.to}`);
    }
    for (const row of plan.inserts) {
      console.log(`${options.apply ? "crea" : "propondria"} ${farm.id} ${row.key} = ${row.to}`);
    }
    for (const row of plan.deviations) {
      console.log(`respeta desvio ${farm.id} ${row.key}: ${row.current} (referencia anterior ${row.expected})`);
    }
  }

  return { dryRun: !options.apply, farmsScanned: farmList.length, updates, inserts, deviations };
}

const isDirectExecution = Boolean(process.argv[1] && process.argv[1].endsWith("apply-reference-to-farms.ts"));
if (isDirectExecution) {
  (async () => {
    const argv = process.argv.slice(2);
    const value = (flag: string) => {
      const index = argv.indexOf(flag);
      return index >= 0 ? argv[index + 1] : undefined;
    };
    const keys = argv
      .map((arg, index) => (arg === "--key" ? argv[index + 1] : undefined))
      .filter((k): k is string => Boolean(k));
    const result = await applyReferenceToFarms({
      apply: argv.includes("--apply"),
      farmId: value("--farm"),
      family: value("--family"),
      keys: keys.length > 0 ? keys : undefined,
    });
    console.log(
      `[db:apply-reference] ${result.dryRun ? "dry-run" : "aplicado"} — ${result.farmsScanned} granjas, ` +
      `${result.updates} actualizaciones, ${result.inserts} filas nuevas, ${result.deviations} desviaciones respetadas.`,
    );
    if (result.dryRun && result.updates + result.inserts > 0) {
      console.log("[db:apply-reference] Reejecutar con --apply para escribir.");
    }
  })().catch((err) => {
    console.error("[db:apply-reference] Fallo:", err);
    process.exit(1);
  });
}
