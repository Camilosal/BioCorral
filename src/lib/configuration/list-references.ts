import type { StandardCapexFamilyMeta } from "@/lib/finance/standard-capex-catalog";
import type { StandardExpenseFamilyMeta } from "@/lib/finance/standard-expense-catalog";
export const HEN_STATUSES = [
  { value: "activa", sortOrder: 0 },
  { value: "empollando", sortOrder: 1 },
  { value: "enferma", sortOrder: 2 },
  { value: "recomendada_sacrificio", sortOrder: 3 },
  { value: "descarte", sortOrder: 4 },
  { value: "vendida", sortOrder: 5 },
  { value: "faena", sortOrder: 6 },
  { value: "muerta", sortOrder: 7 },
];

export interface MasterCatalogDef {
  category: string;
  value: string;
  description?: string;
  tipo?: string;
  price?: string;
  units?: number;
  minWeeks?: number | null;
  maxWeeks?: number | null;
  expectedEggsPerHen?: string | null;
  sortOrder: number;
}

export const MASTER_CATALOG_DEFS: MasterCatalogDef[] = [
  // Tamaños comerciales de huevo (NTC 1240)
  { category: "tamano_huevo", value: "Jumbo", sortOrder: 0 },
  { category: "tamano_huevo", value: "Extra", sortOrder: 1 },
  { category: "tamano_huevo", value: "Grande", sortOrder: 2 },
  { category: "tamano_huevo", value: "Mediano", sortOrder: 3 },
  { category: "tamano_huevo", value: "Pequeño", sortOrder: 4 },

  // Presentaciones de venta (huevos, codorniz, carne y abonos)
  { category: "presentacion_venta", value: "Unidad", units: 1, sortOrder: 0 },
  { category: "presentacion_venta", value: "Media docena", units: 6, sortOrder: 1 },
  { category: "presentacion_venta", value: "Docena", units: 12, sortOrder: 2 },
  { category: "presentacion_venta", value: "1/2 Bandeja", units: 15, sortOrder: 3 },
  { category: "presentacion_venta", value: "Bandeja/Cubeta", units: 30, sortOrder: 4 },
  { category: "presentacion_venta", value: "Bandeja x24 Huevos Codorniz", units: 24, tipo: "huevos_codorniz", sortOrder: 10 },
  { category: "presentacion_venta", value: "Caja x30 Huevos Codorniz", units: 30, tipo: "huevos_codorniz", sortOrder: 11 },
  { category: "presentacion_venta", value: "Bolsa x50 Huevos Codorniz", units: 50, tipo: "huevos_codorniz", sortOrder: 12 },
  { category: "presentacion_venta", value: "Canal Conejo Entero (kg)", units: 1, tipo: "carne_conejo", sortOrder: 20 },
  { category: "presentacion_venta", value: "Canal Pato Entero (kg)", units: 1, tipo: "carne_pato", sortOrder: 21 },
  { category: "presentacion_venta", value: "Bulto Conejaza 25kg", units: 25, tipo: "abono", sortOrder: 30 },
  { category: "presentacion_venta", value: "Bulto Codornaza 25kg", units: 25, tipo: "abono", sortOrder: 31 },

  // Presentaciones de compra
  { category: "presentacion_compra", value: "Kg", units: 1, sortOrder: 0 },
  { category: "presentacion_compra", value: "Bulto 25kg", units: 25, sortOrder: 1 },
  { category: "presentacion_compra", value: "Bulto 40kg", units: 40, sortOrder: 2 },
  { category: "presentacion_compra", value: "Bulto 50kg", units: 50, sortOrder: 3 },
  { category: "presentacion_compra", value: "Arpilla 5kg", units: 5, sortOrder: 4 },
  { category: "presentacion_compra", value: "Litro", units: 1, sortOrder: 5 },
  { category: "presentacion_compra", value: "Galón", units: 4, sortOrder: 6 },
  { category: "presentacion_compra", value: "Unidad", units: 1, sortOrder: 7 },

  // Enfermedades frecuentes
  { category: "enfermedad", value: "Newcastle", sortOrder: 0 },
  { category: "enfermedad", value: "Coccidiosis", sortOrder: 1 },
  { category: "enfermedad", value: "Viruela aviar", sortOrder: 2 },
  { category: "enfermedad", value: "Mycoplasma", sortOrder: 3 },
  { category: "enfermedad", value: "Ácaros / piojos", sortOrder: 4 },
  { category: "enfermedad", value: "Cólera aviar", sortOrder: 5 },
  { category: "enfermedad", value: "Marek", sortOrder: 6 },
  { category: "enfermedad", value: "Coriza", sortOrder: 7 },

  // Unidades de medida
  { category: "unidad_medida", value: "unidades", sortOrder: 0 },
  { category: "unidad_medida", value: "kg", sortOrder: 1 },
  { category: "unidad_medida", value: "lb", sortOrder: 2 },
  { category: "unidad_medida", value: "litros", sortOrder: 3 },
  { category: "unidad_medida", value: "docenas", sortOrder: 4 },
  { category: "unidad_medida", value: "gramos", sortOrder: 5 },
  { category: "unidad_medida", value: "otro", sortOrder: 6 },

  // Categorías financieras
  { category: "categoria_ingreso", value: "Venta de huevos", sortOrder: 0 },
  { category: "categoria_ingreso", value: "Venta de animales", sortOrder: 1 },
  { category: "categoria_ingreso", value: "Venta de carne", sortOrder: 2 },
  { category: "categoria_ingreso", value: "Venta de gallinas", sortOrder: 3 },
  { category: "categoria_ingreso", value: "Venta de pollitos", sortOrder: 4 },
  { category: "categoria_ingreso", value: "Venta de abono/gallinaza", sortOrder: 5 },
  { category: "categoria_ingreso", value: "Venta de subproductos", sortOrder: 6 },
  { category: "categoria_ingreso", value: "Otro ingreso", sortOrder: 7 },

  { category: "categoria_egreso", value: "Compra de alimento", tipo: "ALIMENTO", sortOrder: 0 },
  { category: "categoria_egreso", value: "Mano de obra", tipo: "FIJO", sortOrder: 1 },

  // Sanidad y mantenimiento
  { category: "tipo_sanidad", value: "vacunacion", sortOrder: 0 },
  { category: "tipo_sanidad", value: "desparasitacion", sortOrder: 1 },
  { category: "tipo_sanidad", value: "tratamiento", sortOrder: 2 },
  { category: "tipo_sanidad", value: "inspeccion", sortOrder: 3 },
  { category: "tipo_sanidad", value: "fumigacion", sortOrder: 4 },
  { category: "tipo_sanidad", value: "vitaminas", sortOrder: 5 },
  { category: "tipo_sanidad", value: "otro", sortOrder: 6 },

  { category: "tipo_mantenimiento", value: "Limpieza y desinfección dBioCorral", sortOrder: 0 },
  { category: "tipo_mantenimiento", value: "Revisión y reparación de nidales", sortOrder: 1 },
  { category: "tipo_mantenimiento", value: "Cambio de cama / viruta", sortOrder: 2 },
  { category: "tipo_mantenimiento", value: "Revisión del sistema de agua", sortOrder: 3 },
  { category: "tipo_mantenimiento", value: "Reparación de cercas y malla", sortOrder: 4 },
  { category: "tipo_mantenimiento", value: "Poda de vegetación alrededor", sortOrder: 5 },
  { category: "tipo_mantenimiento", value: "Revisión de techos y drenajes", sortOrder: 6 },
  { category: "tipo_mantenimiento", value: "Mantenimiento de comederos", sortOrder: 7 },
  { category: "tipo_mantenimiento", value: "Fumigación preventiva", sortOrder: 8 },
  { category: "tipo_mantenimiento", value: "Pintura y protección de estructuras", sortOrder: 9 },

  // Alimentos e insumos
  { category: "categoria_alimento", value: "Concentrado", sortOrder: 0 },
  { category: "categoria_alimento", value: "En Fresco", sortOrder: 1 },
  { category: "categoria_alimento", value: "Preparados", sortOrder: 2 },

  { category: "tipo_alimento", value: "Concentrado Aves", sortOrder: 0 },
  { category: "tipo_alimento", value: "Concentrado Codorniz", sortOrder: 1 },
  { category: "tipo_alimento", value: "Concentrado Conejos", sortOrder: 2 },
  { category: "tipo_alimento", value: "Purinas", sortOrder: 3 },
  { category: "tipo_alimento", value: "Maiz en Grano", sortOrder: 4 },
  { category: "tipo_alimento", value: "Maíz Germinado", sortOrder: 5 },
  { category: "tipo_alimento", value: "Mosca Soldado", sortOrder: 6 },
  { category: "tipo_alimento", value: "Forraje Verde", sortOrder: 7 },
  { category: "tipo_alimento", value: "Pastos y gramíneas", sortOrder: 8 },
  { category: "tipo_alimento", value: "Bore o Raices", sortOrder: 9 },
  { category: "tipo_alimento", value: "Otro", sortOrder: 10 },

  { category: "tipo_ave", value: "Gallina", tipo: "ave", sortOrder: 0 },
  { category: "tipo_ave", value: "Pollo", tipo: "ave", sortOrder: 1 },
  { category: "tipo_ave", value: "Gallo", tipo: "ave", sortOrder: 2 },
  { category: "tipo_ave", value: "Pollito", tipo: "ave", sortOrder: 3 },
  { category: "tipo_ave", value: "Codorniz", tipo: "ave", sortOrder: 4 },
  { category: "tipo_ave", value: "Pato", tipo: "ave", sortOrder: 5 },
  { category: "tipo_ave", value: "Conejo", tipo: "mamifero", sortOrder: 6 },
  { category: "tipo_ave", value: "Cuy", tipo: "mamifero", sortOrder: 7 },

  { category: "categoria_insumo", value: "medicamento", sortOrder: 0 },
  { category: "categoria_insumo", value: "vacuna", sortOrder: 1 },
  { category: "categoria_insumo", value: "desinfectante", sortOrder: 2 },
  { category: "categoria_insumo", value: "limpieza", sortOrder: 3 },
  { category: "categoria_insumo", value: "equipo", sortOrder: 4 },
  { category: "categoria_insumo", value: "otro", sortOrder: 5 },

  { category: "causa_mortalidad", value: "enfermedad", sortOrder: 0 },
  { category: "causa_mortalidad", value: "depredador", sortOrder: 1 },
  { category: "causa_mortalidad", value: "accidente", sortOrder: 2 },
  { category: "causa_mortalidad", value: "sacrificio_sanitario", sortOrder: 3 },
  { category: "causa_mortalidad", value: "causa_natural", sortOrder: 4 },
  { category: "causa_mortalidad", value: "otro", sortOrder: 5 },

  // Etapas base de postura (el resto de especies se completa en seedStarterFeedsAndPrograms)
  { category: "etapa_crecimiento", value: "Pollito", tipo: "gallina", minWeeks: 0, maxWeeks: 6, expectedEggsPerHen: "0", sortOrder: 0 },
  { category: "etapa_crecimiento", value: "Juvenil", tipo: "gallina", minWeeks: 6, maxWeeks: 18, expectedEggsPerHen: "0", sortOrder: 1 },
  { category: "etapa_crecimiento", value: "Pre-postura", tipo: "gallina", minWeeks: 18, maxWeeks: 20, expectedEggsPerHen: "0.3", sortOrder: 2 },
  { category: "etapa_crecimiento", value: "Postura", tipo: "gallina", minWeeks: 20, maxWeeks: null, expectedEggsPerHen: "0.85", sortOrder: 3 },
  { category: "etapa_crecimiento", value: "Cuy Crecimiento (4-8 sem)", tipo: "cuy", minWeeks: 4, maxWeeks: 8, expectedEggsPerHen: "0", sortOrder: 12 },
  { category: "etapa_crecimiento", value: "Cuy Engorde (8-16 sem)", tipo: "cuy", minWeeks: 8, maxWeeks: 16, expectedEggsPerHen: "0", sortOrder: 13 },

  // Plantillas iniciales para formular proyectos donde BioCorral sea un componente.
  { category: "proyecto_proposito", value: "Seguridad y autonomía alimentaria", description: "El proyecto busca mejorar la disponibilidad de alimentos del hogar. BioCorral registra producción destinada al autoconsumo y ayuda a observar su aporte y las brechas definidas por el proyecto.", sortOrder: 0 },
  { category: "proyecto_proposito", value: "Diversificación de medios de vida e ingreso complementario", description: "El proyecto fortalece el aporte económico de la actividad animal dentro de los ingresos diversos del hogar.", sortOrder: 1 },
  { category: "proyecto_proposito", value: "Consolidación productiva e ingreso neto", description: "El proyecto acompaña actividades con ventas más regulares y busca mejorar su planificación y viabilidad económica.", sortOrder: 2 },
  { category: "proyecto_proposito", value: "Sanidad y continuidad productiva", description: "El proyecto acompaña prácticas sanitarias y continuidad de la producción con asistencia técnica competente.", sortOrder: 3 },
  { category: "proyecto_proposito", value: "Extensión y adopción de prácticas", description: "El proyecto fortalece el acompañamiento técnico y el uso de información en las decisiones de los productores.", sortOrder: 4 },
  { category: "proyecto_proposito", value: "Fortalecimiento asociativo y mercados locales", description: "El proyecto fortalece coordinación, capacidades colectivas y vínculos comerciales de los productores.", sortOrder: 5 },
  { category: "proyecto_proposito", value: "Producción circular y uso eficiente de recursos", description: "El proyecto promueve prácticas de aprovechamiento de subproductos y gestión eficiente de recursos.", sortOrder: 6 },

  { category: "beneficiario_arquetipo", value: "Hogar que asegura parte de su alimentación", description: "Perfil ilustrativo para adaptar: la cría aporta alimentos al hogar y puede generar excedentes ocasionales. Validar rutina, destino de producción y acceso a TIC en el territorio.", sortOrder: 0 },
  { category: "beneficiario_arquetipo", value: "Hogar que planifica la disponibilidad de alimentos", description: "Perfil ilustrativo para adaptar: busca anticipar cambios en producción y autoconsumo. Validar necesidades, temporadas y condiciones de conectividad.", sortOrder: 1 },
  { category: "beneficiario_arquetipo", value: "Hogar que fortalece su autonomía alimentaria", description: "Perfil ilustrativo para adaptar: incorpora la cría animal en una estrategia de autonomía y aprendizaje familiar o comunitario.", sortOrder: 2 },
  { category: "beneficiario_arquetipo", value: "Hogar que vende excedentes cuando puede", description: "Perfil ilustrativo para adaptar: combina autoconsumo con ventas ocasionales y necesita distinguir el aporte económico de la actividad.", sortOrder: 3 },
  { category: "beneficiario_arquetipo", value: "Productor familiar con ventas recurrentes", description: "Perfil ilustrativo para adaptar: realiza ventas frecuentes a pequeña escala y necesita relacionar producción, costos e ingresos.", sortOrder: 4 },
  { category: "beneficiario_arquetipo", value: "Productor asociado a un mercado local", description: "Perfil ilustrativo para adaptar: participa en una iniciativa colectiva y requiere registrar su actividad con reglas claras de acceso a los datos.", sortOrder: 5 },
  { category: "beneficiario_arquetipo", value: "Productor en transición hacia ventas regulares", description: "Perfil ilustrativo para adaptar: pasa de ventas ocasionales a pedidos más frecuentes y necesita acompañamiento para organizar registros y costos.", sortOrder: 6 },
  { category: "beneficiario_arquetipo", value: "Unidad productiva familiar planificada", description: "Perfil ilustrativo para adaptar: distribuye tareas de producción y gestión entre integrantes del hogar y busca información compartida.", sortOrder: 7 },
  { category: "beneficiario_arquetipo", value: "Emprendedor productor con meta de crecimiento", description: "Perfil ilustrativo para adaptar: busca planear crecimiento con información de producción, ventas, autoconsumo y gastos.", sortOrder: 8 },

  { category: "enfoque_transversal", value: "Género y autonomía económica", description: "Identifica quién realiza el trabajo, quién registra y quién decide sobre la producción y sus ingresos; adaptar al proyecto y territorio.", sortOrder: 0 },
  { category: "enfoque_transversal", value: "Juventud y proyecto de vida", description: "Vincula la actividad productiva con capacidades, aspiraciones y continuidad de proyectos de vida rurales.", sortOrder: 1 },
  { category: "enfoque_transversal", value: "Pertinencia cultural y territorial", description: "Ajusta lenguaje, rutinas y acompañamiento a prácticas, identidades y condiciones del territorio.", sortOrder: 2 },
  { category: "enfoque_transversal", value: "Inclusión y apropiación digital", description: "Considera acceso a dispositivo, conectividad, habilidades, canal preferido y apoyos necesarios para usar la herramienta.", sortOrder: 3 },
  { category: "enfoque_transversal", value: "Trabajo familiar, asociativo o comunitario", description: "Reconoce quiénes participan en la actividad y cómo se distribuyen decisiones, registros y beneficios.", sortOrder: 4 },

  { category: "ruta_implementacion", value: "Acompañamiento al hogar", description: "Diagnóstico, configuración, formación práctica y seguimiento con cada hogar beneficiario.", sortOrder: 0 },
  { category: "ruta_implementacion", value: "Adopción facilitada por grupos", description: "La asociación u organización local facilita formación y apoyo colectivo; cada hogar conserva claridad sobre sus datos.", sortOrder: 1 },
  { category: "ruta_implementacion", value: "Acompañamiento mediante extensión técnica", description: "Los registros se utilizan durante visitas y procesos de asistencia técnica acordados.", sortOrder: 2 },
  { category: "ruta_implementacion", value: "Integración a un programa territorial", description: "La app se incorpora a varios componentes del proyecto con responsables, soporte y reglas de datos definidos.", sortOrder: 3 },

  { category: "alcance_proyecto", value: "Piloto de encaje", description: "Un territorio o grupo pequeño, un propósito principal y pocas rutinas priorizadas para aprender y ajustar.", sortOrder: 0 },
  { category: "alcance_proyecto", value: "Cohorte de implementación", description: "Varias familias o unidades productivas acompañadas con un plan común de formación, uso y soporte.", sortOrder: 1 },
  { category: "alcance_proyecto", value: "Programa territorial", description: "Varias organizaciones o territorios, con gobernanza de datos, soporte sostenido y medición coordinada.", sortOrder: 2 },

  { category: "componente_gallinero", value: "Registro de producción y destino", description: "Seguimiento de producción diferenciando autoconsumo, ventas y otros destinos configurados.", sortOrder: 0 },
  { category: "componente_gallinero", value: "Captura operativa con asistente", description: "Consultas y registros en lenguaje natural desde el asistente de la aplicación, según las funciones habilitadas.", sortOrder: 1 },
  { category: "componente_gallinero", value: "Canal externo de mensajería", description: "Componente sujeto a disponibilidad y validación del canal en cada despliegue; no ofertar como activo sin confirmar su estado.", sortOrder: 2 },
  { category: "componente_gallinero", value: "Producción, alimentación e inventarios", description: "Registro de producción animal, consumo e inventarios relevantes para el proyecto.", sortOrder: 3 },
  { category: "componente_gallinero", value: "Sanidad y mortalidad", description: "Seguimiento de eventos sanitarios, alertas y mortalidad como apoyo al acompañamiento técnico.", sortOrder: 4 },
  { category: "componente_gallinero", value: "Finanzas, ventas e ingreso neto", description: "Relación entre ventas y gastos registrados para observar el aporte económico de la actividad.", sortOrder: 5 },
  { category: "componente_gallinero", value: "Análisis y reportes", description: "Indicadores y reportes disponibles para seguimiento de la granja y del proyecto, sujeto a permisos y alcance técnico.", sortOrder: 6 },

  { category: "medicion_proyecto", value: "Resultado principal del proyecto", description: "Indicador del cambio que busca la intervención, con línea base, periodo, población y método definidos.", sortOrder: 0 },
  { category: "medicion_proyecto", value: "Aporte de autoconsumo y brechas", description: "Seguimiento de producción destinada al hogar y del aporte o brecha alimentaria definida por el proyecto.", sortOrder: 1 },
  { category: "medicion_proyecto", value: "Ingreso complementario o neto", description: "Seguimiento del ingreso que aporta la actividad, considerando costos registrados y el método acordado.", sortOrder: 2 },
  { category: "medicion_proyecto", value: "Adopción y uso sostenido", description: "Seguimiento de hogares activos, rutinas acordadas y continuidad de uso.", sortOrder: 3 },
  { category: "medicion_proyecto", value: "Esfuerzo y tiempo de captura", description: "Comparación del tiempo y esfuerzo de registro antes y durante la intervención.", sortOrder: 4 },
  { category: "medicion_proyecto", value: "Calidad y completitud de datos", description: "Seguimiento de registros completos, oportunos, consistentes y corregidos.", sortOrder: 5 },
  { category: "medicion_proyecto", value: "Uso de información en decisiones", description: "Registro de decisiones de manejo o gestión apoyadas por la información, sin atribuir causalidad automática a la app.", sortOrder: 6 },

  { category: "continuidad_proyecto", value: "Promotor local formado", description: "Persona del territorio con tiempo y responsabilidad asignados para acompañar el uso.", sortOrder: 0 },
  { category: "continuidad_proyecto", value: "Soporte y mantenimiento financiados", description: "Responsable y recursos definidos para soporte técnico, operación y mantenimiento después del proyecto.", sortOrder: 1 },
  { category: "continuidad_proyecto", value: "Portabilidad y custodia de datos", description: "Acuerdos sobre acceso, uso, exportación y conservación de datos al cierre de la intervención.", sortOrder: 2 },
  { category: "continuidad_proyecto", value: "Formación de refuerzo", description: "Plan para capacitar nuevos usuarios y reforzar rutinas de registro cuando sea necesario.", sortOrder: 3 },
  { category: "continuidad_proyecto", value: "Responsable operativo después del cierre", description: "Persona u organización que asumirá la continuidad de la práctica y del servicio al terminar el financiamiento.", sortOrder: 4 },
];

/**
 * Las categorías `categoria_egreso` y `categoria_capex` son los nombres del Catálogo
 * Maestro, así que salen de BD (Plan D, bloque 1). Antes este módulo los expandía a
 * nivel de módulo desde constantes estáticas de familias del maestro embebido
 * (no alimentarias / CAPEX productivas), lo que arrastraba el maestro embebido a todo
 * importador (seed-config, registro de granjas).
 */
export function buildFinanceReferenceEntries(families: {
  expenses: readonly StandardExpenseFamilyMeta[];
  capex: readonly StandardCapexFamilyMeta[];
}): MasterCatalogDef[] {
  return [
    ...families.expenses
      .filter((fam) => fam.isNonFeedExpense)
      .map((fam, idx) => ({
        category: "categoria_egreso",
        value: fam.name,
        tipo: fam.defaultTreatment,
        description: `${fam.conceptsCount} conceptos (${fam.p1Count} P1) del Catálogo Maestro de Egresos`,
        sortOrder: idx + 2,
      })),
    ...families.capex
      .filter((fam) => !fam.isFrontierFamily)
      .map((fam, idx) => ({
        category: "categoria_capex",
        value: fam.name,
        tipo: fam.defaultClassification,
        description: `${fam.conceptsCount} conceptos (${fam.p1Count} P1) del Catálogo Maestro de CapEx e Inversiones`,
        sortOrder: idx,
      })),
  ];
}

/** Composición canónica de las listas de referencia: estáticas + familias de BD. */
export function buildMasterCatalogDefs(families: {
  expenses: readonly StandardExpenseFamilyMeta[];
  capex: readonly StandardCapexFamilyMeta[];
}): MasterCatalogDef[] {
  return [...MASTER_CATALOG_DEFS, ...buildFinanceReferenceEntries(families)];
}
