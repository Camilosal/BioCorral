import { HEN_STATUSES, buildMasterCatalogDefs } from "@/lib/configuration/list-references";
import {
  getFinanceCapexSnapshot,
  getFinanceExpenseSnapshot,
  invalidateFinanceCatalogCache,
} from "@/lib/finance/finance-catalog-snapshot";
import { seedFinanceMasters } from "../../scripts/seed-finance-masters";
import { seedTenantMasterCatalog } from "@/lib/configuration/seed-tenant-master-catalog";
import path from "node:path";
import { and, eq, gte, isNull, sql } from "drizzle-orm";
import { db, pool } from "./index";
import { controlDb, controlPool } from "./control";
import { pool as maintenancePool } from "./maintenance";
import {
  appSettings,
  breedWeightStandards,
  catalogos,
  farmSubscriptions,
  farms,
  financeCapexItems,
  financeConcepts,
  manureFactors,
  vaccinationTemplates,
} from "@/db/schema";
import { DEFAULT_FARM_ID, runWithFarmContext } from "@/db/tenant-context";
import { canonicalBreedType, DEFAULT_BREEDS_BY_SPECIES } from "@/lib/animal-breeds";
import { ALL_BREED_STANDARD_DEFS, inferSpeciesForBreed } from "@/lib/breed-standards";
import { syncLegacyCatalogContacts } from "@/lib/contacts";
import { seedStarterFeedsAndPrograms, type StarterSeedSummary } from "@/lib/feeding/default-tenant-seed";
import { VACCINATION_SCHEDULE_SPECIES, VACCINATION_SCHEDULES } from "@/lib/vaccination-schedules";

export const NORMATIVE_PACK_VERSION = "2026.11-ICA-NTC1240";

/**
 * Siembra técnica obligatoria e idempotente (Capa Core).
 *
 * - Crea la granja principal por defecto (`DEFAULT_FARM_ID`) y su suscripción base si faltan.
 * - Siembra parámetros globales (referencia en BD: reference_settings) sin sobrescribir valores editados.
 * - Carga catálogos maestros multi-especie, razas, parámetros por especie, estándares de peso y vacunas.
 * - Precarga alimentos neutros (stock 0, sin proveedor), etapas y planes mixtos + factores base de gallinaza.
 *
 * Segura para ejecutar en producción o en el arranque inicial: usa `onConflictDoNothing()` y no borra datos.
 */

const BREED_SPECIES: Record<string, string> = {
  "ISA Brown": "gallina",
  "Hy-Line W-36": "gallina",
  "Hy-Line Brown": "gallina",
  "Cobb 500": "pollo",
  "Ross 308": "pollo",
  "Cuy Mejorado": "cuy",
};

/**
 * El maestro financiero es prerequisito de la Capa Core, no un paso externo: desde el
 * bloque 1 del Plan D ya no hay hoja embebida a la que caer, así que sin filas
 * `farm_id IS NULL` las listas `categoria_egreso`/`categoria_capex` nacen vacías y la
 * clasificación de los egresos demo (`src/db/seed.ts`) cae a la heurística legacy.
 *
 * Se siembra SOLO si el maestro global está vacío — mismo guard que
 * `POST /api/superadmin/conceptos-maestros/seed`, que responde 409 si ya hay filas: sobre
 * un maestro curado el dump resucitaría conceptos que la curaduría borró. Idempotente por
 * código (`ON CONFLICT DO NOTHING` en el dump) y en el pool de control, que es el único
 * que puede escribir `farm_id NULL` (RLS de 0048/0049).
 */
async function ensureFinanceMasterSeeded(): Promise<number> {
  const [expenses, capex] = await Promise.all([
    controlDb
      .select({ n: sql<number>`count(*)::int` })
      .from(financeConcepts)
      .where(isNull(financeConcepts.farmId)),
    controlDb
      .select({ n: sql<number>`count(*)::int` })
      .from(financeCapexItems)
      .where(isNull(financeCapexItems.farmId)),
  ]);
  const existing = Number(expenses[0]?.n ?? 0) + Number(capex[0]?.n ?? 0);
  if (existing > 0) return 0;

  const summary = await seedFinanceMasters(controlDb);
  // Las lecturas anteriores de este proceso pudieron cachear el maestro vacío.
  invalidateFinanceCatalogCache();
  return summary.expenses + summary.capex + summary.families;
}

async function ensureDefaultFarmAndSubscription(): Promise<void> {
  await controlDb
    .insert(farms)
    .values({
      id: DEFAULT_FARM_ID,
      slug: "default",
      name: "Granja Principal",
      deploymentMode: "dedicated",
      planCode: "COMERCIAL_MEDIANO",
    })
    .onConflictDoNothing();

  await controlDb
    .insert(farmSubscriptions)
    .values({
      farmId: DEFAULT_FARM_ID,
      planCode: "COMERCIAL_MEDIANO",
      status: "active",
      maxActiveBatches: null,
      maxUsers: 8,
    })
    .onConflictDoNothing();
}

async function ensureHenStatuses(): Promise<number> {
  const existing = await db
    .select({ value: catalogos.value })
    .from(catalogos)
    .where(and(eq(catalogos.farmId, DEFAULT_FARM_ID), eq(catalogos.category, "estado_gallina")));
  const present = new Set(existing.map((row) => row.value));
  const missing = HEN_STATUSES.filter((item) => !present.has(item.value));
  if (missing.length === 0) return 0;

  for (const item of missing) {
    await db.transaction(async (tx) => {
      await tx
        .update(catalogos)
        .set({ sortOrder: sql`${catalogos.sortOrder} + 1` })
        .where(
          and(
            eq(catalogos.farmId, DEFAULT_FARM_ID),
            eq(catalogos.category, "estado_gallina"),
            gte(catalogos.sortOrder, item.sortOrder),
          ),
        );
      await tx
        .insert(catalogos)
        .values({
          farmId: DEFAULT_FARM_ID,
          category: "estado_gallina",
          value: item.value,
          sortOrder: item.sortOrder,
        })
        .onConflictDoNothing();
    });
  }

  return missing.length;
}

/** Agrega razas por especie y clasifica las razas históricas de gallina. */
async function ensureAnimalBreeds(): Promise<{ added: number; associated: number }> {
  const rows = await db
    .select({ id: catalogos.id, value: catalogos.value, tipo: catalogos.tipo })
    .from(catalogos)
    .where(and(eq(catalogos.farmId, DEFAULT_FARM_ID), eq(catalogos.category, "raza")));
  const normalizeValue = (value: string) =>
    value.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const byValue = new Map(rows.map((row) => [normalizeValue(row.value), row]));
  let added = 0;
  let associated = 0;
  let nextOrder = rows.length;

  for (const row of rows) {
    if (row.tipo) continue;
    const species = canonicalBreedType(row.value) || "gallina";
    await db.update(catalogos).set({ tipo: species }).where(eq(catalogos.id, row.id));
    row.tipo = species;
    associated += 1;
  }

  for (const [species, breeds] of Object.entries(DEFAULT_BREEDS_BY_SPECIES)) {
    for (const value of breeds) {
      const key = normalizeValue(value);
      const existing = byValue.get(key);
      if (existing) {
        if (!existing.tipo) {
          await db.update(catalogos).set({ tipo: species }).where(eq(catalogos.id, existing.id));
          existing.tipo = species;
          associated += 1;
        }
        continue;
      }

      const [created] = await db
        .insert(catalogos)
        .values({
          farmId: DEFAULT_FARM_ID,
          category: "raza",
          value,
          tipo: species,
          sortOrder: nextOrder,
        })
        .onConflictDoNothing()
        .returning({ id: catalogos.id, value: catalogos.value, tipo: catalogos.tipo });
      if (created) {
        byValue.set(key, created);
        added += 1;
        nextOrder += 1;
      }
    }
  }
  return { added, associated };
}

async function ensureMasterCatalogs(): Promise<number> {
  let added = 0;
  // Familias del maestro desde BD; sin maestro sembrado, las dos categorías de catálogo
  // quedan vacías y el resto de listas se siembra igual (no se inventan familias).
  const expenseSnapshot = await getFinanceExpenseSnapshot({ farmId: DEFAULT_FARM_ID, includeInactive: true });
  const capexSnapshot = await getFinanceCapexSnapshot({ farmId: DEFAULT_FARM_ID, includeInactive: true });
  for (const item of buildMasterCatalogDefs({
    expenses: expenseSnapshot.families,
    capex: capexSnapshot.families,
  })) {
    const [inserted] = await db
      .insert(catalogos)
      .values({
        farmId: DEFAULT_FARM_ID,
        category: item.category,
        value: item.value,
        description: item.description ?? null,
        tipo: item.tipo ?? null,
        price: item.price ?? null,
        units: item.units ?? null,
        minWeeks: item.minWeeks ?? null,
        maxWeeks: item.maxWeeks ?? null,
        expectedEggsPerHen: item.expectedEggsPerHen ?? null,
        sortOrder: item.sortOrder,
        isActive: true,
      })
      .onConflictDoNothing()
      .returning({ id: catalogos.id });
    if (inserted) added += 1;
  }
  return added;
}

async function ensureBreedWeightStandards(): Promise<number> {
  const existingMissingSpecies = await controlDb
    .select({ id: breedWeightStandards.id, breed: breedWeightStandards.breed })
    .from(breedWeightStandards)
    .where(isNull(breedWeightStandards.species));

  for (const row of existingMissingSpecies) {
    await controlDb
      .update(breedWeightStandards)
      .set({ species: inferSpeciesForBreed(row.breed) })
      .where(eq(breedWeightStandards.id, row.id));
  }

  let added = 0;
  for (const def of ALL_BREED_STANDARD_DEFS) {
    const rows = def.points.map((p) => ({
      species: def.species,
      breed: def.breed,
      gender: def.gender,
      weekNumber: p.week,
      targetWeightG: String(p.targetG),
      minWeightG: p.minG != null ? String(p.minG) : null,
      maxWeightG: p.maxG != null ? String(p.maxG) : null,
    }));
    const inserted = await controlDb
      .insert(breedWeightStandards)
      .values(rows)
      .onConflictDoNothing()
      .returning({ id: breedWeightStandards.id });
    added += inserted.length;
  }
  return added;
}

const DEFAULT_STAGE_MANURE_FACTORS: Record<string, string> = {
  Pollito: "0.050",
  Juvenil: "0.080",
  "Pre-postura": "0.110",
  Postura: "0.130",
};

async function ensureDefaultManureFactors(): Promise<number> {
  const existingGlobals = await db
    .select({ birdGroup: manureFactors.birdGroup })
    .from(manureFactors)
    .where(and(eq(manureFactors.farmId, DEFAULT_FARM_ID), isNull(manureFactors.stageCatalogoId)));

  const globalSet = new Set(existingGlobals.map((row) => row.birdGroup));
  let added = 0;

  for (const [birdGroup, kg] of [
    ["gallo", "0.150"],
    ["lote", "0.100"],
  ] as const) {
    if (globalSet.has(birdGroup)) continue;
    const [inserted] = await db
      .insert(manureFactors)
      .values({
        farmId: DEFAULT_FARM_ID,
        stageCatalogoId: null,
        birdGroup,
        kgPerBirdPerDay: kg,
      })
      .onConflictDoNothing()
      .returning({ id: manureFactors.id });
    if (inserted) added += 1;
  }

  const baseStages = await db
    .select({ id: catalogos.id, value: catalogos.value })
    .from(catalogos)
    .where(and(eq(catalogos.farmId, DEFAULT_FARM_ID), eq(catalogos.category, "etapa_crecimiento")));

  for (const stage of baseStages) {
    const defaultKg = DEFAULT_STAGE_MANURE_FACTORS[stage.value];
    if (!defaultKg) continue;
    const [inserted] = await db
      .insert(manureFactors)
      .values({
        farmId: DEFAULT_FARM_ID,
        stageCatalogoId: stage.id,
        birdGroup: "etapa",
        kgPerBirdPerDay: defaultKg,
      })
      .onConflictDoNothing()
      .returning({ id: manureFactors.id });
    if (inserted) added += 1;
  }

  return added;
}

export interface CoreSeedOptions {
  includeStarterFeeding?: boolean;
}

export interface CoreSeedResult {
  settingsCreated: number;
  financeMasterRowsSeeded: number;
  speciesParamsAdded: number;
  vaccinationTemplatesCreated: number;
  statusesAdded: number;
  breedsAdded: number;
  breedsAssociated: number;
  masterCatalogsAdded: number;
  weightStandardsAdded: number;
  manureFactorsAdded: number;
  contactsMigrated: number;
  starterFeeding: StarterSeedSummary | null;
}

export async function runCoreSeed(options: CoreSeedOptions = {}): Promise<CoreSeedResult> {
  const includeStarterFeeding = options.includeStarterFeeding ?? true;

  await ensureDefaultFarmAndSubscription();
  // El maestro va primero: `ensureMasterCatalogs` y la clasificación de los egresos demo
  // leen el snapshot, y un snapshot cacheado vacío envenenaría el resto del seed.
  const financeMasterRowsSeeded = await ensureFinanceMasterSeeded();

  return await runWithFarmContext(DEFAULT_FARM_ID, async () => {
    const { settingsCreated, speciesParamsAdded } = await seedTenantMasterCatalog(DEFAULT_FARM_ID);

    const templateRows = Object.entries(VACCINATION_SCHEDULES).flatMap(([breed, events]) =>
      events.map((event) => ({
        species: VACCINATION_SCHEDULE_SPECIES[breed] || BREED_SPECIES[breed] || "gallina",
        breed,
        weekNumber: event.weekNumber,
        name: event.name,
        description: event.description,
        type: event.type,
        frequencyDays: event.frequencyDays,
        isActive: true,
      })),
    );

    const insertedTemplates = templateRows.length
      ? await controlDb
          .insert(vaccinationTemplates)
          .values(templateRows)
          .onConflictDoNothing()
          .returning({ id: vaccinationTemplates.id })
      : [];

    const statusesAdded = await ensureHenStatuses();
    const animalBreeds = await ensureAnimalBreeds();
    const masterCatalogsAdded = await ensureMasterCatalogs();
    const weightStandardsAdded = await ensureBreedWeightStandards();
    const manureFactorsAdded = await ensureDefaultManureFactors();
    const starterFeeding = includeStarterFeeding
      ? await seedStarterFeedsAndPrograms(DEFAULT_FARM_ID)
      : null;
    const contactsMigrated = await syncLegacyCatalogContacts();

    const normativePayload = JSON.stringify({
      version: NORMATIVE_PACK_VERSION,
      updatedAt: new Date().toISOString(),
      standards: [
        "NTC 1240",
        "ICA Res. 3650-3652/2014",
        "MADR Res. 205/2022",
        "ICA Res. 8452/2025",
        "ICA Res. 30292/2017",
      ],
    });

    await db
      .insert(appSettings)
      .values({
        farmId: DEFAULT_FARM_ID,
        key: "normative.pack_version",
        value: normativePayload,
      })
      .onConflictDoUpdate({
        target: [appSettings.farmId, appSettings.key],
        set: {
          value: normativePayload,
          updatedAt: new Date(),
        },
      });

    return {
      settingsCreated,
      financeMasterRowsSeeded,
      speciesParamsAdded,
      vaccinationTemplatesCreated: insertedTemplates.length,
      statusesAdded,
      breedsAdded: animalBreeds.added,
      breedsAssociated: animalBreeds.associated,
      masterCatalogsAdded,
      weightStandardsAdded,
      manureFactorsAdded,
      contactsMigrated,
      starterFeeding,
    };
  });
}

const isSeedCli =
  typeof process !== "undefined" &&
  Array.isArray(process.argv) &&
  path.basename(process.argv[1] || "") === "seed-config.ts";

if (isSeedCli) {
  runCoreSeed()
    .then((res) => {
      console.log(`Parámetros globales creados: ${res.settingsCreated}.`);
      console.log(`Filas del maestro financiero sembradas (0 = ya curado): ${res.financeMasterRowsSeeded}.`);
      console.log(`Parámetros por especie agregados: ${res.speciesParamsAdded}.`);
      console.log(`Plantillas de vacunación creadas: ${res.vaccinationTemplatesCreated}.`);
      console.log(`Estados de gallina agregados: ${res.statusesAdded}.`);
      console.log(`Razas agregadas: ${res.breedsAdded}, asociadas: ${res.breedsAssociated}.`);
      console.log(`Catálogos maestros agregados: ${res.masterCatalogsAdded}.`);
      console.log(`Estándares de peso agregados: ${res.weightStandardsAdded}.`);
      console.log(`Factores base de gallinaza agregados: ${res.manureFactorsAdded}.`);
      if (res.starterFeeding) {
        console.log(
          `Planes iniciales de alimentación: ${res.starterFeeding.createdFeeds} alimentos, ${res.starterFeeding.createdStages} etapas, ${res.starterFeeding.createdPrograms} programas.`,
        );
      }
      console.log(`Contactos migrados desde catálogos: ${res.contactsMigrated}.`);
      console.log(`Paquete normativo ICA/NTC: ${NORMATIVE_PACK_VERSION}.`);
    })
    .catch((error) => {
      console.error("Error sembrando configuración:", error);
      process.exitCode = 1;
    })
    .finally(async () => {
      await Promise.all([pool.end(), controlPool.end(), maintenancePool.end()]);
    });
}
