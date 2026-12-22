import { db } from "@/db";
import { appSettings, catalogos } from "@/db/schema";
import { getMasterReferenceValues } from "@/lib/settings";
import { DEFAULT_BREEDS_BY_SPECIES } from "@/lib/animal-breeds";
import { DEFAULT_FARM_ID } from "@/db/tenant-context";
import { HEN_STATUSES, MASTER_CATALOG_DEFS } from "./list-references";
import { seedSpeciesReferences } from "./seed-species-references";

export async function seedTenantMasterCatalog(
  farmId: string,
  executor: Pick<typeof db, "insert" | "select"> = db,
) {
  const initialSettings = Object.entries(await getMasterReferenceValues()).map(([key, value]) => ({ farmId, key, value }));
  const settings = await executor
    .insert(appSettings)
    .values(initialSettings)
    .onConflictDoNothing({ target: [appSettings.farmId, appSettings.key] })
    .returning({ key: appSettings.key });

  if (farmId !== DEFAULT_FARM_ID) {
    const lists = MASTER_CATALOG_DEFS.filter((entry) => entry.category !== "etapa_crecimiento")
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
