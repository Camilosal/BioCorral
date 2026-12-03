export type ConceptCatalog = "capex" | "egresos";
export type ConceptCustomization = { name: string; note: string };

export function applyConceptCustomizations<T extends { id: string; concept: string }>(
  items: readonly T[],
  customizations: Record<string, ConceptCustomization>,
): (T & { localNote?: string })[] {
  return items.map((item) => {
    const values = customizations[item.id];
    return values ? { ...item, concept: values.name, localNote: values.note } : item;
  });
}
