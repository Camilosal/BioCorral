// scripts/apply-reference-to-farms.ts
/**
 * Propaga la curación de reference_settings a las granjas que siguen la referencia
 * (app_settings.value === previous_value) y crea las filas que nunca existieron.
 * Una granja que desvió el valor a mano no se toca. confirmed_at se conserva:
 * limpiarlo dejaría a todas las granjas en estado "review" y los guards de
 * requireConfiguredNumbers responderían 428 tras cada actualización legal.
 *
 * reference_settings se lee con el pool de control: el rol tenant tiene SELECT y el
 * INSERT/UPDATE/DELETE revocado por drizzle/0056_reference_settings.sql:43 (los permisos por
 * defecto de drizzle/0001:169 le habían dado ALL al crearse la tabla), así que la curación
 * escribe solo con el rol de control; app_settings se lee y escribe dentro de
 * runWithFarmContext porque el rol de control no tiene una política amplia sobre esa tabla
 * (drizzle/0025_control_role_and_tenant_grants.sql:62-65).
 *
 * Este es el único script del plan que escribe filas de otros tenants en bucle, así que
 * acota su alcance de tres formas además de la RLS: cada granja se escribe dentro de una
 * transacción propia (un fallo no la deja a medias), el bucle continúa tras una granja que
 * falla y el resumen cuenta las falladas (el CLI sale con código 1 si hay alguna), y
 * `--farm` tiene que corresponder a una granja que exista en `farms`.
 *
 * Uso: npm run db:apply-reference [-- --farm <id> --family <prefijo> --key <clave>]  (dry-run)
 *      npm run db:apply-reference -- --apply
 * `--key` se repite para curar un solo parámetro legal sin tocar el resto.
 * `--family` es un PREFIJO de clave (`<familia>.`), no una lista cerrada: 0056 siembra 21
 * familias (alerts … valuation) y cualquier prefijo adicional es válido.
 */
import { and, asc, eq, inArray } from "drizzle-orm";
import { db, runInBusinessTransaction } from "@/db";
import { controlDb } from "@/db/control";
import { appSettings, farms, referenceSettings } from "@/db/schema";
import { runWithFarmContext } from "@/db/tenant-context";
import { invalidateSettingsCache } from "@/lib/settings";

export interface ReferenceForPropagation {
  key: string;
  value: string;
  previousValue: string | null;
}

/**
 * Analiza los argumentos del CLI. Falla en lugar de ignorar: un flag sin valor o mal escrito
 * convertía el alcance pedido (`--farm <id>`, `--family <prefijo>`) en un barrido silencioso de
 * todas las granjas activas, que es justo lo que este script no puede hacer por accidente.
 */
export function parseArgs(argv: readonly string[]): {
  apply: boolean;
  farmId?: string;
  family?: string;
  keys: string[];
} {
  const valued = new Set(["--farm", "--family", "--key"]);
  const allowed = new Set(["--apply", ...valued]);
  const out: { apply: boolean; farmId?: string; family?: string; keys: string[] } = { apply: false, keys: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i];
    if (!flag.startsWith("--")) throw new Error(`Argumento suelto no reconocido: ${flag}`);
    if (!allowed.has(flag)) throw new Error(`Flag no reconocido: ${flag}`);
    if (flag === "--apply") {
      out.apply = true;
      continue;
    }
    const value = argv[i + 1];
    if (!value || value.startsWith("--")) throw new Error(`${flag} necesita un valor.`);
    if (flag === "--key") out.keys.push(value);
    else {
      const key = flag === "--farm" ? "farmId" : "family";
      if (out[key] !== undefined) throw new Error(`${flag} se repite.`);
      out[key] = value;
    }
    i += 1;
  }
  return out;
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
  // recuperación puntual), pero se avisa: el guard `farm_lifecycle_write_guard`
  // (drizzle/0036_farm_lifecycle.sql:179) rechaza las escrituras fuera de 'active', así que el
  // aviso anticipa por qué esa granja va a aparecer como fallada en el resumen.
  let farmList: { id: string }[];
  if (options.farmId) {
    // runWithFarmContext valida solo el FORMATO del UUID (src/db/tenant-context.ts:37) y
    // app_settings no tiene FK a farms: un id mal escrito entraría al bucle como un tenant que no
    // existe y el único síntoma sería un "Failed query" del driver a mitad del recorrido.
    const requested = await controlDb
      .select({ id: farms.id, lifecycleState: farms.lifecycleState })
      .from(farms)
      .where(eq(farms.id, options.farmId));
    if (requested.length === 0) {
      throw new Error(
        `La granja ${options.farmId} no existe. Corre el script sin --farm para propagar a todas las activas.`,
      );
    }
    if (requested[0].lifecycleState !== "active") {
      console.warn(
        `aviso: la granja ${requested[0].id} está en lifecycle_state=${requested[0].lifecycleState}, ` +
        "no 'active'; --farm es explícito así que se intenta igualmente, pero con `--apply` el trigger " +
        "farm_lifecycle_write_guard (drizzle/0036_farm_lifecycle.sql:158) rechazará la escritura y " +
        "la granja aparece como fallada. En dry-run no se escribe nada, así que el plan se imprime igual.",
      );
    }
    farmList = requested.map(({ id }) => ({ id }));
  } else {
    farmList = await controlDb
      .select({ id: farms.id })
      .from(farms)
      .where(eq(farms.lifecycleState, "active"));
  }

  const leerPlan = async () => {
    const rows = curated.length === 0
      ? []
      : await db
          .select({ key: appSettings.key, value: appSettings.value })
          .from(appSettings)
          .where(inArray(appSettings.key, curated.map((r) => r.key)));
    return resolvePropagation(curated, new Map(rows.map((r) => [r.key, r.value])));
  };

  let updates = 0;
  let inserts = 0;
  let deviations = 0;
  let failed = 0;

  for (const farm of farmList) {
    try {
      // El try/catch va POR GRANJA: un fallo en una no puede abortar el resto de la flota ni
      // quedarse sin resumen. El dry-run solo lee, así que no abre transacción.
      const plan = await runWithFarmContext(farm.id, async () => {
        if (!options.apply) return leerPlan();
        const changes = await runInBusinessTransaction(async () => {
          const result = await leerPlan();
          for (const change of result.updates) {
            await db
              .update(appSettings)
              .set({ value: change.to })
              // La RLS de app_settings ya falla cerrada hoy: la política vigente compara
              // farm_id = NULLIF(current_setting('app.current_farm_id', true),'')::uuid, sin el
              // COALESCE a la granja 0001 con el que nació (drizzle/0001:130 frente a
              // drizzle/0023:6,14), así que sin GUC de granja no actualiza ni una fila. El
              // predicado no es redundancia sino segunda capa: gallinero_tenant_role conserva ALL
              // PRIVILEGES sobre app_settings (drizzle/0001:167; el REVOKE de 0056 solo alcanzó a
              // reference_settings), de modo que la aislación de este
              // UPDATE descansa hoy en una sola condición. Con el predicado de granja, una
              // política mal aplicada ya no alcanza para reescribir el `key` en todas las granjas.
              .where(and(eq(appSettings.farmId, farm.id), eq(appSettings.key, change.key)));
          }
          if (result.inserts.length > 0) {
            await db
              .insert(appSettings)
              .values(result.inserts.map((row) => ({ farmId: farm.id, key: row.key, value: row.to })))
              .onConflictDoNothing({ target: [appSettings.farmId, appSettings.key] });
          }
          return result;
        });
        // Después del COMMIT y DENTRO del contexto de la granja. `invalidateSettingsCache()` borra
        // únicamente la clave de `getCurrentFarmId()` (src/lib/settings.ts:1680-1684), así que
        // llamada fuera de este `runWithFarmContext` limpiaba la caché de DEFAULT_FARM_ID y dejaba
        // vigente el valor viejo de la granja recién escrita. Sigue post-commit: invalidar antes del
        // COMMIT permitiría que una lectura concurrente recargue el valor viejo —su snapshot todavía
        // no ve los UPDATE— y lo vuelva a cachear.
        invalidateSettingsCache();
        return changes;
      });
      // Alcance real de esa invalidación: la caché de settings vive EN EL PROCESO y dura
      // CACHE_TTL_MS = 30 s (src/lib/settings.ts:1548). Este script corre en el contenedor del cron,
      // no en el del servidor web, así que limpiar aquí NO toca la caché del servidor: una petición
      // ya en curso puede servir el valor viejo hasta que venza la TTL o se reinicie el proceso.
      // El script tampoco es transaccional entre granjas: cada granja confirma la suya y el bucle
      // sigue tras un fallo, de modo que la flota puede quedar parcialmente curada (se cuenta en
      // `failed` y el proceso sale con código 1).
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
    } catch (err) {
      failed += 1;
      console.error(`fallo ${farm.id}:`, err instanceof Error ? err.message : err);
    }
  }

  return {
    dryRun: !options.apply,
    farmsScanned: farmList.length,
    updates,
    inserts,
    deviations,
    failed,
  };
}

const isDirectExecution = Boolean(process.argv[1] && process.argv[1].endsWith("apply-reference-to-farms.ts"));
if (isDirectExecution) {
  (async () => {
    const args = parseArgs(process.argv.slice(2));
    const result = await applyReferenceToFarms({
      apply: args.apply,
      farmId: args.farmId,
      family: args.family,
      keys: args.keys.length > 0 ? args.keys : undefined,
    });
    console.log(
      `[db:apply-reference] ${result.dryRun ? "dry-run" : "aplicado"} — ${result.farmsScanned} granjas, ` +
      `${result.updates} actualizaciones, ${result.inserts} filas nuevas, ` +
      `${result.deviations} desviaciones respetadas, ${result.failed} granjas con fallo.`,
    );
    if (result.dryRun && result.updates + result.inserts > 0) {
      console.log("[db:apply-reference] Reejecutar con --apply para escribir.");
    }
    // Un cron o un operador tiene que enterarse de que la flota quedó a medias.
    if (result.failed > 0) process.exit(1);
  })().catch((err) => {
    console.error("[db:apply-reference] Fallo:", err);
    process.exit(1);
  });
}
