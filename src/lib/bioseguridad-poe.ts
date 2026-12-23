/**
 * Ítems del chequeo POE de Granja Avícola Biosegura (Res. ICA 3651/3652).
 * Fuente compartida entre la pantalla de Bioseguridad y el descargable imprimible:
 * las claves se persisten en biosecurity_logs.checklist_items, no se renombran.
 */
export interface PoeItem {
  key: string;
  label: string;
}

export const POE_ITEMS: readonly PoeItem[] = [
  { key: "pediluvio_activo", label: "Pediluvio / arco sanitario con solución vigente" },
  { key: "malla_antipajaro", label: "Malla antipájaros íntegra sin roturas" },
  { key: "control_roedores", label: "Estaciones de roedores y cebos revisados" },
  { key: "aislamiento_especies", label: "Aislamiento por especie respetado (aves/conejos/cuyes)" },
  { key: "agua_potable", label: "Calidad y cloración/potabilidad de agua verificada" },
  { key: "limpieza_bodega", label: "Bodega de alimentos y huevos libre de plagas" },
] as const;
