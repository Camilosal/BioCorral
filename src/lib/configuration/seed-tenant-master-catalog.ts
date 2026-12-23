import { db } from "@/db";
import { appSettings, catalogos } from "@/db/schema";
import { getMasterReferenceValues } from "@/lib/settings";
import { DEFAULT_BREEDS_BY_SPECIES } from "@/lib/animal-breeds";
import { DEFAULT_FARM_ID } from "@/db/tenant-context";
import { HEN_STATUSES, buildMasterCatalogDefs } from "./list-references";
import { getFinanceExpenseSnapshot, getFinanceCapexSnapshot } from "@/lib/finance/finance-catalog-snapshot";
import { seedSpeciesReferences } from "./seed-species-references";
import { getReferenceSettingsSnapshot } from "./reference-settings-repository";

export async function seedTenantMasterCatalog(
  farmId: string,
  executor: Pick<typeof db, "insert" | "select"> = db,
) {
  // Los 216 parámetros legales viven en reference_settings; si la tabla está vacía,
  // getMasterReferenceValues() devuelve solo el vocabulario nutricional de código y el tenant
  // nacería sin ellos sin ningún síntoma (el diseño de la referencia pide que ese vacío sea visible).
  // Se avisa y se sigue: un tenant nuevo no puede quedar sin arranque por un hueco de la tabla
  // de control, y la recuperación es idempotente (npm run db:seed-reference-catalogs).
  if ((await getReferenceSettingsSnapshot()).source === "database_empty") {
    console.error(
      "[seed-tenant-master-catalog] reference_settings está vacía: no se siembran los parámetros legales. " +
      "Recuperar con npm run db:seed-reference-catalogs (dump db/seed/reference-settings-canonical.sql).",
    );
  }
  const initialSettings = Object.entries(await getMasterReferenceValues()).map(([key, value]) => ({ farmId, key, value }));
  const settings = await executor
    .insert(appSettings)
    .values(initialSettings)
    .onConflictDoNothing({ target: [appSettings.farmId, appSettings.key] })
    .returning({ key: appSettings.key });

  if (farmId !== DEFAULT_FARM_ID) {
    const expenseSnapshot = await getFinanceExpenseSnapshot({ farmId, includeInactive: true });
    const capexSnapshot = await getFinanceCapexSnapshot({ farmId, includeInactive: true });
    const lists = buildMasterCatalogDefs({
      expenses: expenseSnapshot.families,
      capex: capexSnapshot.families,
    })
      .filter((entry) => entry.category !== "etapa_crecimiento")
      .map((entry) => ({ ...entry, farmId, price: null }));
    const breeds = Object.entries(DEFAULT_BREEDS_BY_SPECIES).flatMap(([tipo, entries]) =>
      entries.map((value, sortOrder) => ({ farmId, category: "raza", tipo, value, sortOrder })),
    );
    const henStatuses = HEN_STATUSES.map((item) => ({ ...item, farmId, category: "estado_gallina" }));
    await executor.insert(catalogos).values([...lists, ...breeds, ...henStatuses]).onConflictDoNothing({
      target: [catalogos.farmId, catalogos.category, catalogos.value],
    });
  }

  return {
    settingsCreated: settings.length,
    speciesParamsAdded: await seedSpeciesReferences(farmId, executor),
  };
}
