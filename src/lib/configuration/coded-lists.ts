const CODED_LISTS = new Set(["estado_gallina", "causa_mortalidad", "tipo_sanidad"]);

export function hasFixedCatalogCodes(category: string): boolean {
  return CODED_LISTS.has(category);
}
