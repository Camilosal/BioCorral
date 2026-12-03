import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { catalogos } from "@/db/schema";
import { getCurrentFarmId } from "@/db/tenant-context";
import type { ConceptCatalog, ConceptCustomization } from "./concept-customizations";

export function conceptCategory(catalog: ConceptCatalog) {
  return `concepto_${catalog}`;
}

export async function loadConceptCustomizations(catalog: ConceptCatalog) {
  const rows = await db.select({ id: catalogos.value, name: catalogos.customLabel, note: catalogos.description })
    .from(catalogos).where(and(eq(catalogos.category, conceptCategory(catalog)), eq(catalogos.farmId, getCurrentFarmId())));
  return Object.fromEntries(rows.flatMap((row): [string, ConceptCustomization][] =>
    row.name ? [[row.id, { name: row.name, note: row.note ?? "" }]] : []));
}
