/**
 * Carga one-off del maestro global de alimentos (el CSV está congelado: solo vale el primer arranque):
 *   docs/Catalogos/Catalogo Alimentos.csv (latin-1 con bytes cp1252 en el rango C1
 *   — ver src/lib/feeding/feed-master-csv.ts; 1 header + 126 filas, 41 columnas)
 *   → tabla de control public.feed_master_items (sin farm_id, dato de referencia global).
 *
 * Aborta si la tabla ya tiene filas: desde B0 la curaduría vive en la tabla y se edita en
 * /configuracion/maestro-alimentos, así que recargar sobre una tabla curada borraría la historia escrita
 * por la pantalla. El `ON CONFLICT (id) DO NOTHING` con RETURNING id sigue contando inserts reales e
 * imprime { inserted, skipped } para el caso legítimo restante: la tabla vacía.
 *
 * Mapeo CSV → feed_master_items: ID→id, Grupo→group,
 * Ingrediente específico→name, Especie / nombre botánico→botanicalName,
 * Parte / presentación→presentation, Origen→origin, Estado sanitario→sanitaryStatus,
 * Preparación / validación→preparation, MS %→dryMatterPct, PB % MS→crudeProteinDmPct,
 * EM kcal/kg MS→energyKcalKgDm, Ca % MS→calciumDmPct, Lis dig % MS→lysineDigDmPct,
 * Met+Cys dig % MS→metCysDigDmPct, P disp % MS→availablePhosphorusDmPct,
 * P total % MS→totalPhosphorusDmPct, Grasa % MS→fatDmPct,
 * Fibra bruta % MS→crudeFiberDmPct, Calidad de evidencia→evidenceQuality,
 * Riesgos / condiciones→risks, URL fuente→sourceUrl,
 * Notas de composición→compositionNotes, Prioridad→priority, Base→baseLabel,
 * Fracción→fraction, Estado→state,
 * Rol→rowRole, Nota de estado→stateNote, Fecha consulta→compositionReviewedAt,
 * Rango publicado→publishedRange, Veredicto por campo→fieldVerdict,
 * Fuente por campo→fieldSources.
 *
 * Columnas del CSV SIN columna en el maestro (se descartan igual que
 * RawStandardFeedEntry las descarta hoy): Costo caja COP/kg tal cual,
 * Costo no caja COP/kg tal cual, Costo económico COP/kg MS,
 * Campos críticos informados, Campos críticos faltantes,
 * Validación técnica del lote, Fecha revisión, Nota de productor.
 *
 * Enriquecimiento persistido (defaultCategory/defaultFeedType,
 * targetSpeciesJson/regionalNamesJson/description/imageUrl) usa las mismas
 * inferencias de los builders puros: inferDefaultCategory/inferDefaultFeedType
 * (exportadas en standard-feed-catalog.ts) + resolveStandardFeedEnrichment.
 *
 * Anchos varchar verificados contra los datos reales del CSV (máximos: grupo 26,
 * nombre 49, botánico 32, presentación 39, origen 8, estado sanitario 11,
 * formulación 11, prioridad 5; rol 10, fracción 9, estado 12,
 * base se mide en la oleada D1 antes de fijar 120) — sin excedencias frente a la migración 0055.
 *
 * Uso (BD de test, NUNCA el_gallinero):
 *   export DATABASE_URL=$(grep '^DATABASE_URL=' .env.local | cut -d= -f2- | sed 's|/el_gallinero$|/el_gallinero_test|')
 *   NODE_ENV=test npx tsx scripts/load-feed-master-csv.ts
 * (NODE_ENV=test hace que controlPool caiga al fixture DATABASE_URL — sin exportar
 * CONTROL_DATABASE_URL, refutado en Plan A por rol superuser.)
 */
import { config as loadEnv } from "dotenv";
loadEnv({ path: ".env.local" });
loadEnv();

import fs from "node:fs";
import path from "node:path";
import { count } from "drizzle-orm";
import { controlPool, controlDb } from "@/db/control";
import { feedMasterItems } from "@/db/schema";
import {
  inferDefaultCategory,
  inferDefaultFeedType,
  resolveStandardFeedEnrichment,
} from "@/lib/feeding/standard-feed-catalog";
import {
  assertCsvShape,
  decodeCsvBuffer,
  parseCsv,
} from "@/lib/feeding/feed-master-csv";
import {
  FEED_FRACTION_VALUES, FEED_ROW_ROLE_VALUES, FEED_SANITARY_VALUES, FEED_STATE_VALUES,
  type FeedRowRole, type FeedSanitaryValue,
} from "@/lib/feeding/feed-master-vocab";

const CSV_PATH = path.resolve(process.cwd(), "docs/Catalogos/Catalogo Alimentos.csv");
const EXPECTED_ROW_COUNT = 126;

// Los vocabularios de Rol / Fracción / Estado / Estado sanitario no se repiten aquí: viven en
// src/lib/feeding/feed-master-vocab.ts, la misma fuente que consulta el cargador del CSV, el
// instrumento de curación y, desde B0, la ruta de escritura de la pantalla.
type RowRoleValue = FeedRowRole;
type SanitaryStatusValue = FeedSanitaryValue;
const SANITARY_VALUES: readonly SanitaryStatusValue[] = FEED_SANITARY_VALUES;

/** Forma CSV cruda mapeada (estructuralmente compatible con RawStandardFeedEntry). */
interface CsvFeedEntry {
  id: string;
  group: string;
  name: string;
  botanicalName: string | null;
  presentation: string | null;
  origin: string;
  sanitaryStatus: SanitaryStatusValue;
  preparation: string | null;
  dryMatterPct: number | null;
  crudeProteinDmPct: number | null;
  energyKcalKgDm: number | null;
  calciumDmPct: number | null;
  lysineDigDmPct: number | null;
  metCysDigDmPct: number | null;
  availablePhosphorusDmPct: number | null;
  totalPhosphorusDmPct: number | null;
  fatDmPct: number | null;
  crudeFiberDmPct: number | null;
  /** El CSV congelado (2026-12-25) no trae columna de tope de uso: los topes se curaron
   *  después directo en la tabla por drizzle/0062, así que el loader siempre escribe null. */
  maxInclusionPct: null;
  evidenceQuality: string | null;
  risks: string | null;
  sourceUrl: string | null;
  compositionNotes: string | null;
  priority: string | null;
  baseLabel: string | null;
  fraction: string | null;
  state: string | null;
  rowRole: RowRoleValue;
  stateNote: string | null;
  compositionReviewedAt: string | null;
  publishedRange: string | null;
  fieldVerdict: string | null;
  fieldSources: Record<string, string> | null;
}

function textOrNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/** Los números del CSV usan coma decimal ("86,30"): vacío → null, coma → punto. */
function numberOrNull(value: string): number | null {
  const trimmed = value.trim();
  if (trimmed.length === 0) return null;
  const parsed = Number(trimmed.replace(",", "."));
  if (!Number.isFinite(parsed)) {
    throw new Error(`Valor numérico no reconocido en el CSV: "${value}"`);
  }
  return parsed;
}

/** Fecha de consulta en ISO (YYYY-MM-DD): vacío → null. La BD la guarda como date. */
export function dateOrNull(value: string, fila: number): string | null {
  const trimmed = value.trim();
  if (trimmed.length === 0) return null;
  const partes = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!partes) {
    throw new Error(`Fecha de consulta fuera de formato ISO en la fila ${fila} del CSV: "${value}"`);
  }
  // El regex solo fija la forma: "2026-13-45" lo pasa y Postgres lo rechaza al
  // insertar, que es más tarde y sin número de fila. Aquí se corta el rango
  // declarado (mes 1-12, día 1-31); el largo real de cada mes lo sigue validando
  // Postgres, que para eso tiene el tipo date.
  const [, , mes, dia] = partes;
  const mesNumero = Number(mes);
  const diaNumero = Number(dia);
  if (mesNumero < 1 || mesNumero > 12 || diaNumero < 1 || diaNumero > 31) {
    throw new Error(`Fecha de consulta con mes o día fuera de rango en la fila ${fila} del CSV: "${value}"`);
  }
  return trimmed;
}

/** {"energy": "feedtables.com/content/maize (INRAE/CIRAD-AFZ)"} → objeto; vacío → null. */
export function fieldSourcesOrNull(value: string): Record<string, string> | null {
  const trimmed = value.trim();
  if (trimmed.length === 0) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    throw new Error(`"Fuente por campo" no es JSON válido en el CSV: "${value}"`);
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new Error(`"Fuente por campo" debe ser un objeto JSON de campo → fuente: "${value}"`);
  }
  for (const [campo, fuente] of Object.entries(parsed as Record<string, unknown>)) {
    if (typeof fuente !== "string" || fuente.trim().length === 0) {
      throw new Error(`La fuente del campo "${campo}" debe ser texto no vacío: "${value}"`);
    }
  }
  return parsed as Record<string, string>;
}

/**
 * Los tres vocabularios cerrados de la curación (Rol, Fracción, Estado) sobre las
 * celdas ya recortadas de una fila. Vive exportado para que el rechazo se pruebe
 * directo: hasta ahora las tres validaciones solo se ejercitaban por el camino
 * feliz de la carga, y un valor imposible llegaba a `undefined` en vez de a un
 * error con número de fila. Nombres y números de línea son los que estaban.
 */
export function assertCuratedVocabularios(
  fila: number,
  celdas: { rowRole: string; fraction: string | null; state: string | null },
): { rowRole: RowRoleValue; fraction: string | null; state: string | null } {
  const { rowRole, fraction, state } = celdas;
  // Las listas son tuplas literales para que el tipo del dominio se derive de ellas;
  // para preguntar membresía contra un string crudo del CSV se miran como readonly
  // string[], que es lo que son en runtime.
  const roles: readonly string[] = FEED_ROW_ROLE_VALUES;
  const fracciones: readonly string[] = FEED_FRACTION_VALUES;
  const estados: readonly string[] = FEED_STATE_VALUES;
  if (!roles.includes(rowRole)) {
    throw new Error(`Rol de fila inválido en fila ${fila}: "${rowRole}"`);
  }
  if (fraction !== null && !fracciones.includes(fraction)) {
    throw new Error(`Fracción fuera del vocabulario cerrado en fila ${fila}: "${fraction}"`);
  }
  if (state !== null && !estados.includes(state)) {
    throw new Error(`Estado fuera del vocabulario cerrado en fila ${fila}: "${state}"`);
  }
  return { rowRole: rowRole as RowRoleValue, fraction, state };
}

function buildEntries(): CsvFeedEntry[] {
  // Decodificar, verificar la forma y solo entonces parsear: sin el guard, una
  // fila corta o de más hace que `parseCsv` devuelva filas incompletas y el
  // primer error sea «Cannot read properties of undefined» sin número de fila.
  const texto = decodeCsvBuffer(fs.readFileSync(CSV_PATH));
  assertCsvShape(texto, EXPECTED_ROW_COUNT);
  const rows = parseCsv(texto);
  const header = rows[0];
  const index = (label: string): number => {
    const idx = header.indexOf(label);
    if (idx < 0) throw new Error(`Columna esperada ausente en el header del CSV: "${label}"`);
    return idx;
  };
  const col = {
    id: index("ID"),
    group: index("Grupo"),
    name: index("Ingrediente específico"),
    botanicalName: index("Especie / nombre botánico"),
    presentation: index("Parte / presentación"),
    origin: index("Origen"),
    sanitaryStatus: index("Estado sanitario"),
    preparation: index("Preparación / validación"),
    dryMatterPct: index("MS %"),
    crudeProteinDmPct: index("PB % MS"),
    energyKcalKgDm: index("EM kcal/kg MS"),
    calciumDmPct: index("Ca % MS"),
    lysineDigDmPct: index("Lis dig % MS"),
    metCysDigDmPct: index("Met+Cys dig % MS"),
    availablePhosphorusDmPct: index("P disp % MS"),
    totalPhosphorusDmPct: index("P total % MS"),
    fatDmPct: index("Grasa % MS"),
    crudeFiberDmPct: index("Fibra bruta % MS"),
    maxInclusionPct: null,
    evidenceQuality: index("Calidad de evidencia"),
    risks: index("Riesgos / condiciones"),
    sourceUrl: index("URL fuente"),
    compositionNotes: index("Notas de composición"),
    priority: index("Prioridad"),
    baseLabel: index("Base"),
    fraction: index("Fracción"),
    state: index("Estado"),
    rowRole: index("Rol"),
    stateNote: index("Nota de estado"),
    compositionReviewedAt: index("Fecha consulta"),
    publishedRange: index("Rango publicado"),
    fieldVerdict: index("Veredicto por campo"),
    fieldSources: index("Fuente por campo"),
  };

  const entries: CsvFeedEntry[] = rows.slice(1).map((row, rowNumber) => {
    const fila = rowNumber + 2;
    const sanitaryStatus = row[col.sanitaryStatus]?.trim();
    if (!SANITARY_VALUES.includes(sanitaryStatus as SanitaryStatusValue)) {
      throw new Error(
        `Estado sanitario inválido en fila ${fila}: "${sanitaryStatus}"`,
      );
    }
    const { rowRole, fraction, state } = assertCuratedVocabularios(fila, {
      rowRole: row[col.rowRole]?.trim() ?? "",
      fraction: textOrNull(row[col.fraction]),
      state: textOrNull(row[col.state]),
    });
    return {
      id: row[col.id].trim(),
      group: row[col.group].trim(),
      name: row[col.name].trim(),
      botanicalName: textOrNull(row[col.botanicalName]),
      presentation: textOrNull(row[col.presentation]),
      origin: row[col.origin].trim(),
      sanitaryStatus: sanitaryStatus as SanitaryStatusValue,
      preparation: textOrNull(row[col.preparation]),
      dryMatterPct: numberOrNull(row[col.dryMatterPct]),
      crudeProteinDmPct: numberOrNull(row[col.crudeProteinDmPct]),
      energyKcalKgDm: numberOrNull(row[col.energyKcalKgDm]),
      calciumDmPct: numberOrNull(row[col.calciumDmPct]),
      lysineDigDmPct: numberOrNull(row[col.lysineDigDmPct]),
      metCysDigDmPct: numberOrNull(row[col.metCysDigDmPct]),
      availablePhosphorusDmPct: numberOrNull(row[col.availablePhosphorusDmPct]),
      totalPhosphorusDmPct: numberOrNull(row[col.totalPhosphorusDmPct]),
      fatDmPct: numberOrNull(row[col.fatDmPct]),
      crudeFiberDmPct: numberOrNull(row[col.crudeFiberDmPct]),
    maxInclusionPct: null,
      evidenceQuality: textOrNull(row[col.evidenceQuality]),
      risks: textOrNull(row[col.risks]),
      sourceUrl: textOrNull(row[col.sourceUrl]),
      compositionNotes: textOrNull(row[col.compositionNotes]),
      priority: textOrNull(row[col.priority]),
      baseLabel: textOrNull(row[col.baseLabel]),
      fraction: fraction,
      state: state,
      rowRole: rowRole as RowRoleValue,
      stateNote: textOrNull(row[col.stateNote]),
      compositionReviewedAt: dateOrNull(row[col.compositionReviewedAt], fila),
      publishedRange: textOrNull(row[col.publishedRange]),
      fieldVerdict: textOrNull(row[col.fieldVerdict]),
      fieldSources: fieldSourcesOrNull(row[col.fieldSources]),
    };
  });

  for (const entry of entries) {
    if (!/^IG-[0-9]{3}$/.test(entry.id)) {
      throw new Error(`ID fuera del formato IG-### : "${entry.id}"`);
    }
  }
  return entries;
}

// El CSV es semilla congelada de un solo arranque, no el instrumento de curación: desde B0 la curaduría vive
// en public.feed_master_items y se edita en /configuracion/maestro-alimentos.
async function main(): Promise<{ inserted: number; skipped: number }> {
  const entries = buildEntries();
  if (entries.length !== EXPECTED_ROW_COUNT) {
    throw new Error(
      `El CSV debe tener ${EXPECTED_ROW_COUNT} filas de datos; se parsearon ${entries.length}.`,
    );
  }

  // El CSV está congelado: es la semilla del primer arranque, no el instrumento de curación. Desde B0 la
  // curaduría vive en la tabla y se edita en /configuracion/maestro-alimentos. Recargar sobre una tabla curada
  // borraría la historia que la pantalla escribió, así que el cargador se niega.
  const [{ n: filas }] = await controlDb.select({ n: count() }).from(feedMasterItems);
  if (filas > 0) {
    throw new Error(
      `El maestro de alimentos ya tiene ${filas} filas en la base de datos. ` +
      `El CSV es semilla congelada de un solo arranque; para curar, usa /configuracion/maestro-alimentos.`,
    );
  }

  const now = new Date();
  const rows = entries.map((entry) => {
    const defaultFeedType = inferDefaultFeedType(entry);
    const enrichment = resolveStandardFeedEnrichment({
      id: entry.id,
      group: entry.group,
      name: entry.name,
      botanicalName: entry.botanicalName,
      presentation: entry.presentation,
      origin: entry.origin,
      sanitaryStatus: entry.sanitaryStatus,
      preparation: entry.preparation,
      risks: entry.risks,
      compositionNotes: entry.compositionNotes,
      defaultFeedType,
    });
    return {
      id: entry.id,
      group: entry.group,
      name: entry.name,
      botanicalName: entry.botanicalName,
      presentation: entry.presentation,
      origin: entry.origin,
      sanitaryStatus: entry.sanitaryStatus,
      preparation: entry.preparation,
      dryMatterPct: entry.dryMatterPct !== null ? String(entry.dryMatterPct) : null,
      crudeProteinDmPct: entry.crudeProteinDmPct !== null ? String(entry.crudeProteinDmPct) : null,
      energyKcalKgDm: entry.energyKcalKgDm !== null ? String(entry.energyKcalKgDm) : null,
      calciumDmPct: entry.calciumDmPct !== null ? String(entry.calciumDmPct) : null,
      lysineDigDmPct: entry.lysineDigDmPct !== null ? String(entry.lysineDigDmPct) : null,
      metCysDigDmPct: entry.metCysDigDmPct !== null ? String(entry.metCysDigDmPct) : null,
      availablePhosphorusDmPct:
        entry.availablePhosphorusDmPct !== null ? String(entry.availablePhosphorusDmPct) : null,
      totalPhosphorusDmPct:
        entry.totalPhosphorusDmPct !== null ? String(entry.totalPhosphorusDmPct) : null,
      fatDmPct: entry.fatDmPct !== null ? String(entry.fatDmPct) : null,
      crudeFiberDmPct: entry.crudeFiberDmPct !== null ? String(entry.crudeFiberDmPct) : null,
      evidenceQuality: entry.evidenceQuality,
      risks: entry.risks,
      sourceUrl: entry.sourceUrl,
      compositionNotes: entry.compositionNotes,
      priority: entry.priority,
      baseLabel: entry.baseLabel,
      fraction: entry.fraction,
      state: entry.state,
      rowRole: entry.rowRole,
      stateNote: entry.stateNote,
      compositionReviewedAt: entry.compositionReviewedAt,
      publishedRange: entry.publishedRange,
      fieldVerdict: entry.fieldVerdict,
      fieldSources: entry.fieldSources,
      defaultCategory: inferDefaultCategory(entry),
      defaultFeedType,
      targetSpeciesJson: enrichment.targetSpecies,
      regionalNamesJson: enrichment.regionalNames,
      description: enrichment.description,
      imageUrl: enrichment.imageUrl,
      status: "published",
      syncedAt: now,
    };
  });

  const inserted = await controlDb
    .insert(feedMasterItems)
    .values(rows)
    .onConflictDoNothing({ target: feedMasterItems.id })
    .returning({ id: feedMasterItems.id });

  return { inserted: inserted.length, skipped: rows.length - inserted.length };
}

const isDirectExecution = Boolean(
  process.argv[1] && process.argv[1].endsWith("load-feed-master-csv.ts"),
);
if (isDirectExecution) {
  const databaseUrl = process.env.DATABASE_URL ?? "";
  if (databaseUrl.endsWith("/el_gallinero")) {
    console.error("[load-feed-master-csv] DATABASE_URL apunta a el_gallinero (producción). Abortado.");
    process.exit(1);
  }
  main()
    .then((result) => {
      console.log(JSON.stringify(result));
      process.exit(0);
    })
    .catch((err) => {
      console.error("[load-feed-master-csv] Fallo:", err instanceof Error ? err.message : err);
      process.exit(1);
    })
    .finally(async () => {
      await controlPool.end().catch(() => undefined);
    });
}
