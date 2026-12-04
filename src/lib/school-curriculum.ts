import { normalizeFarmPurposeKey, type FarmPurposeKey } from "./onboarding";

/**
 * Contrato modular unificado de la Escuela BioCorral <-> Iwagé Formación.
 *
 * Distinción de producto (no negociable):
 * - `/guia` (`src/lib/guide-data.ts`): manual operativo sobre CÓMO USAR la app (pantallas y flujos del software).
 * - Escuela (`src/lib/school-curriculum.ts` + colección `school_modules`/`school_microlessons`):
 *   formación aplicada sobre CÓMO OPERAR una granja apoyándose en la app, estructurada en:
 *   5 Tramos agregadores · 14 Módulos · 7 Propósitos unificados.
 *
 * Higiene de UI: `moduleKey`, `canonicalKey`, `legacyKey` y códigos `P1..P7` son llaves internas de
 * sincronización y nunca se muestran al productor/estudiante en la interfaz final.
 */

export const SCHOOL_MODULE_MOUNTED = true;
export const SCHOOL_BASE_ROUTE = "/escuela";
export const FORMACION_FLAGSHIP_PROGRAM_SLUG = "escuela-operacion-iwagranja";

export type SchoolAccessLevel =
  | "L0_esencial"
  | "L1_capsula"
  | "L2_intro_gratis"
  | "L3_microleccion"
  | "L4_ruta"
  | "L5_cohorte";

export type SchoolStageKey =
  | "tramo_inicio"
  | "tramo_operacion"
  | "tramo_decisiones"
  | "tramo_colectivo"
  | "tramo_continuidad";

export type SchoolCouplingMode = "app_native" | "hybrid" | "formacion_hub";

export type SchoolCurriculumRouteId =
  | "diagnostico_mejora"
  | "tecnologia_campo"
  | "manejo_bienestar"
  | "nutricion_bodega"
  | "sanidad_bioseguridad"
  | "produccion_calidad"
  | "reproduccion_reemplazo"
  | "autoconsumo_familiar"
  | "gestion_economica"
  | "comercializacion_red"
  | "sostenibilidad_mejora"
  | "organizacion_colectiva"
  | "acompanamiento_extension"
  | "evaluacion_continuidad";

export type SchoolInsightFamily =
  | "huevos"
  | "alimentacion"
  | "mortalidad"
  | "venta"
  | "gasto"
  | "sanidad"
  | "reproduccion"
  | "incubacion"
  | "soberania"
  | "compostaje"
  | "registro";

export type SchoolNetworkCategory =
  | "proveedores"
  | "compradores"
  | "tecnicos"
  | "financiacion"
  | "formacion"
  | "programas"
  | "comunidad_aprendices";

export interface SchoolStage {
  key: SchoolStageKey;
  order: number;
  title: string;
  description: string;
}

export interface SchoolCurriculumRoute {
  id: SchoolCurriculumRouteId;
  moduleKey: string;
  stageKey: SchoolStageKey;
  order: number;
  couplingMode: SchoolCouplingMode;
  title: string;
  objective: string;
  connectedModules: readonly string[];
  purposes: readonly FarmPurposeKey[];
  defaultLevel: SchoolAccessLevel;
  inauguralLessonId: string;
  legacyRouteSlug: string;
  formacionProgramSlug?: string;
}

export interface SchoolMicroLesson {
  /** Llave canónica (ej. RM03.L01). */
  id: string;
  canonicalKey: string;
  legacyKey?: string | null;
  moduleKey: string;
  routeId: SchoolCurriculumRouteId;
  stageKey: SchoolStageKey;
  order: number;
  title: string;
  level: SchoolAccessLevel;
  durationMinutes: number;
  purposes: readonly FarmPurposeKey[];
  species: readonly string[];
  /** Bloque 1: Pregunta de campo real que resuelve la lección. */
  block1FieldQuestion: string;
  /** Bloque 2: Beneficio operativo de aplicar la práctica. */
  block2LearningBenefit: string;
  /** Bloque 3: Explicación práctica en lenguaje sencillo de granja. */
  block3PlainExplanation: string;
  /** Bloque 4: Ejemplo concreto por especie y etapa. */
  block4SpeciesStageExample: string;
  /** Bloque 5: 2-4 comprobaciones observables en campo (no diagnósticos clínicos). */
  block5Checklist: readonly string[];
  /** Bloque 6: Práctica "Hazlo en tu granja" sin formulario paralelo. */
  block6PracticeTask: string;
  /** Bloque 7: Módulo existente de BioCorral donde queda registrada la acción. */
  block7PracticeModuleHref: string;
  /** Bloque 8: Familia de MicroInsightCard que da seguimiento al registro. */
  block8FollowUpInsightFamily: SchoolInsightFamily;
  /** Bloque 9: Categoría de apoyo territorial futura (Mi Red). */
  block9NetworkCategory: SchoolNetworkCategory;
  /** Bloque 10: Trazabilidad editorial y puente con el manual de la app (`/guia`). */
  block10EditorialMeta: {
    version: string;
    sources: readonly string[];
    reviewedBy: string;
    lastReviewedAt: string;
    normCode?: string;
    appGuideSlug: string;
  };
  formacionLessonSlug?: string | null;
  formacionProgramSlug?: string;
}

export const SCHOOL_STAGES: readonly SchoolStage[] = [
  {
    key: "tramo_inicio",
    order: 1,
    title: "Punto de partida",
    description: "Acordar qué se quiere mejorar primero y asegurar un registro claro incluso sin señal.",
  },
  {
    key: "tramo_operacion",
    order: 2,
    title: "Operación diaria de la granja",
    description: "Cuidar instalaciones, alimentación, agua, sanidad, calidad y renovación de lotes.",
  },
  {
    key: "tramo_decisiones",
    order: 3,
    title: "Decisiones con datos",
    description: "Equilibrar autoconsumo familiar, costos, ventas y aprovechamiento de recursos.",
  },
  {
    key: "tramo_colectivo",
    order: 4,
    title: "Trabajo colectivo y acompañamiento",
    description: "Coordinar operaciones en grupo o acompañar prácticas en territorio sin hacerlas por otros.",
  },
  {
    key: "tramo_continuidad",
    order: 5,
    title: "Evaluación y continuidad",
    description: "Verificar si la práctica se sostiene en la operación real y acordar el seguimiento.",
  },
] as const;

export const SCHOOL_CURRICULUM_ROUTES: readonly SchoolCurriculumRoute[] = [
  {
    id: "diagnostico_mejora",
    moduleKey: "RM01",
    stageKey: "tramo_inicio",
    order: 1,
    couplingMode: "hybrid",
    title: "Diagnóstico y plan de mejora",
    objective: "Acordar un cambio concreto a partir de lo que ya pasa en la unidad, sin imponer el mismo curso a todos.",
    connectedModules: ["/inicio", "/planeacion/proyectos/p1"],
    purposes: ["hogar", "diversificacion", "ingresos", "sanidad_bienestar", "aprendizaje", "proyecto", "sostenibilidad"],
    defaultLevel: "L2_intro_gratis",
    inauguralLessonId: "RM01.L01",
    legacyRouteSlug: "iwg-ruta-diagnostico-plan",
  },
  {
    id: "tecnologia_campo",
    moduleKey: "RM02",
    stageKey: "tramo_inicio",
    order: 2,
    couplingMode: "app_native",
    title: "Registro, identidad y trabajo sin señal",
    objective: "Dejar un registro operativo claro que otra persona pueda entender, incluso cuando el predio no tiene conexión estable.",
    connectedModules: ["/ubicaciones", "/animales", "/escanear", "/configuracion/kit-campo"],
    purposes: ["aprendizaje", "proyecto", "hogar", "ingresos"],
    defaultLevel: "L2_intro_gratis",
    inauguralLessonId: "RM02.L03",
    legacyRouteSlug: "iwg-ruta-tecnologia-campo",
  },
  {
    id: "manejo_bienestar",
    moduleKey: "RM03",
    stageKey: "tramo_operacion",
    order: 3,
    couplingMode: "hybrid",
    title: "Instalaciones, equipos y bienestar",
    objective: "Detectar una condición mejorable en el espacio de los animales, hacer un ajuste seguro y observar si cambia la operación.",
    connectedModules: ["/ubicaciones", "/operaciones/activos", "/operaciones/mantenimiento"],
    purposes: ["hogar", "diversificacion", "sanidad_bienestar", "aprendizaje"],
    defaultLevel: "L2_intro_gratis",
    inauguralLessonId: "RM03.L01",
    legacyRouteSlug: "iwg-ruta-manejo-bienestar",
  },
  {
    id: "nutricion_bodega",
    moduleKey: "RM04",
    stageKey: "tramo_operacion",
    order: 4,
    couplingMode: "app_native",
    title: "Alimentación, agua y bodega",
    objective: "Conciliar insumos, anticipar una falta y verificar el agua antes de quedar sin stock.",
    connectedModules: ["/produccion/alimentacion", "/inventarios/alimentacion", "/inventarios/insumos", "/almacen"],
    purposes: ["hogar", "diversificacion", "ingresos", "sostenibilidad"],
    defaultLevel: "L2_intro_gratis",
    inauguralLessonId: "RM04.L02",
    legacyRouteSlug: "iwg-ruta-nutricion-bodega",
  },
  {
    id: "sanidad_bioseguridad",
    moduleKey: "RM05",
    stageKey: "tramo_operacion",
    order: 5,
    couplingMode: "app_native",
    title: "Sanidad y bioseguridad",
    objective: "Reconocer señales tempranas, comunicarlas con información útil y cuidar la rutina preventiva sin improvisar.",
    connectedModules: ["/sanidad/bioseguridad", "/sanidad/alertas", "/sanidad/calendario", "/produccion/mortalidad"],
    purposes: ["hogar", "ingresos", "sanidad_bienestar", "aprendizaje", "proyecto"],
    defaultLevel: "L0_esencial",
    inauguralLessonId: "RM05.L01",
    legacyRouteSlug: "iwg-ruta-sanidad-bioseguridad",
  },
  {
    id: "produccion_calidad",
    moduleKey: "RM06",
    stageKey: "tramo_operacion",
    order: 6,
    couplingMode: "app_native",
    title: "Producción, calidad y trazabilidad",
    objective: "Explicar de dónde salió un producto y qué pasó con él mediante un registro que cuadre sin doble conteo.",
    connectedModules: ["/produccion/huevos", "/produccion/peso", "/inventarios/huevos", "/inventarios/balance"],
    purposes: ["hogar", "ingresos", "proyecto"],
    defaultLevel: "L3_microleccion",
    inauguralLessonId: "RM06.L01",
    legacyRouteSlug: "iwg-ruta-produccion-calidad",
  },
  {
    id: "reproduccion_reemplazo",
    moduleKey: "RM07",
    stageKey: "tramo_operacion",
    order: 7,
    couplingMode: "app_native",
    title: "Reproducción, incubación y reemplazo",
    objective: "Planear la renovación y seguir una cohorte o lote acorde con la especie, capacidad instalada y escala.",
    connectedModules: ["/produccion/incubacion", "/produccion/plan-parvada", "/produccion/adquisiciones", "/planeacion/calendario"],
    purposes: ["diversificacion", "sanidad_bienestar"],
    defaultLevel: "L3_microleccion",
    inauguralLessonId: "RM07.L03",
    legacyRouteSlug: "iwg-ruta-reproduccion-reemplazo",
  },
  {
    id: "autoconsumo_familiar",
    moduleKey: "RM08",
    stageKey: "tramo_decisiones",
    order: 8,
    couplingMode: "hybrid",
    title: "Autoconsumo y disponibilidad familiar",
    objective: "Tomar una decisión informada sobre qué parte del producto queda en casa y comprobar si el acuerdo es sostenible para el hogar.",
    connectedModules: ["/soberania", "/inventarios/balance"],
    purposes: ["hogar"],
    defaultLevel: "L2_intro_gratis",
    inauguralLessonId: "RM08.L01",
    legacyRouteSlug: "iwg-ruta-autoconsumo-familiar",
  },
  {
    id: "gestion_economica",
    moduleKey: "RM09",
    stageKey: "tramo_decisiones",
    order: 9,
    couplingMode: "app_native",
    title: "Costos y decisiones económicas",
    objective: "Explicar cuánto cuesta producir una unidad y qué cambia según el costo, sin confundir caja, valor familiar y margen.",
    connectedModules: ["/finanzas", "/finanzas/egresos", "/finanzas/presupuestos", "/analisis/reportes"],
    purposes: ["diversificacion", "ingresos", "proyecto"],
    defaultLevel: "L3_microleccion",
    inauguralLessonId: "RM09.L03",
    legacyRouteSlug: "iwg-ruta-gestion-economica",
  },
  {
    id: "comercializacion_red",
    moduleKey: "RM10",
    stageKey: "tramo_decisiones",
    order: 10,
    couplingMode: "hybrid",
    title: "Comercialización y servicio al comprador",
    objective: "Probar una oportunidad de venta que se pueda atender, con condiciones claras y sin confundir interés con pedido.",
    connectedModules: ["/finanzas/ventas", "/finanzas/cuentas", "/contactos"],
    purposes: ["diversificacion", "ingresos", "proyecto"],
    defaultLevel: "L3_microleccion",
    inauguralLessonId: "RM10.L02",
    legacyRouteSlug: "iwg-ruta-comercializacion-red",
  },
  {
    id: "sostenibilidad_mejora",
    moduleKey: "RM11",
    stageKey: "tramo_decisiones",
    order: 11,
    couplingMode: "hybrid",
    title: "Circularidad y eficiencia de recursos",
    objective: "Comprobar si un ajuste de uso de recursos reduce una pérdida o sustituye un insumo de forma medible y segura.",
    connectedModules: ["/operaciones/compostaje", "/operaciones/gallinaza", "/inventarios/gallinaza", "/analisis/kpis"],
    purposes: ["sostenibilidad"],
    defaultLevel: "L2_intro_gratis",
    inauguralLessonId: "RM11.L01",
    legacyRouteSlug: "iwg-ruta-sostenibilidad-mejora",
  },
  {
    id: "organizacion_colectiva",
    moduleKey: "RM12",
    stageKey: "tramo_colectivo",
    order: 12,
    couplingMode: "formacion_hub",
    title: "Organización y operación colectiva",
    objective: "Ejecutar una operación conjunta pequeña con roles y reglas comprensibles antes de ampliar el alcance del grupo.",
    connectedModules: ["/configuracion/usuarios", "/exportar"],
    purposes: ["proyecto"],
    defaultLevel: "L4_ruta",
    inauguralLessonId: "RM12.L01",
    legacyRouteSlug: "iwg-ruta-organizacion-colectiva",
  },
  {
    id: "acompanamiento_extension",
    moduleKey: "RM13",
    stageKey: "tramo_colectivo",
    order: 13,
    couplingMode: "formacion_hub",
    title: "Acompañamiento, extensión y facilitación",
    objective: "Acompañar una práctica sin hacerla por el participante, con un guion adaptado al territorio y a la conectividad.",
    connectedModules: ["/analisis/adopcion"],
    purposes: ["aprendizaje"],
    defaultLevel: "L5_cohorte",
    inauguralLessonId: "RM13.L01",
    legacyRouteSlug: "iwg-ruta-acompanamiento-extension",
  },
  {
    id: "evaluacion_continuidad",
    moduleKey: "RM14",
    stageKey: "tramo_continuidad",
    order: 14,
    couplingMode: "formacion_hub",
    title: "Evaluación, transferencia y continuidad",
    objective: "Distinguir lo que la persona sabe hacer, lo que repite en su operación real y el cambio que se puede documentar.",
    connectedModules: ["/analisis/kpis", "/analisis/adopcion", "/exportar"],
    purposes: ["hogar", "diversificacion", "ingresos", "sanidad_bienestar", "aprendizaje", "proyecto", "sostenibilidad"],
    defaultLevel: "L4_ruta",
    inauguralLessonId: "RM14.L01",
    legacyRouteSlug: "iwg-ruta-evaluacion-continuidad",
  },
] as const;

export const SCHOOL_MICROLESSONS: readonly SchoolMicroLesson[] = [
  {
    id: "RM01.L01",
    canonicalKey: "RM01.L01",
    legacyKey: null,
    moduleKey: "RM01",
    routeId: "diagnostico_mejora",
    stageKey: "tramo_inicio",
    order: 1,
    title: "Elegir qué problema de la granja vale la pena mejorar primero",
    level: "L2_intro_gratis",
    durationMinutes: 4,
    purposes: ["hogar", "diversificacion", "ingresos", "sanidad_bienestar", "aprendizaje", "proyecto", "sostenibilidad"],
    species: ["gallina", "pollo", "codorniz", "pato", "conejo", "cuy"],
    block1FieldQuestion: "¿Qué dificultad concreta de la última semana quiero resolver antes de cambiar otra cosa?",
    block2LearningBenefit: "Acordar un punto de partida realista evita dispersar tiempo e insumos en cambios que no miden impacto.",
    block3PlainExplanation: "En vez de intentar corregir todo a la vez, se describe un episodio real ocurrido esta semana y se distingue qué pasó de cuál puede ser su causa.",
    block4SpeciesStageExample: "En un lote de postura, distinguir una baja de huevos por falta de agua o comedero frente a cambios de edad del lote.",
    block5Checklist: [
      "Describir un episodio real de los últimos 7 días con fecha aproximada.",
      "Anotar qué cambio concreto se quiere notar al final del ensayo.",
    ],
    block6PracticeTask: "Confirma tu objetivo principal en BioCorral para activar tu ruta recomendada.",
    block7PracticeModuleHref: "/inicio",
    block8FollowUpInsightFamily: "reproduccion",
    block9NetworkCategory: "tecnicos",
    block10EditorialMeta: {
      version: "1.0.0",
      sources: ["Ruta Maestra BioCorral v0.2 · RM01.L01"],
      reviewedBy: "Equipo BioCorral",
      lastReviewedAt: "2026-12-03",
      appGuideSlug: "primeros-pasos",
    },
    formacionLessonSlug: "que-me-gustaria-que-funcionara-mejor",
    formacionProgramSlug: FORMACION_FLAGSHIP_PROGRAM_SLUG,
  },
  {
    id: "RM01.L04",
    canonicalKey: "RM01.L04",
    legacyKey: null,
    moduleKey: "RM01",
    routeId: "diagnostico_mejora",
    stageKey: "tramo_inicio",
    order: 2,
    title: "Dejar lista tu ruta personal y acordar qué datos revisar",
    level: "L4_ruta",
    durationMinutes: 4,
    purposes: ["hogar", "aprendizaje", "proyecto"],
    species: ["gallina", "pollo", "codorniz", "pato", "conejo", "cuy"],
    block1FieldQuestion: "¿Qué prácticas necesito hacer esta semana y qué evidencia sirve para saber si funcionaron?",
    block2LearningBenefit: "Seleccionar solo las prácticas pertinentes según tu brecha ahorra tiempo y evita dobles registros.",
    block3PlainExplanation: "Una ruta personal reúne las lecciones necesarias para tu objetivo, una fecha de revisión y permiso explícito si compartes avances con un facilitador.",
    block4SpeciesStageExample: "Para hogares con aves en postura, basta con seguir recolección diaria, destinos familiares y cuidado de bodega.",
    block5Checklist: [
      "Confirmar tu objetivo prioritario y una práctica concreta para iniciar.",
      "Acordar qué registro se revisará y con quién se comparte, si aplica.",
    ],
    block6PracticeTask: "Ajusta tus módulos activos y permisos de apoyo en Configuración de BioCorral según la escala y propósitos de tu unidad.",
    block7PracticeModuleHref: "/configuracion/modulos",
    block8FollowUpInsightFamily: "huevos",
    block9NetworkCategory: "programas",
    block10EditorialMeta: {
      version: "1.0.0",
      sources: ["Ruta Maestra BioCorral v0.2 · RM01.L04"],
      reviewedBy: "Equipo BioCorral",
      lastReviewedAt: "2026-12-03",
      appGuideSlug: "escala-y-modulos",
    },
    formacionLessonSlug: "dejar-lista-la-ruta-personal",
    formacionProgramSlug: FORMACION_FLAGSHIP_PROGRAM_SLUG,
  },
  {
    id: "RM02.L01",
    canonicalKey: "RM02.L01",
    legacyKey: null,
    moduleKey: "RM02",
    routeId: "tecnologia_campo",
    stageKey: "tramo_inicio",
    order: 3,
    title: "Saber qué unidad estoy mirando antes de registrar un dato",
    level: "L2_intro_gratis",
    durationMinutes: 4,
    purposes: ["hogar", "diversificacion", "ingresos", "sanidad_bienestar", "aprendizaje", "proyecto", "sostenibilidad"],
    species: ["gallina", "pollo", "codorniz", "pato", "conejo", "cuy"],
    block1FieldQuestion: "¿Estoy anotando sobre el predio completo, un lote específico o un animal individual?",
    block2LearningBenefit: "Elegir el lote exacto desde el primer toque evita duplicar corrales o mezclar datos de aves, pollos, patos, cuyes o conejos.",
    block3PlainExplanation: "Antes de capturar producción, alimento o sanidad, confirma si trabajas por lote (grupo manejado junto), por ubicación o por ejemplar, usando el mismo identificador siempre.",
    block4SpeciesStageExample: "Al recorrer galpón de ponedoras y poza de cuyes, seleccionar el nombre o código exacto de cada grupo en vez de crear un lote repetido.",
    block5Checklist: [
      "Confirmar nombre o código de lote existente antes de crear otro nuevo.",
      "Asociar la ubicación o corral correcto al registrar cualquier evento.",
    ],
    block6PracticeTask: "Abre tus lotes en BioCorral, confirma el identificador de cada especie y verifica su ubicación.",
    block7PracticeModuleHref: "/animales",
    block8FollowUpInsightFamily: "registro",
    block9NetworkCategory: "tecnicos",
    block10EditorialMeta: {
      version: "1.0.0",
      sources: ["Ruta Maestra BioCorral v0.2 · RM02.L01"],
      reviewedBy: "Equipo BioCorral",
      lastReviewedAt: "2026-12-03",
      appGuideSlug: "gestionar-gallinas",
    },
    formacionLessonSlug: "saber-que-unidad-estoy-mirando",
    formacionProgramSlug: FORMACION_FLAGSHIP_PROGRAM_SLUG,
  },
  {
    id: "RM02.L02",
    canonicalKey: "RM02.L02",
    legacyKey: null,
    moduleKey: "RM02",
    routeId: "tecnologia_campo",
    stageKey: "tramo_inicio",
    order: 4,
    title: "Registrar un hecho de campo una sola vez y volver a encontrarlo",
    level: "L2_intro_gratis",
    durationMinutes: 4,
    purposes: ["hogar", "ingresos", "aprendizaje", "proyecto"],
    species: ["gallina", "pollo", "codorniz", "pato", "conejo", "cuy"],
    block1FieldQuestion: "¿Qué dato mínimo necesito anotar hoy para no duplicar ni olvidar lo que pasó en el lote?",
    block2LearningBenefit: "Capturar unidad, fecha, lote y cantidad en un solo lugar evita conteos dobles y descuadres al final de la semana.",
    block3PlainExplanation: "Todo registro útil responde quién o qué, cuándo, cuánto y en qué unidad. Si te equivocas al anotar, se corrige el mismo movimiento sin volver a crearlo.",
    block4SpeciesStageExample: "Al recoger postura de la tarde, registrar el lote exacto en unidades antes de mezclar bandejas en bodega.",
    block5Checklist: [
      "Verificar que cada evento tiene fecha, lote y unidad correcta.",
      "Comprobar que puedes consultar el movimiento después en el historial sin repetirlo.",
    ],
    block6PracticeTask: "Registra un evento real de hoy en tu lote activo y ubícalo en el historial.",
    block7PracticeModuleHref: "/animales",
    block8FollowUpInsightFamily: "huevos",
    block9NetworkCategory: "tecnicos",
    block10EditorialMeta: {
      version: "1.0.0",
      sources: ["Ruta Maestra BioCorral v0.2 · RM02.L02"],
      reviewedBy: "Equipo BioCorral",
      lastReviewedAt: "2026-12-03",
      appGuideSlug: "gestionar-gallinas",
    },
    formacionLessonSlug: "registrar-un-hecho-y-comprobarlo",
    formacionProgramSlug: FORMACION_FLAGSHIP_PROGRAM_SLUG,
  },
  {
    id: "RM02.L03",
    canonicalKey: "RM02.L03",
    legacyKey: "esc-tech-offline-qr-v1",
    moduleKey: "RM02",
    routeId: "tecnologia_campo",
    stageKey: "tramo_inicio",
    order: 5,
    title: "Trabajar sin señal, usar placas QR y revisar pendientes",
    level: "L2_intro_gratis",
    durationMinutes: 4,
    purposes: ["aprendizaje", "proyecto", "hogar", "ingresos"],
    species: ["gallina", "pollo", "codorniz", "pato", "conejo", "cuy"],
    block1FieldQuestion: "¿Cómo registro sin internet en el galpón y confirmo después que todo subió sin duplicarse?",
    block2LearningBenefit: "Capturar en caliente evita olvidos y errores de cuaderno a fin de día; la confirmación sincronizada protege la trazabilidad.",
    block3PlainExplanation: "BioCorral guarda tus registros localmente cuando no hay datos y los sincroniza al detectar señal; si falla la red, distingue lo guardado en equipo de lo ya confirmado.",
    block4SpeciesStageExample: "En ronda por corrales sin cobertura celular, registra postura o salidas de bodega por código de lote o voz y verifica el estado al volver a zona Wi-Fi.",
    block5Checklist: [
      "Identificar la diferencia entre registro guardado local, pendiente y sincronizado.",
      "Verificar el lote correcto al escanear placa o elegir ubicación antes de guardar.",
    ],
    block6PracticeTask: "Abre el escáner o el kit de campo y verifica cómo quedan tus pendientes locales al recuperar señal.",
    block7PracticeModuleHref: "/escanear",
    block8FollowUpInsightFamily: "registro",
    block9NetworkCategory: "programas",
    block10EditorialMeta: {
      version: "1.0.0",
      sources: ["Manual Maestro Flujo Onbarding v2.3 §80", "Ruta Maestra v0.2 · RM02.L03"],
      reviewedBy: "Equipo BioCorral",
      lastReviewedAt: "2026-12-03",
      appGuideSlug: "modo-offline-voz",
    },
    formacionLessonSlug: "seguir-trabajando-cuando-no-hay-senal",
    formacionProgramSlug: FORMACION_FLAGSHIP_PROGRAM_SLUG,
  },
  {
    id: "RM02.L04",
    canonicalKey: "RM02.L04",
    legacyKey: null,
    moduleKey: "RM02",
    routeId: "tecnologia_campo",
    stageKey: "tramo_inicio",
    order: 6,
    title: "Convertir el registro diario en un hábito con una pregunta útil",
    level: "L3_microleccion",
    durationMinutes: 4,
    purposes: ["aprendizaje", "ingresos", "hogar", "proyecto"],
    species: ["gallina", "pollo", "codorniz", "pato", "conejo", "cuy"],
    block1FieldQuestion: "¿Para qué pregunta concreta de mi granja estoy anotando este dato hoy?",
    block2LearningBenefit: "Registrar al momento útil y consultar una respuesta propia evita llenar casillas por obligación y luego abandonar el cuaderno.",
    block3PlainExplanation: "Un hábito de captura solo dura cuando ahorra trabajo: fija una hora del día para anotar y usa el historial cada semana para decidir compras, destinos o ventas.",
    block4SpeciesStageExample: "Al recoger huevos en postura o pesar pollos cada viernes, anotar en caliente y mirar el resumen semanal para saber si alcanza el concentrado.",
    block5Checklist: [
      "Definir en qué momento exacto del día se registra sin esperar al fin de semana.",
      "Consultar al menos una respuesta propia en el historial tras completar 7 días.",
    ],
    block6PracticeTask: "Revisa el tablero de continuidad y comprueba cuántas semanas llevas respondiendo tu pregunta clave.",
    block7PracticeModuleHref: "/analisis/adopcion",
    block8FollowUpInsightFamily: "registro",
    block9NetworkCategory: "formacion",
    block10EditorialMeta: {
      version: "1.0.0",
      sources: ["Ruta Maestra BioCorral v0.2 · RM02.L04"],
      reviewedBy: "Equipo BioCorral",
      lastReviewedAt: "2026-12-03",
      appGuideSlug: "kpis-reportes",
    },
    formacionLessonSlug: "convertir-el-registro-en-un-habito",
    formacionProgramSlug: FORMACION_FLAGSHIP_PROGRAM_SLUG,
  },
  {
    id: "RM03.L01",
    canonicalKey: "RM03.L01",
    legacyKey: "esc-manejo-espacio-v1",
    moduleKey: "RM03",
    routeId: "manejo_bienestar",
    stageKey: "tramo_operacion",
    order: 7,
    title: "Cómo revisar el espacio y bienestar donde viven mis animales",
    level: "L2_intro_gratis",
    durationMinutes: 4,
    purposes: ["hogar", "aprendizaje", "sanidad_bienestar", "diversificacion"],
    species: ["gallina", "pollo", "codorniz", "pato", "conejo", "cuy"],
    block1FieldQuestion: "¿Están cómodos mis animales con el espacio, agua y aire que tienen hoy?",
    block2LearningBenefit: "Detectar hacinamiento o bebederos mal regulados previene picaje, caídas de postura y enfermedades.",
    block3PlainExplanation: "Un animal con agua fresca a la altura correcta y suficiente espacio por metro cuadrado aprovecha mejor el alimento y enferma mucho menos.",
    block4SpeciesStageExample: "En gallinas ponedoras en piso verifica densidad recomendada y altura de bebederos al nivel del dorso; en cuyes o conejos revisa cama seca y ventilación sin corrientes directas.",
    block5Checklist: [
      "Agua limpia y bebederos al alcance de todos los animales sin charcos en la cama.",
      "Sin olor fuerte a amoníaco ni animales amontonados en una esquina por frío o calor.",
      "Espacio suficiente para comer al mismo tiempo sin peleas ni picaje.",
    ],
    block6PracticeTask: "Haz una ronda por el galpón o corral principal, verifica altura de agua o cama y actualiza la ubicación.",
    block7PracticeModuleHref: "/ubicaciones",
    block8FollowUpInsightFamily: "reproduccion",
    block9NetworkCategory: "tecnicos",
    block10EditorialMeta: {
      version: "1.0.0",
      sources: ["Manual Maestro Flujo Onbarding v2.3 §80", "Guías de bienestar ICA por especie"],
      reviewedBy: "Equipo BioCorral",
      lastReviewedAt: "2026-12-03",
      normCode: "Res. ICA 3651 / Bienestar Animal",
      appGuideSlug: "lugares-manejo",
    },
    formacionLessonSlug: "leer-el-espacio-como-lo-usan-los-animales",
    formacionProgramSlug: FORMACION_FLAGSHIP_PROGRAM_SLUG,
  },
  {
    id: "RM03.L02",
    canonicalKey: "RM03.L02",
    legacyKey: null,
    moduleKey: "RM03",
    routeId: "manejo_bienestar",
    stageKey: "tramo_operacion",
    order: 8,
    title: "Inspeccionar bebederos, comederos y equipos con una lista corta",
    level: "L3_microleccion",
    durationMinutes: 4,
    purposes: ["sanidad_bienestar", "diversificacion", "hogar"],
    species: ["gallina", "pollo", "codorniz", "pato", "conejo", "cuy"],
    block1FieldQuestion: "¿Qué equipo dañado, fuga o falla de acceso requiere arreglo urgente antes de afectar el lote?",
    block2LearningBenefit: "Distinguir daño físico, problema de acceso y rutina de mantenimiento ordena prioridades sin comprar equipos nuevos innecesarios.",
    block3PlainExplanation: "Una revisión corta por galpón, poza o jaula ubica bebederos con goteo, mallas rotas o cortinas sueltas, asigna prioridad según riesgo y anota quién corrige.",
    block4SpeciesStageExample: "Revisar niples o campanas en pollos y gallinas, drenaje en patos, y pisos o comederos elevados en conejos y cuyes.",
    block5Checklist: [
      "Señalar ubicación exacta, daño o bloqueo observado y nivel de urgencia.",
      "Confirmar qué ajuste es de rutina diaria y cuál exige apoyo técnico o eléctrico.",
    ],
    block6PracticeTask: "Registra hoy una revisión o tarea preventiva en el módulo de mantenimiento de BioCorral.",
    block7PracticeModuleHref: "/operaciones/mantenimiento",
    block8FollowUpInsightFamily: "sanidad",
    block9NetworkCategory: "tecnicos",
    block10EditorialMeta: {
      version: "1.0.0",
      sources: ["Ruta Maestra BioCorral v0.2 · RM03.L02"],
      reviewedBy: "Equipo BioCorral",
      lastReviewedAt: "2026-12-03",
      appGuideSlug: "mantenimiento",
    },
    formacionLessonSlug: "inspeccionar-equipos-y-rutinas",
    formacionProgramSlug: FORMACION_FLAGSHIP_PROGRAM_SLUG,
  },
  {
    id: "RM04.L01",
    canonicalKey: "RM04.L01",
    legacyKey: null,
    moduleKey: "RM04",
    routeId: "nutricion_bodega",
    stageKey: "tramo_operacion",
    order: 9,
    title: "Reconocer qué alimento usa cada lote y en qué unidad se mide",
    level: "L2_intro_gratis",
    durationMinutes: 4,
    purposes: ["diversificacion", "ingresos", "sostenibilidad", "hogar"],
    species: ["gallina", "pollo", "codorniz", "pato", "conejo", "cuy"],
    block1FieldQuestion: "¿Qué alimento o forraje corresponde a la etapa actual de cada lote y cómo lo estoy midiendo?",
    block2LearningBenefit: "Unir lote, etapa productiva e insumo en la misma unidad evita subalimentar etapas de crecimiento o mezclar consumos entre especies.",
    block3PlainExplanation: "No es lo mismo servir por baldes al ojo que medir en kilogramos reales: cada lote (iniciación, levante, postura o ceba) anota el insumo específico recibido.",
    block4SpeciesStageExample: "Separar alimento de postura en gallinas/patos frente a engorde en pollos y forraje verde oreado más balanceado en cuyes y conejos.",
    block5Checklist: [
      "Confirmar nombre del insumo, lote exacto y etapa antes de servir.",
      "Diferenciar alimento ofrecido en tolva frente a cantidad realmente pesada.",
    ],
    block6PracticeTask: "Registra el suministro diario de alimento verificando el lote y unidad en BioCorral.",
    block7PracticeModuleHref: "/produccion/alimentacion",
    block8FollowUpInsightFamily: "alimentacion",
    block9NetworkCategory: "proveedores",
    block10EditorialMeta: {
      version: "1.0.0",
      sources: ["Ruta Maestra BioCorral v0.2 · RM04.L01"],
      reviewedBy: "Equipo BioCorral",
      lastReviewedAt: "2026-12-03",
      appGuideSlug: "inventario-alimentos",
    },
    formacionLessonSlug: "reconocer-que-se-usa-y-quien-lo-usa",
    formacionProgramSlug: FORMACION_FLAGSHIP_PROGRAM_SLUG,
  },
  {
    id: "RM04.L02",
    canonicalKey: "RM04.L02",
    legacyKey: "esc-nutricion-comederos-v1",
    moduleKey: "RM04",
    routeId: "nutricion_bodega",
    stageKey: "tramo_operacion",
    order: 10,
    title: "Cómo identificar desperdicio en comederos y cuadrar la bodega",
    level: "L2_intro_gratis",
    durationMinutes: 5,
    purposes: ["hogar", "ingresos", "sostenibilidad", "diversificacion"],
    species: ["gallina", "pollo", "codorniz", "pato", "conejo", "cuy"],
    block1FieldQuestion: "¿El alimento está llegando realmente al animal o se pierde en la cama y la bodega?",
    block2LearningBenefit: "Bajar desperdicio en tolvas y cuadrar existencias evita sobrecostos y cambios bruscos de dieta.",
    block3PlainExplanation: "Gran parte del costo diario está en la comida. Llenar comederos por encima de un tercio o no conciliar bultos físicos frente al registro dispara pérdidas silenciosas.",
    block4SpeciesStageExample: "En aves regula la tolva al nivel del dorso y llénala máximo a 1/3; en conejos y cuyes orea el forraje verde antes de servir y rota el concentrado por orden de entrada.",
    block5Checklist: [
      "Comederos regulados a la altura del dorso y sin alimento regado en la cama.",
      "Conteo físico de bultos comparado en una sola unidad frente al saldo en sistema.",
      "Diferencias documentadas con ajuste o investigación antes de pedir reposición.",
    ],
    block6PracticeTask: "Cuenta un insumo en bodega hoy, coteja contra el saldo y registra el ajuste real.",
    block7PracticeModuleHref: "/inventarios/alimentacion",
    block8FollowUpInsightFamily: "alimentacion",
    block9NetworkCategory: "proveedores",
    block10EditorialMeta: {
      version: "1.0.0",
      sources: ["Manual Maestro Flujo Onbarding v2.3 §80", "Protocolo de manejo de bodega agropecuaria"],
      reviewedBy: "Equipo BioCorral",
      lastReviewedAt: "2026-12-03",
      appGuideSlug: "alimentar-aves",
    },
    formacionLessonSlug: "hacer-un-conteo-y-cuadrar-bodega",
    formacionProgramSlug: FORMACION_FLAGSHIP_PROGRAM_SLUG,
  },
  {
    id: "RM04.L03",
    canonicalKey: "RM04.L03",
    legacyKey: null,
    moduleKey: "RM04",
    routeId: "nutricion_bodega",
    stageKey: "tramo_operacion",
    order: 11,
    title: "Calcular cuántos días alcanza el alimento antes de quedar sin stock",
    level: "L3_microleccion",
    durationMinutes: 5,
    purposes: ["ingresos", "sostenibilidad", "diversificacion"],
    species: ["gallina", "pollo", "codorniz", "pato", "conejo", "cuy"],
    block1FieldQuestion: "¿Para cuántos días reales alcanza la existencia en bodega frente al tiempo que tarda el pedido?",
    block2LearningBenefit: "Cruzar saldo utilizable contra consumo diario previene compras de pánico y cortes bruscos de alimento.",
    block3PlainExplanation: "Dividir los kilos útiles disponibles en bodega por el consumo diario medido del lote entrega la cobertura estimada; si el proveedor tarda 4 días, debes pedir antes de bajar de ese umbral.",
    block4SpeciesStageExample: "Con 120 kg de concentrado útiles y 15 kg/día entre lotes de pollos y ponedoras, tienes 8 días cubiertos: pide cuando queden 60 kg.",
    block5Checklist: [
      "Dividir solo existencia física utilizable entre consumo diario real medido.",
      "Comparar los días de cobertura frente al plazo real de entrega del proveedor.",
    ],
    block6PracticeTask: "Consulta el saldo de insumos en bodega y define tu punto mínimo de reposición.",
    block7PracticeModuleHref: "/inventarios/insumos",
    block8FollowUpInsightFamily: "alimentacion",
    block9NetworkCategory: "proveedores",
    block10EditorialMeta: {
      version: "1.0.0",
      sources: ["Ruta Maestra BioCorral v0.2 · RM04.L03"],
      reviewedBy: "Equipo BioCorral",
      lastReviewedAt: "2026-12-03",
      appGuideSlug: "inventario-insumos",
    },
    formacionLessonSlug: "calcular-cuantos-dias-alcanza",
    formacionProgramSlug: FORMACION_FLAGSHIP_PROGRAM_SLUG,
  },
  {
    id: "RM04.L04",
    canonicalKey: "RM04.L04",
    legacyKey: null,
    moduleKey: "RM04",
    routeId: "nutricion_bodega",
    stageKey: "tramo_operacion",
    order: 12,
    title: "Verificar acceso al agua limpia y cerrar cada falla reportada",
    level: "L3_microleccion",
    durationMinutes: 4,
    purposes: ["sanidad_bienestar", "sostenibilidad", "hogar"],
    species: ["gallina", "pollo", "codorniz", "pato", "conejo", "cuy"],
    block1FieldQuestion: "¿Todos los lotes acceden hoy a agua limpia sin obstrucciones ni fugas pendientes por cerrar?",
    block2LearningBenefit: "Detectar temprano cortes, tanques sucios o válvulas tapadas protege consumo, digestión y bienestar antes de bajar postura o ganancia.",
    block3PlainExplanation: "Al revisar puntos de agua se distingue obstrucción o fuga física (reparable en sitio) frente a sospecha de calidad o turbidez (se escala al técnico). Toda falla anotada debe tener cierre verificado.",
    block4SpeciesStageExample: "Revisar presión en niples de gallinas o pollos, bebederos pesados sin barro en patos y chupos limpios en jaulas de conejos o cuyes.",
    block5Checklist: [
      "Registrar hora, ubicación y tipo de novedad observada en bebederos o tubería.",
      "Confirmar cierre físico del arreglo o derivación técnica si hay duda de calidad.",
    ],
    block6PracticeTask: "Reporta cualquier incidencia de agua o infraestructura y verifica su cierre en fallas.",
    block7PracticeModuleHref: "/configuracion/fallas",
    block8FollowUpInsightFamily: "sanidad",
    block9NetworkCategory: "tecnicos",
    block10EditorialMeta: {
      version: "1.0.0",
      sources: ["Ruta Maestra BioCorral v0.2 · RM04.L04"],
      reviewedBy: "Equipo BioCorral",
      lastReviewedAt: "2026-12-03",
      appGuideSlug: "reportar-fallas",
    },
    formacionLessonSlug: "verificar-acceso-al-agua-y-cerrar-una-incidencia",
    formacionProgramSlug: FORMACION_FLAGSHIP_PROGRAM_SLUG,
  },
  {
    id: "RM05.L01",
    canonicalKey: "RM05.L01",
    legacyKey: "esc-sanidad-observacion-v1",
    moduleKey: "RM05",
    routeId: "sanidad_bioseguridad",
    stageKey: "tramo_operacion",
    order: 13,
    title: "Qué observar ante cambios y cómo activar bioseguridad",
    level: "L0_esencial",
    durationMinutes: 4,
    purposes: ["hogar", "ingresos", "sanidad_bienestar", "aprendizaje", "proyecto"],
    species: ["gallina", "pollo", "codorniz", "pato", "conejo", "cuy"],
    block1FieldQuestion: "¿Qué señales tempranas debo anotar y cuándo detener venta o consumo por tiempo de retiro?",
    block2LearningBenefit: "Separar a tiempo animales con cambio de comportamiento y respetar tiempos de retiro protege al hogar y a compradores.",
    block3PlainExplanation: "Ante decaimiento, pluma erizada o mortalidad súbita conviene anotar la observación exacta con lote y fecha sin adivinar diagnósticos clínicos ni medicar por cuenta propia.",
    block4SpeciesStageExample: "Si aplicas antiparasitario o antibiótico bajo indicación veterinaria, registra el tratamiento y el retiro para bloquear entregas hasta cumplir los días.",
    block5Checklist: [
      "Observación descrita por fecha, lote, síntomas visibles y cuántos animales afecta.",
      "Punto de desinfección o restricción de acceso aplicado antes de entrar a otro corral.",
      "Contacto técnico definido para escalar si los signos persisten.",
    ],
    block6PracticeTask: "Verifica hoy la bitácora sanitaria y revisa que no haya tratamientos con retiro vencido o sin registrar.",
    block7PracticeModuleHref: "/sanidad/bioseguridad",
    block8FollowUpInsightFamily: "sanidad",
    block9NetworkCategory: "tecnicos",
    block10EditorialMeta: {
      version: "1.0.0",
      sources: ["Manual Maestro Flujo Onbarding v2.3 §80", "Ruta Maestra v0.2 · RM05.L01"],
      reviewedBy: "Equipo BioCorral",
      lastReviewedAt: "2026-12-03",
      normCode: "Res. ICA 3651 / Tiempos de retiro",
      appGuideSlug: "plan-sanitario",
    },
    formacionLessonSlug: "reconocer-el-cambio-y-describirlo",
    formacionProgramSlug: FORMACION_FLAGSHIP_PROGRAM_SLUG,
  },
  {
    id: "RM05.L02",
    canonicalKey: "RM05.L02",
    legacyKey: null,
    moduleKey: "RM05",
    routeId: "sanidad_bioseguridad",
    stageKey: "tramo_operacion",
    order: 14,
    title: "Controlar entradas de personas, calzado y materiales al lote",
    level: "L0_esencial",
    durationMinutes: 4,
    purposes: ["sanidad_bienestar", "proyecto"],
    species: ["gallina", "pollo", "codorniz", "pato", "conejo", "cuy"],
    block1FieldQuestion: "¿Por dónde entran personas, bandejas usadas o vehículos a mis corrales sin barrera mínima?",
    block2LearningBenefit: "Cerrar pasos innecesarios y respetar cambio o desinfección de calzado corta la principal ruta de entrada de patógenos entre predios.",
    block3PlainExplanation: "La bioseguridad cotidiana vive en el recorrido real: definir una puerta única, impedir el paso de cubetas o jaulas prestadas sucias y mantener un punto de desinfección acordado.",
    block4SpeciesStageExample: "Pediluvio o cambio de botas antes de entrar a galpones de pollos o ponedoras y evitar acceso de perros/aves silvestres a corrales de patos, cuyes y conejos.",
    block5Checklist: [
      "Identificar los puntos por donde entran personas, empaques o animales externos.",
      "Mantener vigente un filtro concreto acordado por quienes trabajan en el predio.",
    ],
    block6PracticeTask: "Registra el punto de control de bioseguridad y valida los accesos activos en tu granja.",
    block7PracticeModuleHref: "/sanidad/bioseguridad",
    block8FollowUpInsightFamily: "sanidad",
    block9NetworkCategory: "tecnicos",
    block10EditorialMeta: {
      version: "1.0.0",
      sources: ["Ruta Maestra BioCorral v0.2 · RM05.L02"],
      reviewedBy: "Equipo BioCorral",
      lastReviewedAt: "2026-12-03",
      appGuideSlug: "bioseguridad-bienestar",
    },
    formacionLessonSlug: "ver-como-entran-personas-y-materiales",
    formacionProgramSlug: FORMACION_FLAGSHIP_PROGRAM_SLUG,
  },
  {
    id: "RM05.L03",
    canonicalKey: "RM05.L03",
    legacyKey: null,
    moduleKey: "RM05",
    routeId: "sanidad_bioseguridad",
    stageKey: "tramo_operacion",
    order: 15,
    title: "Sostener la rutina preventiva acordada con verificación visible",
    level: "L3_microleccion",
    durationMinutes: 5,
    purposes: ["sanidad_bienestar", "aprendizaje", "ingresos"],
    species: ["gallina", "pollo", "codorniz", "pato", "conejo", "cuy"],
    block1FieldQuestion: "¿Quién ejecuta la rutina de limpieza o prevención pactada y cómo queda comprobado que sí se hizo?",
    block2LearningBenefit: "Una práctica sanitaria que tiene señal de inicio, responsable y marca visible se cumple incluso cuando rota quien atiende la granja.",
    block3PlainExplanation: "Tanto la limpieza de bebederos, recambio de solución desinfectante o revisión de retiro requiere quedar anotada con fecha, responsable y novedad; jamás se asume hecha de memoria.",
    block4SpeciesStageExample: "Confirmar en el calendario sanitario el lavado y desinfección de bebederos de aves/patos o limpieza de bandejas/pozas de cuyes y conejos.",
    block5Checklist: [
      "Definir responsable, frecuencia y verificación física visible de la rutina.",
      "Anotar cualquier omisión para ajustar horarios reales sin inventar cumplimiento.",
    ],
    block6PracticeTask: "Consulta el calendario de rutinas y marca la ejecución observada del día.",
    block7PracticeModuleHref: "/sanidad/calendario",
    block8FollowUpInsightFamily: "sanidad",
    block9NetworkCategory: "tecnicos",
    block10EditorialMeta: {
      version: "1.0.0",
      sources: ["Ruta Maestra BioCorral v0.2 · RM05.L03"],
      reviewedBy: "Equipo BioCorral",
      lastReviewedAt: "2026-12-03",
      appGuideSlug: "calendario-rutinas",
    },
    formacionLessonSlug: "ejecutar-una-rutina-pactada",
    formacionProgramSlug: FORMACION_FLAGSHIP_PROGRAM_SLUG,
  },
  {
    id: "RM05.L04",
    canonicalKey: "RM05.L04",
    legacyKey: null,
    moduleKey: "RM05",
    routeId: "sanidad_bioseguridad",
    stageKey: "tramo_operacion",
    order: 16,
    title: "Enviar un aviso sanitario temprano con lote, fecha y seguimiento",
    level: "L3_microleccion",
    durationMinutes: 4,
    purposes: ["sanidad_bienestar", "aprendizaje"],
    species: ["gallina", "pollo", "codorniz", "pato", "conejo", "cuy"],
    block1FieldQuestion: "¿Qué datos exactos necesita el veterinario o técnico para actuar rápido sin adivinar?",
    block2LearningBenefit: "Reportar fecha, lote afectado, bajas/signos visibles y aislamiento aplicado acelera la respuesta profesional y evita brotes.",
    block3PlainExplanation: "Un aviso útil describe los hechos concretos, anota a quién y por qué canal se envió y deja visible la siguiente instrucción indicada; nunca sustituye valoración médica veterinaria.",
    block4SpeciesStageExample: "Al registrar alertas de mortalidad o caída brusca en pollos, gallinas, cuyes o conejos, bloquear salida del lote hasta recibir concepto técnico.",
    block5Checklist: [
      "Incluir lote, fecha, cantidad afectada, signos visibles y medida inmediata de aislamiento.",
      "Dejar registrada hora de aviso, contacto receptor y seguimiento pactado.",
    ],
    block6PracticeTask: "Verifica la pantalla de alertas sanitarias y revisa los canales de aviso vigentes.",
    block7PracticeModuleHref: "/sanidad/alertas",
    block8FollowUpInsightFamily: "mortalidad",
    block9NetworkCategory: "tecnicos",
    block10EditorialMeta: {
      version: "1.0.0",
      sources: ["Ruta Maestra BioCorral v0.2 · RM05.L04"],
      reviewedBy: "Equipo BioCorral",
      lastReviewedAt: "2026-12-03",
      appGuideSlug: "alertas-mortalidad",
    },
    formacionLessonSlug: "avisar-y-dejar-seguimiento",
    formacionProgramSlug: FORMACION_FLAGSHIP_PROGRAM_SLUG,
  },
  {
    id: "RM06.L01",
    canonicalKey: "RM06.L01",
    legacyKey: "esc-produccion-lectura-v1",
    moduleKey: "RM06",
    routeId: "produccion_calidad",
    stageKey: "tramo_operacion",
    order: 17,
    title: "Cómo registrar y leer la producción real sin sesgos",
    level: "L3_microleccion",
    durationMinutes: 5,
    purposes: ["hogar", "ingresos", "proyecto"],
    species: ["gallina", "pollo", "codorniz", "pato", "conejo", "cuy"],
    block1FieldQuestion: "¿Cuántas unidades aptas se produjeron realmente hoy frente a lo esperado en este lote?",
    block2LearningBenefit: "Medir en la misma unidad y distinguir producción bruta de producto apto evita ilusiones o alarmas falsas.",
    block3PlainExplanation: "Un día con menos recolección puede deberse a hora distinta de recogida, aves que aún inician postura o rotura; siempre se lee sobre las unidades aptas del mismo lote y periodo.",
    block4SpeciesStageExample: "En gallinas ponedoras clasifica huevos limpios/aptos aparte de fisurados para comparar contra el número real de aves en postura.",
    block5Checklist: [
      "Conteo o pesaje anotado con unidad comparable, fecha y lote.",
      "Diferencia clara entre total recogido y producto apto para uso o venta.",
    ],
    block6PracticeTask: "Registra la recolección o pesaje de hoy indicando el lote exacto y unidades aptas.",
    block7PracticeModuleHref: "/produccion/huevos",
    block8FollowUpInsightFamily: "huevos",
    block9NetworkCategory: "proveedores",
    block10EditorialMeta: {
      version: "1.0.0",
      sources: ["Manual Maestro Flujo Onbarding v2.3 §80", "NTC 1240"],
      reviewedBy: "Equipo BioCorral",
      lastReviewedAt: "2026-12-03",
      normCode: "NTC 1240",
      appGuideSlug: "recoger-huevos",
    },
    formacionLessonSlug: "registrar-lo-que-realmente-se-produjo",
    formacionProgramSlug: FORMACION_FLAGSHIP_PROGRAM_SLUG,
  },
  {
    id: "RM06.L02",
    canonicalKey: "RM06.L02",
    legacyKey: null,
    moduleKey: "RM06",
    routeId: "produccion_calidad",
    stageKey: "tramo_operacion",
    order: 18,
    title: "Clasificar y rotar primero lo que entró primero sin perder la pista",
    level: "L3_microleccion",
    durationMinutes: 4,
    purposes: ["ingresos", "proyecto", "diversificacion"],
    species: ["gallina", "pollo", "codorniz", "pato", "conejo", "cuy"],
    block1FieldQuestion: "¿Cómo ordeno partidas por fecha y categoría para entregar primero lo más antiguo sin mezclar calidades?",
    block2LearningBenefit: "Aplicar criterio PEPS (primero en entrar, primero en salir) y rotular por fecha evita envejecimiento en bodega y rechazos de clientes.",
    block3PlainExplanation: "Clasificar según una regla única del proyecto y etiquetar cada bandeja o empaque con fecha y lote permite repetir el orden aunque otra persona despache mañana.",
    block4SpeciesStageExample: "Rotular cubetas de huevo de gallina/pato por calibre y fecha de postura, o lotes de canal de pollo, cuy o conejo por fecha de beneficio.",
    block5Checklist: [
      "Cada partida separada por categoría repetible y rotulada con fecha y lote.",
      "Despacho organizado bajo orden PEPS sin mezclar fechas distintas en la misma caja.",
    ],
    block6PracticeTask: "Revisa tus existencias en inventario y ordena salidas por fecha más antigua primero.",
    block7PracticeModuleHref: "/inventarios/huevos",
    block8FollowUpInsightFamily: "huevos",
    block9NetworkCategory: "compradores",
    block10EditorialMeta: {
      version: "1.0.0",
      sources: ["Ruta Maestra BioCorral v0.2 · RM06.L02"],
      reviewedBy: "Equipo BioCorral",
      lastReviewedAt: "2026-12-03",
      appGuideSlug: "inventario-huevos",
    },
    formacionLessonSlug: "clasificar-y-ordenar-sin-perder-la-pista",
    formacionProgramSlug: FORMACION_FLAGSHIP_PROGRAM_SLUG,
  },
  {
    id: "RM06.L03",
    canonicalKey: "RM06.L03",
    legacyKey: null,
    moduleKey: "RM06",
    routeId: "produccion_calidad",
    stageKey: "tramo_operacion",
    order: 19,
    title: "Conciliar lo producido con su destino sin doble conteo",
    level: "L3_microleccion",
    durationMinutes: 5,
    purposes: ["hogar", "ingresos", "proyecto"],
    species: ["gallina", "pollo", "codorniz", "pato", "conejo", "cuy"],
    block1FieldQuestion: "¿Cuadra todo lo producido esta semana entre consumo en casa, venta, reserva y faltantes?",
    block2LearningBenefit: "Cerrar el balance de salidas evita perder inventario silenciosamente o contar dos veces un mismo lote.",
    block3PlainExplanation: "Cada unidad que entra a inventario solo puede tener un destino: hogar, venta, otro destino, pérdida o saldo actual. Si el total no cuadra, se revisa antes de vender o prometer entregas.",
    block4SpeciesStageExample: "Al cierre de la semana, compara la postura acumulada de un galpón contra las bandejas usadas en casa, vendidas y disponibles.",
    block5Checklist: [
      "Destinos separados sin duplicar entre autoconsumo y venta.",
      "Saldo físico en bodega verificado contra el balance calculado.",
    ],
    block6PracticeTask: "Revisa el balance de inventario de hoy y confirma si el saldo coincide con lo físico.",
    block7PracticeModuleHref: "/inventarios/balance",
    block8FollowUpInsightFamily: "huevos",
    block9NetworkCategory: "compradores",
    block10EditorialMeta: {
      version: "1.0.0",
      sources: ["Ruta Maestra BioCorral v0.2 · RM06.L03"],
      reviewedBy: "Equipo BioCorral",
      lastReviewedAt: "2026-12-03",
      appGuideSlug: "balance-inventarios",
    },
    formacionLessonSlug: "conciliar-lo-producido-con-su-destino",
    formacionProgramSlug: FORMACION_FLAGSHIP_PROGRAM_SLUG,
  },
  {
    id: "RM06.L04",
    canonicalKey: "RM06.L04",
    legacyKey: null,
    moduleKey: "RM06",
    routeId: "produccion_calidad",
    stageKey: "tramo_operacion",
    order: 20,
    title: "Rastrear una partida de vuelta con lote, fecha y destino",
    level: "L4_ruta",
    durationMinutes: 5,
    purposes: ["hogar", "ingresos", "proyecto"],
    species: ["gallina", "pollo", "codorniz", "pato", "conejo", "cuy"],
    block1FieldQuestion: "¿Puede otra persona reconstruir de qué lote y fecha salió una entrega o venta con mis registros?",
    block2LearningBenefit: "Verificar que una partida se puede rastrear de regreso evita reclamos sin respaldo y errores al mezclar lotes.",
    block3PlainExplanation: "La trazabilidad práctica no exige papeles complejos: basta con que fecha, código de lote, clasificación y destino coincidan entre el inventario físico y el registro.",
    block4SpeciesStageExample: "Elegir una entrega de huevos o carne de la última semana y confirmar en BioCorral qué lote la produjo y quién la recibió.",
    block5Checklist: [
      "Identificar lote de origen, fecha de recolección o salida y cantidad apta.",
      "Comprobar que un compañero o técnico puede reconstruir el caso sin preguntar datos ocultos.",
    ],
    block6PracticeTask: "Consulta una salida reciente de inventario y verifica su lote y fecha de origen.",
    block7PracticeModuleHref: "/inventarios/huevos",
    block8FollowUpInsightFamily: "huevos",
    block9NetworkCategory: "compradores",
    block10EditorialMeta: {
      version: "1.0.0",
      sources: ["Ruta Maestra BioCorral v0.2 · RM06.L04"],
      reviewedBy: "Equipo BioCorral",
      lastReviewedAt: "2026-12-03",
      appGuideSlug: "inventario-huevos",
    },
    formacionLessonSlug: "rastrear-una-partida-de-vuelta",
    formacionProgramSlug: FORMACION_FLAGSHIP_PROGRAM_SLUG,
  },
  {
    id: "RM07.L02",
    canonicalKey: "RM07.L02",
    legacyKey: null,
    moduleKey: "RM07",
    routeId: "reproduccion_reemplazo",
    stageKey: "tramo_operacion",
    order: 21,
    title: "Preparar procedencia, cuarentena y calendario antes de ingresar lote",
    level: "L3_microleccion",
    durationMinutes: 5,
    purposes: ["diversificacion", "sanidad_bienestar"],
    species: ["gallina", "pollo", "codorniz", "pato", "conejo", "cuy"],
    block1FieldQuestion: "¿Están listas la identidad, cama limpia, alimentación inicial y cuarentena antes de recibir animales nuevos?",
    block2LearningBenefit: "Preparar el espacio y exigir procedencia verificada antes de traer pollitas, gazapos o reproductores evita contagios y mortalidad inicial.",
    block3PlainExplanation: "Ningún lote nuevo entra improvisadamente: se confirma origen sanitario, espacio desinfectado y descansado, agua/alimento listo para la edad exacta y quién recibe el lote.",
    block4SpeciesStageExample: "Alistar criadora y agua tibia antes de recibir pollitos o paticos; revisar jaulas desinfectadas y forraje oreado antes de ingresar cuyes o conejos.",
    block5Checklist: [
      "Confirmar procedencia, fecha esperada y condiciones físicas listas antes del ingreso.",
      "Definir condición de freno: si falta espacio o aislamiento, no ingresar el lote aún.",
    ],
    block6PracticeTask: "Registra la próxima incorporación en tu plan de parvada y verifica los preparativos previos.",
    block7PracticeModuleHref: "/produccion/plan-parvada",
    block8FollowUpInsightFamily: "reproduccion",
    block9NetworkCategory: "tecnicos",
    block10EditorialMeta: {
      version: "1.0.0",
      sources: ["Ruta Maestra BioCorral v0.2 · RM07.L02"],
      reviewedBy: "Equipo BioCorral",
      lastReviewedAt: "2026-12-03",
      appGuideSlug: "plan-parvada",
    },
    formacionLessonSlug: "preparar-un-ciclo-o-una-incorporacion",
    formacionProgramSlug: FORMACION_FLAGSHIP_PROGRAM_SLUG,
  },
  {
    id: "RM07.L03",
    canonicalKey: "RM07.L03",
    legacyKey: null,
    moduleKey: "RM07",
    routeId: "reproduccion_reemplazo",
    stageKey: "tramo_operacion",
    order: 22,
    title: "Seguir hitos de reproducción e incubación sin confundir calendarios",
    level: "L3_microleccion",
    durationMinutes: 5,
    purposes: ["sanidad_bienestar", "diversificacion"],
    species: ["gallina", "pato", "codorniz", "conejo", "cuy"],
    block1FieldQuestion: "¿En qué día o hito real va cada cohorte y qué señal exige revisar o detener a tiempo?",
    block2LearningBenefit: "Separar lo previsto de lo observado evita traslapes de lotes, mortalidades por descuido térmico y confusión entre cohortes.",
    block3PlainExplanation: "Cada lote o tanda reproductiva lleva sus propias fechas de inicio, revisión (ovoscopia, destete o traslado) y anomalías observadas.",
    block4SpeciesStageExample: "En incubación registra día 7/14 y eclosión por tanda; en cuyes o conejos anota monta, parto probable y fecha real de destete sin mezclar camadas.",
    block5Checklist: [
      "Lote o cohorte identificado con fecha de inicio y calendario de especie.",
      "Diferencia anotada entre fecha prevista y hito realmente observado.",
    ],
    block6PracticeTask: "Consulta el plan de parvada o calendario reproductivo y actualiza el próximo hito.",
    block7PracticeModuleHref: "/produccion/incubacion",
    block8FollowUpInsightFamily: "incubacion",
    block9NetworkCategory: "tecnicos",
    block10EditorialMeta: {
      version: "1.0.0",
      sources: ["Ruta Maestra BioCorral v0.2 · RM07.L03"],
      reviewedBy: "Equipo BioCorral",
      lastReviewedAt: "2026-12-03",
      appGuideSlug: "incubacion",
    },
    formacionLessonSlug: "seguir-hitos-sin-confundir-calendarios",
    formacionProgramSlug: FORMACION_FLAGSHIP_PROGRAM_SLUG,
  },
  {
    id: "RM08.L01",
    canonicalKey: "RM08.L01",
    legacyKey: null,
    moduleKey: "RM08",
    routeId: "autoconsumo_familiar",
    stageKey: "tramo_decisiones",
    order: 23,
    title: "Nombrar los destinos del producto en casa sin duplicar registros",
    level: "L2_intro_gratis",
    durationMinutes: 4,
    purposes: ["hogar"],
    species: ["gallina", "pollo", "codorniz", "pato", "conejo", "cuy"],
    block1FieldQuestion: "¿Qué parte de lo que recogimos hoy queda en el hogar, qué se reserva y qué va a otro destino?",
    block2LearningBenefit: "Separar el autoconsumo familiar del saldo disponible evita creer que falta producto o que se vendió todo.",
    block3PlainExplanation: "En las granjas familiares, una porción importante va directo a la mesa. Nombrar quién decide y anotar ese destino permite valorar el aporte real sin confundirlo con dinero en caja.",
    block4SpeciesStageExample: "Anotar por la tarde los huevos apartados para desayuno/cena familiar separados de las bandejas para intercambio o venta.",
    block5Checklist: [
      "Clasificar lo recogido entre hogar, venta, obsequio/reserva o no aprovechable.",
      "Acordar quién anota el consumo familiar para evitar que dos personas lo registren.",
    ],
    block6PracticeTask: "Registra hoy el destino familiar en la sección de autoconsumo y soberanía alimentaria.",
    block7PracticeModuleHref: "/soberania",
    block8FollowUpInsightFamily: "soberania",
    block9NetworkCategory: "comunidad_aprendices",
    block10EditorialMeta: {
      version: "1.0.0",
      sources: ["Ruta Maestra BioCorral v0.2 · RM08.L01"],
      reviewedBy: "Equipo BioCorral",
      lastReviewedAt: "2026-12-03",
      appGuideSlug: "soberania-alimentaria",
    },
    formacionLessonSlug: "nombrar-los-destinos-posibles",
    formacionProgramSlug: FORMACION_FLAGSHIP_PROGRAM_SLUG,
  },
  {
    id: "RM08.L02",
    canonicalKey: "RM08.L02",
    legacyKey: null,
    moduleKey: "RM08",
    routeId: "autoconsumo_familiar",
    stageKey: "tramo_decisiones",
    order: 24,
    title: "Acordar una meta semanal de disponibilidad para el hogar",
    level: "L3_microleccion",
    durationMinutes: 4,
    purposes: ["hogar"],
    species: ["gallina", "pollo", "codorniz", "pato", "conejo", "cuy"],
    block1FieldQuestion: "¿Qué acuerdo concreto quiere probar la familia durante siete días con el producto disponible?",
    block2LearningBenefit: "Convertir una idea general en un acuerdo fechado de siete días permite comprobar con datos si es sostenible para la casa.",
    block3PlainExplanation: "Un acuerdo semanal define cuántas unidades quedan primero para el hogar antes de vender excedentes, quién las aparta y cómo se revisa el resultado al día 7.",
    block4SpeciesStageExample: "Durante una semana, apartar primero la bandeja familiar de aves en postura y evaluar al domingo si afectó los gastos del mercado.",
    block5Checklist: [
      "Acuerdo consensuado con fecha de inicio, responsable y duración de 7 días.",
      "Respeto a la privacidad familiar: no se comparten datos sin consentimiento.",
    ],
    block6PracticeTask: "Define tu meta semanal familiar y sigue su cumplimiento durante siete días.",
    block7PracticeModuleHref: "/soberania",
    block8FollowUpInsightFamily: "soberania",
    block9NetworkCategory: "comunidad_aprendices",
    block10EditorialMeta: {
      version: "1.0.0",
      sources: ["Ruta Maestra BioCorral v0.2 · RM08.L02"],
      reviewedBy: "Equipo BioCorral",
      lastReviewedAt: "2026-12-03",
      appGuideSlug: "soberania-alimentaria",
    },
    formacionLessonSlug: "acordar-una-practica-para-una-semana",
    formacionProgramSlug: FORMACION_FLAGSHIP_PROGRAM_SLUG,
  },
  {
    id: "RM08.L03",
    canonicalKey: "RM08.L03",
    legacyKey: null,
    moduleKey: "RM08",
    routeId: "autoconsumo_familiar",
    stageKey: "tramo_decisiones",
    order: 25,
    title: "Leer los días registrados y las ausencias antes de decidir",
    level: "L3_microleccion",
    durationMinutes: 5,
    purposes: ["hogar"],
    species: ["gallina", "pollo", "codorniz", "pato", "conejo", "cuy"],
    block1FieldQuestion: "¿Cómo interpretar un día sin registro y contrastar lo anotado con la producción total?",
    block2LearningBenefit: "Entender que un día en blanco no equivale a cero ayuda a conversar con la familia con datos honestos.",
    block3PlainExplanation: "Al revisar los siete días, se verifica si algún hueco fue olvido de captura o falta real de producto, comparando el registro de hogar contra el total de producción.",
    block4SpeciesStageExample: "Cotejar los días anotados en autoconsumo con el reporte de postura para explicar cualquier diferencia.",
    block5Checklist: [
      "Distinguir días sin dato frente a días con cero producción o cero consumo.",
      "Explicar al menos una diferencia entre lo previsto y lo anotado.",
    ],
    block6PracticeTask: "Consulta el resumen semanal de destinos en autoconsumo y compáralo con tu inventario.",
    block7PracticeModuleHref: "/soberania",
    block8FollowUpInsightFamily: "soberania",
    block9NetworkCategory: "tecnicos",
    block10EditorialMeta: {
      version: "1.0.0",
      sources: ["Ruta Maestra BioCorral v0.2 · RM08.L03"],
      reviewedBy: "Equipo BioCorral",
      lastReviewedAt: "2026-12-03",
      appGuideSlug: "balance-inventarios",
    },
    formacionLessonSlug: "registrar-y-leer-los-destinos-sin-duplicar",
    formacionProgramSlug: FORMACION_FLAGSHIP_PROGRAM_SLUG,
  },
  {
    id: "RM09.L01",
    canonicalKey: "RM09.L01",
    legacyKey: null,
    moduleKey: "RM09",
    routeId: "gestion_economica",
    stageKey: "tramo_decisiones",
    order: 26,
    title: "Separar dinero en efectivo, saldo de bodega y consumo familiar",
    level: "L3_microleccion",
    durationMinutes: 4,
    purposes: ["diversificacion", "ingresos", "hogar"],
    species: ["gallina", "pollo", "codorniz", "pato", "conejo", "cuy"],
    block1FieldQuestion: "¿Cuánto dinero realmente entró a caja frente a lo fiado, lo guardado en bodega y lo consumido en casa?",
    block2LearningBenefit: "Separar plata cobrada, cartera pendiente, inventario pagado y ahorro en cocina evita pensar que hay caja libre donde solo hay producto o deuda.",
    block3PlainExplanation: "Un bulto comprado que sigue cerrado es inventario, un pedido entregado sin cobro es saldo pendiente y los huevos comidos en casa son ahorro de hogar — nunca efectivo en el bolsillo.",
    block4SpeciesStageExample: "Al vender un lote de pollos o conejos mitad al contado y dejar otros para consumo familiar, registrar cada movimiento en su categoría exacta.",
    block5Checklist: [
      "Separar cobrado en efectivo, por cobrar, inventario y autoconsumo del mismo periodo.",
      "Confirmar que el consumo del hogar no aparece sumado como efectivo recibido.",
    ],
    block6PracticeTask: "Revisa el balance financiero de tu granja y clasifica un movimiento de caja, otro de inventario y uno familiar.",
    block7PracticeModuleHref: "/finanzas",
    block8FollowUpInsightFamily: "gasto",
    block9NetworkCategory: "financiacion",
    block10EditorialMeta: {
      version: "1.0.0",
      sources: ["Ruta Maestra BioCorral v0.2 · RM09.L01"],
      reviewedBy: "Equipo BioCorral",
      lastReviewedAt: "2026-12-03",
      appGuideSlug: "balance-financiero",
    },
    formacionLessonSlug: "separar-efectivo-inventario-y-autoconsumo",
    formacionProgramSlug: FORMACION_FLAGSHIP_PROGRAM_SLUG,
  },
  {
    id: "RM09.L02",
    canonicalKey: "RM09.L02",
    legacyKey: null,
    moduleKey: "RM09",
    routeId: "gestion_economica",
    stageKey: "tramo_decisiones",
    order: 27,
    title: "Calcular el costo por unidad usando el mismo lote y periodo",
    level: "L3_microleccion",
    durationMinutes: 5,
    purposes: ["ingresos", "diversificacion", "proyecto"],
    species: ["gallina", "pollo", "codorniz", "pato", "conejo", "cuy"],
    block1FieldQuestion: "¿Cuántos pesos me costó cada huevo o kilo producido en este periodo sin mezclar otros lotes?",
    block2LearningBenefit: "Cruzar el gasto de alimento e insumos contra las unidades aptas del mismo lote revela cuándo un precio de venta cubre el costo directo.",
    block3PlainExplanation: "Para calcular costo unitario se divide el gasto del periodo sobre las unidades aptas de ese mismo lote. Si en un lote nuevo todavía hay cero unidades producidas, el costo por unidad se deja pendiente sin inventar ceros.",
    block4SpeciesStageExample: "Tomar el consumo de concentrado de siete días de un galpón en postura y dividirlo entre los huevos aptos recogidos esa misma semana.",
    block5Checklist: [
      "Confirmar que gasto y producción corresponden al mismo lote, unidad y fechas.",
      "Aclarar si el cálculo incluye solo alimento o también otros rubros directos.",
    ],
    block6PracticeTask: "Revisa los egresos de alimento del último periodo y compáralos con las unidades producidas.",
    block7PracticeModuleHref: "/finanzas/egresos",
    block8FollowUpInsightFamily: "gasto",
    block9NetworkCategory: "financiacion",
    block10EditorialMeta: {
      version: "1.0.0",
      sources: ["Ruta Maestra BioCorral v0.2 · RM09.L02"],
      reviewedBy: "Equipo BioCorral",
      lastReviewedAt: "2026-12-03",
      appGuideSlug: "registrar-egreso",
    },
    formacionLessonSlug: "calcular-un-costo-por-unidad-real",
    formacionProgramSlug: FORMACION_FLAGSHIP_PROGRAM_SLUG,
  },
  {
    id: "RM09.L03",
    canonicalKey: "RM09.L03",
    legacyKey: "esc-economia-margen-v1",
    moduleKey: "RM09",
    routeId: "gestion_economica",
    stageKey: "tramo_decisiones",
    order: 28,
    title: "Ingreso, costo directo y margen: qué sabemos y qué falta",
    level: "L3_microleccion",
    durationMinutes: 6,
    purposes: ["ingresos", "diversificacion", "proyecto"],
    species: ["gallina", "pollo", "codorniz", "pato", "conejo", "cuy"],
    block1FieldQuestion: "¿La plata que entró hoy por ventas es ganancia o falta descontar alimento, insumos y reposición?",
    block2LearningBenefit: "Diferenciar flujo de caja, margen parcial y rentabilidad neta evita gastar dinero que aún pertenece a reposición de concentrado.",
    block3PlainExplanation: "Vender no significa ganar: el margen parcial solo resta los rubros directos que ya registraste (como alimento e insumos) sobre las mismas unidades y periodo.",
    block4SpeciesStageExample: "Al vender pollos de engorde o bandejas de huevos, compara ingresos cobrados frente al consumo medido de alimento y lista qué costos aún faltan.",
    block5Checklist: [
      "Separar ingresos efectivamente cobrados, saldo por cobrar y valor estimado del autoconsumo.",
      "Usar el mismo lote y periodo al calcular el costo por unidad.",
      "Anotar qué costos indirectos aún no están incluidos antes de hablar de utilidad neta.",
    ],
    block6PracticeTask: "Abre tus finanzas y compara el flujo de caja del periodo frente a egresos directos.",
    block7PracticeModuleHref: "/finanzas",
    block8FollowUpInsightFamily: "gasto",
    block9NetworkCategory: "financiacion",
    block10EditorialMeta: {
      version: "1.0.0",
      sources: ["Manual Maestro Flujo Onbarding v2.3 §80", "Ruta Maestra v0.2 · RM09.L03"],
      reviewedBy: "Equipo BioCorral",
      lastReviewedAt: "2026-12-03",
      appGuideSlug: "balance-financiero",
    },
    formacionLessonSlug: "leer-el-margen-con-nombre-y-apellido",
    formacionProgramSlug: FORMACION_FLAGSHIP_PROGRAM_SLUG,
  },
  {
    id: "RM10.L02",
    canonicalKey: "RM10.L02",
    legacyKey: "esc-comercio-oferta-v1",
    moduleKey: "RM10",
    routeId: "comercializacion_red",
    stageKey: "tramo_decisiones",
    order: 29,
    title: "Calcular qué se puede ofrecer con seguridad antes de vender",
    level: "L3_microleccion",
    durationMinutes: 5,
    purposes: ["ingresos", "diversificacion", "proyecto"],
    species: ["gallina", "pollo", "codorniz", "pato", "conejo", "cuy"],
    block1FieldQuestion: "¿Cuánto tengo realmente disponible para prometer sin desabastecer mi casa ni quedar mal con un cliente?",
    block2LearningBenefit: "Alinear oferta prometida, calidad y costo mínimo evita incumplir entregas, perder reputación o vender por debajo del costo.",
    block3PlainExplanation: "Capacidad disponible no es producción total: primero se aparta reserva familiar y descarte de calidad, y se confirma precio y entrega antes de anotar una venta.",
    block4SpeciesStageExample: "Antes de aceptar un pedido fijo de huevos o carne, verifica el saldo apto en inventario y las cuentas por cobrar activas.",
    block5Checklist: [
      "Cantidad disponible calculada tras descontar autoconsumo y producto no apto.",
      "Precio mínimo validado frente al costo directo por unidad.",
      "Diferenciar interés, pedido confirmado, entrega y pago cobrado.",
    ],
    block6PracticeTask: "Revisa tus cuentas y registra un movimiento de venta con condiciones claras.",
    block7PracticeModuleHref: "/finanzas/ventas",
    block8FollowUpInsightFamily: "venta",
    block9NetworkCategory: "compradores",
    block10EditorialMeta: {
      version: "1.0.0",
      sources: ["Manual Maestro Flujo Onbarding v2.3 §80", "Ruta Maestra v0.2 · RM10.L02"],
      reviewedBy: "Equipo BioCorral",
      lastReviewedAt: "2026-12-03",
      appGuideSlug: "registrar-venta",
    },
    formacionLessonSlug: "calcular-que-se-puede-ofrecer-con-seguridad",
    formacionProgramSlug: FORMACION_FLAGSHIP_PROGRAM_SLUG,
  },
  {
    id: "RM10.L03",
    canonicalKey: "RM10.L03",
    legacyKey: null,
    moduleKey: "RM10",
    routeId: "comercializacion_red",
    stageKey: "tramo_decisiones",
    order: 30,
    title: "Confirmar precio y plazo antes de anotar una venta o entrega",
    level: "L3_microleccion",
    durationMinutes: 5,
    purposes: ["ingresos", "diversificacion", "proyecto"],
    species: ["gallina", "pollo", "codorniz", "pato", "conejo", "cuy"],
    block1FieldQuestion: "¿Quedó claro si el comprador solo preguntó, confirmó un pedido, recibió el producto o ya lo pagó?",
    block2LearningBenefit: "Separar pedido, entrega y cobro evita despachar producto sin cobrar o prometer mercancía que ya se había entregado.",
    block3PlainExplanation: "Un interés verbal no es un pedido ni un pedido fiado es plata en mano. Registrar por separado cantidad acordada, fecha de entrega, responsable y estado de pago protege tu flujo de caja.",
    block4SpeciesStageExample: "Si entregas tres bandejas fiadas a un comprador habitual, anota el movimiento como pendiente de cobro hasta recibir el dinero.",
    block5Checklist: [
      "Confirmar precio, cantidad, forma de entrega y fecha límite de pago antes de despachar.",
      "Registrar por separado lo entregado de contado y lo que queda por cobrar.",
    ],
    block6PracticeTask: "Revisa las cuentas por cobrar activas y verifica que ningún saldo pendiente figure como ingreso cobrado.",
    block7PracticeModuleHref: "/finanzas/cuentas",
    block8FollowUpInsightFamily: "venta",
    block9NetworkCategory: "compradores",
    block10EditorialMeta: {
      version: "1.0.0",
      sources: ["Ruta Maestra BioCorral v0.2 · RM10.L03"],
      reviewedBy: "Equipo BioCorral",
      lastReviewedAt: "2026-12-03",
      appGuideSlug: "cuentas-cobrar-pagar",
    },
    formacionLessonSlug: "confirmar-condiciones-y-registrar-la-operacion",
    formacionProgramSlug: FORMACION_FLAGSHIP_PROGRAM_SLUG,
  },
  {
    id: "RM11.L01",
    canonicalKey: "RM11.L01",
    legacyKey: "esc-sostenibilidad-mermas-v1",
    moduleKey: "RM11",
    routeId: "sostenibilidad_mejora",
    stageKey: "tramo_decisiones",
    order: 31,
    title: "Detectar dónde se pierden recursos y aprovechar residuos con seguridad",
    level: "L2_intro_gratis",
    durationMinutes: 5,
    purposes: ["sostenibilidad", "hogar"],
    species: ["gallina", "pollo", "codorniz", "pato", "conejo", "cuy"],
    block1FieldQuestion: "¿Dónde se me está escapando alimento, agua o abono orgánico sin medirlo?",
    block2LearningBenefit: "Mapear una sola pérdida concreta y transformar la gallinaza en compostaje estabilizado convierte un desecho en ahorro seguro.",
    block3PlainExplanation: "No hace falta medir todo el predio: elige un solo flujo (merma en bodega o residuo orgánico), mídelo con la misma unidad y aplica un cambio reversible y seguro.",
    block4SpeciesStageExample: "Armar pilas de compostaje cubiertas y llevar temperatura/volteos antes de aplicar en huerta o cultivos.",
    block5Checklist: [
      "Punto concreto de pérdida o aprovechamiento identificado con su unidad de medida.",
      "Residuos orgánicos estabilizados térmicamente antes de uso agrícola.",
    ],
    block6PracticeTask: "Registra una pila de compostaje o revisa el aprovechamiento de gallinaza en tu granja.",
    block7PracticeModuleHref: "/operaciones/compostaje",
    block8FollowUpInsightFamily: "compostaje",
    block9NetworkCategory: "tecnicos",
    block10EditorialMeta: {
      version: "1.0.0",
      sources: ["Manual Maestro Flujo Onbarding v2.3 §80", "Protocolo POE compostaje térmico"],
      reviewedBy: "Equipo BioCorral",
      lastReviewedAt: "2026-12-03",
      appGuideSlug: "compostaje",
    },
    formacionLessonSlug: "dibujar-por-donde-se-pierde-un-recurso",
    formacionProgramSlug: FORMACION_FLAGSHIP_PROGRAM_SLUG,
  },
  {
    id: "RM11.L02",
    canonicalKey: "RM11.L02",
    legacyKey: null,
    moduleKey: "RM11",
    routeId: "sostenibilidad_mejora",
    stageKey: "tramo_decisiones",
    order: 32,
    title: "Medir con la misma unidad cuánta pérdida o residuo genera la unidad",
    level: "L3_microleccion",
    durationMinutes: 4,
    purposes: ["sostenibilidad"],
    species: ["gallina", "pollo", "codorniz", "pato", "conejo", "cuy"],
    block1FieldQuestion: "¿Cuántos kilos reales de merma o estiércol estoy recolectando antes de probar un cambio?",
    block2LearningBenefit: "Levantar una línea base sencilla con unidad clara permite saber si una mejora realmente ahorra recursos o solo mueve el problema.",
    block3PlainExplanation: "Antes de cambiar comederos, bebederos o pilas de residuo, pesa o mide el flujo elegido durante un intervalo acordado aclarando qué parte es medida física y qué parte es estimación.",
    block4SpeciesStageExample: "Pesar en balanza los bultos de gallinaza, pollinaza, cuyaza o conejaza sacados en una semana, o el alimento regado recuperado bajo tolvas.",
    block5Checklist: [
      "Anotar cantidad, unidad estándar, fechas del intervalo y método de medición.",
      "Registrar el margen de duda o factor externo cuando exista variación.",
    ],
    block6PracticeTask: "Registra la producción semanal de gallinaza o estiércol en tu módulo de inventarios.",
    block7PracticeModuleHref: "/inventarios/gallinaza",
    block8FollowUpInsightFamily: "compostaje",
    block9NetworkCategory: "tecnicos",
    block10EditorialMeta: {
      version: "1.0.0",
      sources: ["Ruta Maestra BioCorral v0.2 · RM11.L02"],
      reviewedBy: "Equipo BioCorral",
      lastReviewedAt: "2026-12-03",
      appGuideSlug: "gallinaza-produccion",
    },
    formacionLessonSlug: "medir-una-linea-base-pequena",
    formacionProgramSlug: FORMACION_FLAGSHIP_PROGRAM_SLUG,
  },
  {
    id: "RM11.L03",
    canonicalKey: "RM11.L03",
    legacyKey: null,
    moduleKey: "RM11",
    routeId: "sostenibilidad_mejora",
    stageKey: "tramo_decisiones",
    order: 33,
    title: "Probar un ajuste seguro en compostaje o ahorro de recursos",
    level: "L3_microleccion",
    durationMinutes: 5,
    purposes: ["sostenibilidad"],
    species: ["gallina", "pollo", "codorniz", "pato", "conejo", "cuy"],
    block1FieldQuestion: "¿Qué ajuste reversible puedo probar hoy sin arriesgar la sanidad ni trasladar suciedad a otra área?",
    block2LearningBenefit: "Probar una sola mejora controlada y fijar cuándo detenerla evita mezclas riesgosas en suelo, agua o dieta animal.",
    block3PlainExplanation: "Todo cambio de circularidad (separar residuos limpios, cubrir pilas, corregir fugas o ajustar tolvas) debe ser validado por el técnico antes de aplicarse y jamás usar estiércol fresco en alimento o cultivos directos.",
    block4SpeciesStageExample: "Separar cuyaza/gallinaza en área techada de compostaje con control de volteos, y definir criterio de freno si aparecen malos olores o escorrentía.",
    block5Checklist: [
      "Documentar qué única práctica cambió, qué siguió igual y cuándo se detendría.",
      "Destino sanitario validado fuera de fuentes de agua o alimentación animal sin procesar.",
    ],
    block6PracticeTask: "Anota tu ajuste de manejo de residuos y su destino seguro en operaciones de gallinaza.",
    block7PracticeModuleHref: "/operaciones/gallinaza",
    block8FollowUpInsightFamily: "compostaje",
    block9NetworkCategory: "tecnicos",
    block10EditorialMeta: {
      version: "1.0.0",
      sources: ["Ruta Maestra BioCorral v0.2 · RM11.L03"],
      reviewedBy: "Equipo BioCorral",
      lastReviewedAt: "2026-12-03",
      appGuideSlug: "gestion-gallinaza",
    },
    formacionLessonSlug: "cambiar-una-sola-cosa",
    formacionProgramSlug: FORMACION_FLAGSHIP_PROGRAM_SLUG,
  },
  {
    id: "RM12.L01",
    canonicalKey: "RM12.L01",
    legacyKey: null,
    moduleKey: "RM12",
    routeId: "organizacion_colectiva",
    stageKey: "tramo_colectivo",
    order: 34,
    title: "Elegir una operación colectiva pequeña con reglas claras",
    level: "L4_ruta",
    durationMinutes: 5,
    purposes: ["proyecto"],
    species: ["gallina", "pollo", "codorniz", "pato", "conejo", "cuy"],
    block1FieldQuestion: "¿Qué compra, entrega o servicio conviene hacer en grupo y quién responde por cada paso?",
    block2LearningBenefit: "Probar un acuerdo pequeño con responsables explícitos evita conflictos antes de escalar compras o ventas conjuntas.",
    block3PlainExplanation: "La operación colectiva se diseña y acuerda en territorio y Formación mediante actas simples de roles, reemplazos y cierre compartido.",
    block4SpeciesStageExample: "Un grupo que coordina compra mensual de concentrado o entrega semanal de bandejas de huevo bajo un responsable designado.",
    block5Checklist: [
      "Definir el problema común y el beneficio esperado por cada participante.",
      "Acordar quién decide, quién registra y cómo se manejan excepciones.",
    ],
    block6PracticeTask: "Abre la ruta de operación colectiva en Formación para guiar el acuerdo de tu grupo.",
    block7PracticeModuleHref: "/configuracion/usuarios",
    block8FollowUpInsightFamily: "venta",
    block9NetworkCategory: "comunidad_aprendices",
    block10EditorialMeta: {
      version: "1.0.0",
      sources: ["Ruta Maestra BioCorral v0.2 · RM12.L01"],
      reviewedBy: "Equipo BioCorral",
      lastReviewedAt: "2026-12-03",
      appGuideSlug: "usuarios-y-roles",
    },
    formacionLessonSlug: "elegir-un-problema-que-convenga-resolver-juntos",
    formacionProgramSlug: FORMACION_FLAGSHIP_PROGRAM_SLUG,
  },
  {
    id: "RM13.L01",
    canonicalKey: "RM13.L01",
    legacyKey: null,
    moduleKey: "RM13",
    routeId: "acompanamiento_extension",
    stageKey: "tramo_colectivo",
    order: 35,
    title: "Preparar el acompañamiento y observar sin hacer por el otro",
    level: "L5_cohorte",
    durationMinutes: 5,
    purposes: ["aprendizaje"],
    species: ["gallina", "pollo", "codorniz", "pato", "conejo", "cuy"],
    block1FieldQuestion: "¿Cómo acompaño la práctica del productor para que la ejecute por sí mismo y no solo observe?",
    block2LearningBenefit: "Guiar desde la brecha real del participante y dejar espacio para la réplica acelera la autonomía y evita dependencia del técnico.",
    block3PlainExplanation: "El facilitador prepara una pregunta inicial, demuestra una práctica breve y luego observa la réplica anotando el mínimo apoyo requerido.",
    block4SpeciesStageExample: "En visita de extensión, permitir que quien cuida los animales haga el conteo y capture el movimiento mientras el técnico observa.",
    block5Checklist: [
      "Definir propósito de la visita, tiempo real y plan B si no hay conexión.",
      "Registrar por separado lo que hizo el facilitador y lo que replicó el participante.",
    ],
    block6PracticeTask: "Consulta tus indicadores de adopción y continúa con los guiones de cohorte en Formación.",
    block7PracticeModuleHref: "/analisis/adopcion",
    block8FollowUpInsightFamily: "sanidad",
    block9NetworkCategory: "formacion",
    block10EditorialMeta: {
      version: "1.0.0",
      sources: ["Ruta Maestra BioCorral v0.2 · RM13.L01"],
      reviewedBy: "Equipo BioCorral",
      lastReviewedAt: "2026-12-03",
      appGuideSlug: "kpis-reportes",
    },
    formacionLessonSlug: "preparar-la-visita-alrededor-de-una-brecha",
    formacionProgramSlug: FORMACION_FLAGSHIP_PROGRAM_SLUG,
  },
  {
    id: "RM14.L01",
    canonicalKey: "RM14.L01",
    legacyKey: null,
    moduleKey: "RM14",
    routeId: "evaluacion_continuidad",
    stageKey: "tramo_continuidad",
    order: 36,
    title: "Comprobar si la práctica se sostiene y acordar el seguimiento",
    level: "L4_ruta",
    durationMinutes: 5,
    purposes: ["hogar", "diversificacion", "ingresos", "sanidad_bienestar", "aprendizaje", "proyecto", "sostenibilidad"],
    species: ["gallina", "pollo", "codorniz", "pato", "conejo", "cuy"],
    block1FieldQuestion: "¿Qué se logró sostener en la operación normal y quién mantiene el seguimiento después del cierre?",
    block2LearningBenefit: "Separar lo aprendido de lo efectivamente repetido permite validar mejoras reales sin sobreprometer impactos.",
    block3PlainExplanation: "Ver una lección no equivale a adoptar la práctica: en el cierre se observa la ejecución en contexto, se coteja una repetición posterior y se pacta el siguiente responsable.",
    block4SpeciesStageExample: "Revisar el tablero de indicadores tras el ensayo semanal y documentar el acta de continuidad en Formación.",
    block5Checklist: [
      "Contrastar resultado con la línea base usando la misma unidad y periodo.",
      "Dejar responsable, frecuencia y evidencia mínima para el siguiente ciclo.",
    ],
    block6PracticeTask: "Revisa el tablero de indicadores en BioCorral y cierra tu acta de continuidad en Formación.",
    block7PracticeModuleHref: "/analisis/kpis",
    block8FollowUpInsightFamily: "gasto",
    block9NetworkCategory: "formacion",
    block10EditorialMeta: {
      version: "1.0.0",
      sources: ["Ruta Maestra BioCorral v0.2 · RM14.L01"],
      reviewedBy: "Equipo BioCorral",
      lastReviewedAt: "2026-12-03",
      appGuideSlug: "kpis-reportes",
    },
    formacionLessonSlug: "demostrar-la-practica-en-un-caso-real",
    formacionProgramSlug: FORMACION_FLAGSHIP_PROGRAM_SLUG,
  },
] as const;

const FAMILY_TO_ROUTE: Record<SchoolInsightFamily, SchoolCurriculumRouteId> = {
  huevos: "produccion_calidad",
  alimentacion: "nutricion_bodega",
  mortalidad: "sanidad_bioseguridad",
  sanidad: "sanidad_bioseguridad",
  venta: "comercializacion_red",
  gasto: "gestion_economica",
  reproduccion: "reproduccion_reemplazo",
  incubacion: "reproduccion_reemplazo",
  soberania: "autoconsumo_familiar",
  compostaje: "sostenibilidad_mejora",
  registro: "tecnologia_campo",
};

const PURPOSE_TO_ROUTE: Record<FarmPurposeKey, SchoolCurriculumRouteId> = {
  hogar: "autoconsumo_familiar",
  diversificacion: "comercializacion_red",
  ingresos: "gestion_economica",
  sanidad_bienestar: "sanidad_bioseguridad",
  aprendizaje: "diagnostico_mejora",
  proyecto: "organizacion_colectiva",
  sostenibilidad: "sostenibilidad_mejora",
};

const MISSION_ROUTE_BY_PURPOSE: Record<FarmPurposeKey, readonly SchoolCurriculumRouteId[]> = {
  hogar: ["diagnostico_mejora", "tecnologia_campo", "produccion_calidad", "autoconsumo_familiar", "evaluacion_continuidad"],
  diversificacion: ["diagnostico_mejora", "manejo_bienestar", "nutricion_bodega", "gestion_economica", "comercializacion_red", "evaluacion_continuidad"],
  ingresos: ["diagnostico_mejora", "nutricion_bodega", "produccion_calidad", "gestion_economica", "comercializacion_red", "evaluacion_continuidad"],
  sanidad_bienestar: ["diagnostico_mejora", "manejo_bienestar", "sanidad_bioseguridad", "reproduccion_reemplazo", "evaluacion_continuidad"],
  aprendizaje: ["diagnostico_mejora", "tecnologia_campo", "acompanamiento_extension", "evaluacion_continuidad"],
  proyecto: ["diagnostico_mejora", "produccion_calidad", "gestion_economica", "comercializacion_red", "organizacion_colectiva", "evaluacion_continuidad"],
  sostenibilidad: ["diagnostico_mejora", "nutricion_bodega", "sanidad_bioseguridad", "sostenibilidad_mejora", "evaluacion_continuidad"],
};

export interface SchoolLearningBridgeResult {
  route: SchoolCurriculumRoute;
  lesson: SchoolMicroLesson;
  isSchoolModuleMounted: boolean;
  /** URL segura hoy: apunta a `/escuela/...` solo cuando SCHOOL_MODULE_MOUNTED === true; de lo contrario cae en `/analisis/normas` o `/guia/[slug]`. */
  targetHref: string;
  fallbackAppGuideHref: string;
  normHref: string;
  practiceHref: string;
  reasonCode: "evento_operativo" | "objetivo_declarado" | "especie_etapa";
}

export function resolveSchoolLearningBridge(params: {
  insightFamily?: SchoolInsightFamily | string | null;
  purpose?: FarmPurposeKey | string | null;
  species?: string | null;
  routeId?: SchoolCurriculumRouteId | null;
}): SchoolLearningBridgeResult {
  let resolvedRouteId: SchoolCurriculumRouteId = "manejo_bienestar";
  let reasonCode: SchoolLearningBridgeResult["reasonCode"] = "evento_operativo";

  const normalizedPurpose = normalizeFarmPurposeKey(params.purpose);

  if (params.routeId && SCHOOL_CURRICULUM_ROUTES.some((r) => r.id === params.routeId)) {
    resolvedRouteId = params.routeId;
  } else if (params.insightFamily && params.insightFamily in FAMILY_TO_ROUTE) {
    resolvedRouteId = FAMILY_TO_ROUTE[params.insightFamily as SchoolInsightFamily];
    reasonCode = "evento_operativo";
  } else if (normalizedPurpose && normalizedPurpose in PURPOSE_TO_ROUTE) {
    resolvedRouteId = PURPOSE_TO_ROUTE[normalizedPurpose];
    reasonCode = "objetivo_declarado";
  }

  if (
    normalizedPurpose === "hogar" &&
    params.insightFamily === "mortalidad"
  ) {
    resolvedRouteId = "sanidad_bioseguridad";
  }

  const route =
    SCHOOL_CURRICULUM_ROUTES.find((r) => r.id === resolvedRouteId) ??
    SCHOOL_CURRICULUM_ROUTES[0];

  const matching = params.insightFamily
    ? SCHOOL_MICROLESSONS.filter((item) => item.routeId === route.id && item.block8FollowUpInsightFamily === params.insightFamily)
    : [];
  const species = params.species;
  const lesson =
    (species ? matching.find((item) => item.species.includes(species)) : undefined) ??
    matching[0] ??
    SCHOOL_MICROLESSONS.find((l) => l.id === route.inauguralLessonId || l.legacyKey === route.inauguralLessonId) ??
    SCHOOL_MICROLESSONS[0];

  const fallbackAppGuideHref = `/guia/${lesson.block10EditorialMeta.appGuideSlug}`;
  const normHref = "/analisis/normas";
  const practiceHref = lesson.block7PracticeModuleHref;

  const targetHref = SCHOOL_MODULE_MOUNTED
    ? `${SCHOOL_BASE_ROUTE}/${route.id}/${lesson.canonicalKey}`
    : lesson.block10EditorialMeta.normCode
      ? normHref
      : fallbackAppGuideHref;

  return {
    route,
    lesson,
    isSchoolModuleMounted: SCHOOL_MODULE_MOUNTED,
    targetHref,
    fallbackAppGuideHref,
    normHref,
    practiceHref,
    reasonCode,
  };
}

export function getSchoolRouteById<
  T extends Pick<SchoolCurriculumRoute, "id" | "moduleKey" | "legacyRouteSlug"> = SchoolCurriculumRoute,
>(
  routeId: string,
  routes: readonly T[] = SCHOOL_CURRICULUM_ROUTES as unknown as readonly T[],
): T | undefined {
  const clean = String(routeId || "").trim();
  return routes.find(
    (r) => r.id === clean || r.moduleKey === clean.toUpperCase() || r.legacyRouteSlug === clean,
  );
}

export function getSchoolMicroLessonById<
  T extends Pick<SchoolMicroLesson, "id" | "canonicalKey" | "legacyKey" | "formacionLessonSlug"> = SchoolMicroLesson,
>(
  lessonId: string,
  lessons: readonly T[] = SCHOOL_MICROLESSONS as unknown as readonly T[],
): T | undefined {
  const clean = String(lessonId || "").trim();
  if (!clean) return undefined;
  return lessons.find(
    (l) =>
      l.id === clean ||
      l.canonicalKey === clean ||
      l.legacyKey === clean ||
      l.formacionLessonSlug === clean,
  );
}

export function getRecommendedRouteIdsForPurposes(
  purposes?: readonly (FarmPurposeKey | string)[] | null,
  primaryPurpose?: FarmPurposeKey | string | null,
): SchoolCurriculumRouteId[] {
  const normalizedList = Array.from(
    new Set((purposes ?? []).map(normalizeFarmPurposeKey).filter((k): k is FarmPurposeKey => Boolean(k))),
  );
  const primary = normalizeFarmPurposeKey(primaryPurpose) ?? normalizedList[0] ?? null;
  const orderedPurposes = primary
    ? [primary, ...normalizedList.filter((k) => k !== primary)]
    : normalizedList;

  const result: SchoolCurriculumRouteId[] = [];
  const seen = new Set<SchoolCurriculumRouteId>();
  for (const purposeKey of orderedPurposes) {
    for (const rId of MISSION_ROUTE_BY_PURPOSE[purposeKey] ?? []) {
      if (!seen.has(rId)) {
        seen.add(rId);
        result.push(rId);
      }
    }
  }
  return result;
}

export function resolveFormacionRouteSlug(
  routeId: SchoolCurriculumRouteId,
  routes: readonly SchoolCurriculumRoute[] = SCHOOL_CURRICULUM_ROUTES,
): string {
  const found = routes.find((r) => r.id === routeId);
  if (found?.legacyRouteSlug) return found.legacyRouteSlug;
  return `iwg-ruta-${routeId.replace(/_/g, "-")}`;
}

export function resolveFormacionAulaPath(
  lessonOrKey: string | Pick<SchoolMicroLesson, "canonicalKey" | "formacionLessonSlug" | "formacionProgramSlug">,
  programSlug = FORMACION_FLAGSHIP_PROGRAM_SLUG,
): string {
  if (typeof lessonOrKey === "string") {
    const lesson = getSchoolMicroLessonById(lessonOrKey);
    const slug = lesson?.formacionLessonSlug || lesson?.canonicalKey || lessonOrKey;
    const prog = lesson?.formacionProgramSlug || programSlug;
    return `/aula/${prog}/${slug}`;
  }
  const slug = lessonOrKey.formacionLessonSlug || lessonOrKey.canonicalKey;
  const prog = lessonOrKey.formacionProgramSlug || programSlug;
  return `/aula/${prog}/${slug}`;
}
