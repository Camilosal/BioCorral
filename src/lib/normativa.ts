/**
 * Espejo estático del catálogo normativo curado de la app
 * (db/seed/normative-catalog-canonical.sql), con lo que el código implementa
 * hoy y lo que deliberadamente no hace. tests/metodologia-normativa.test.ts
 * falla si alguna cadena se desvía del seed o del archivo citado.
 */
import { NORMATIVE_CATALOG_VERSION } from "@/lib/normative-catalog";

export const NORMATIVA_VERSION = NORMATIVE_CATALOG_VERSION;

export type NormativaEstado = "pendiente" | "verificado" | "reemplazado" | "derogado";

export interface NormativaAncla {
  que: string;
  archivo: string;
  token: string;
}

export interface NormativaItem {
  id: string;
  codigo: string;
  tipo: "norma" | "estandar" | "guia";
  etiquetaTipo: string;
  autoridad: string;
  jurisdiccion: string;
  titulo: string;
  alcance: string;
  estado: NormativaEstado;
  notaVerificacion: string;
  fuenteEtiqueta: string;
  moduloEtiqueta: string;
  rutaApp: string;
  implementa: NormativaAncla[];
  limite: string;
}

export const NORMATIVA_ITEMS: NormativaItem[] = [
  {
    id: "norm-ica-3651-3652",
    codigo: "Res. ICA 3650 · 3651 · 3652/2014",
    tipo: "norma",
    etiquetaTipo: "Requisito legal obligatorio",
    autoridad: "ICA · Sanidad Avícola",
    jurisdiccion: "Colombia",
    titulo: "Certificación de Granja Avícola Biosegura (GAB), POE y cadena de frío",
    alcance: "Granjas avícolas comerciales de material genético (Res. 3650), postura/levante (Res. 3651) y engorde (Res. 3652) en Colombia.",
    estado: "pendiente",
    notaVerificacion: "Pendiente enlazar URL directa del documento consolidado vigente en ICA y validar umbrales de escala/capacidad por especialista sanitario.",
    fuenteEtiqueta: "ICA · Portal de Resoluciones Avícolas",
    moduloEtiqueta: "Bioseguridad POE GAB",
    rutaApp: "/sanidad/bioseguridad",
    implementa: [
      { que: "Puntaje de bienestar y checklist de bioseguridad por ubicación, guardados en `biosecurityLogs`", archivo: "src/app/api/sanidad/bioseguridad/route.ts", token: "VALID_WELFARE_SCORES" },
      { que: "Vacío sanitario configurado por granja (referencia: 21 días)", archivo: "src/lib/settings.ts", token: "sanitary.empty_days" }
    ],
    limite: "La app lleva los registros que una Granja Avícola Biosegura exige; la visita, la evaluación y el certificado los resuelve el ICA. Ninguna pantalla de BioCorral otorga la certificación.",
  },
  {
    id: "norm-ica-12486",
    codigo: "Res. ICA 12486 de 2023",
    tipo: "norma",
    etiquetaTipo: "Requisito legal obligatorio",
    autoridad: "ICA · Sanidad Cuyícola y Cunícola",
    jurisdiccion: "Colombia",
    titulo: "Registro Sanitario de Predio Pecuario (RSPP) para especies cuyícola y cunícola",
    alcance: "Predios dedicados a la producción de cuyes (cuyícola) y conejos (cunícola) en Colombia. No sustituye las resoluciones avícolas (Res. 3650–3652).",
    estado: "pendiente",
    notaVerificacion: "Alcance acotado a cuyes y conejos; pendiente enlazar PDF específico del ICA y revisión final de formularios RSPP por especialista.",
    fuenteEtiqueta: "ICA · Resoluciones (Res. 12486/2023)",
    moduloEtiqueta: "Bioseguridad y Predio (Cuyes y Conejos)",
    rutaApp: "/sanidad/bioseguridad",
    implementa: [
      { que: "La exigencia aparece como tarea documentada en la bitácora de cumplimientos", archivo: "src/lib/bitacora-content.ts", token: "12486" }
    ],
    limite: "El Registro Sanitario de Predio Pecuario no se tramita en BioCorral: la app recuerda la exigencia y ordena los papeles, el trámite se hace ante el ICA.",
  },
  {
    id: "norm-invima-pramsac-gsmi",
    codigo: "PRAMSAC · INVIMA · GSMI",
    tipo: "norma",
    etiquetaTipo: "Requisito legal obligatorio",
    autoridad: "INVIMA / ICA Inocuidad",
    jurisdiccion: "Colombia",
    titulo: "Control de residuos farmacológicos, tiempos de retiro y Guía de Movilización (GSMI)",
    alcance: "Tratamientos veterinarios con periodo de retiro declarado en etiqueta oficial y movilización de animales en pie fuera del predio.",
    estado: "pendiente",
    notaVerificacion: "Pendiente vincular resoluciones LMR específicas (MinSalud/INVIMA) y enlace directo a la plataforma GSMI del ICA.",
    fuenteEtiqueta: "INVIMA / ICA · Inocuidad y Retiros",
    moduloEtiqueta: "Sanidad y Retiros",
    rutaApp: "/sanidad/control",
    implementa: [
      { que: "Bloqueo de venta, faenado, sacrificio y movimiento mientras haya un tratamiento con retiro activo", archivo: "src/lib/sanitary-locks.ts", token: "assertNoActiveWithdrawal" },
      { que: "Fecha de liberación = fecha del tratamiento + días de retiro (ficha SAN-02)", archivo: "src/lib/sanitary-locks.ts", token: "ACTIVE_WITHDRAWAL" }
    ],
    limite: "Los días de retiro salen del vademécum que la granja carga. La app no valida el producto ante INVIMA ni reemplaza la Guía de Movilización Sanitaria Interregional.",
  },
  {
    id: "norm-bienestar-205-8452",
    codigo: "MADR 205/2022 · ICA 16409/2024 · ICA 8452/2025",
    tipo: "norma",
    etiquetaTipo: "Requisito legal obligatorio",
    autoridad: "MinAgricultura e ICA",
    jurisdiccion: "Colombia",
    titulo: "Bienestar animal en producción cunícola/cuyícola (MADR 205) y certificación primaria (ICA)",
    alcance: "Res. MADR 205/2022 aplica específicamente a producción de conejos y cuyes; Res. ICA 16409/2024 y Res. ICA 8452/2025 regulan la certificación en Bienestar Animal para producción primaria pecuaria.",
    estado: "pendiente",
    notaVerificacion: "Pendiente desagregar cada resolución con su enlace oficial directo y validar matrices de puntuación por especie con médico veterinario.",
    fuenteEtiqueta: "MADR / ICA · Resoluciones de Bienestar Animal",
    moduloEtiqueta: "Bienestar Animal",
    rutaApp: "/sanidad/bioseguridad",
    implementa: [
      { que: "Registro del puntaje de bienestar (0 / 20 / 55 / 100) en el recorrido de bioseguridad", archivo: "src/app/api/sanidad/bioseguridad/route.ts", token: "welfareScore" },
      { que: "Bloqueo de mezclas entre especies en una misma ubicación", archivo: "src/lib/sanitary-locks.ts", token: "SPECIES_ISOLATION_LOCK" }
    ],
    limite: "BioCorral registra y bloquea, pero no emite ni renueva certificación primaria: la Res. ICA 16409/2024 no está implementada como flujo de certificación en el producto.",
  },
  {
    id: "norm-dian-finagro-agro",
    codigo: "Estatuto DIAN Agro · Líneas Finagro",
    tipo: "norma",
    etiquetaTipo: "Requisito legal y fiscal",
    autoridad: "DIAN / Banco Agrario / Finagro",
    jurisdiccion: "Colombia",
    titulo: "Topes UVT de retención agropecuaria, soporte de egresos y líneas de fomento agropecuario",
    alcance: "Productores y compradores agropecuarios en Colombia; los valores en pesos deben verificarse contra el Estatuto Tributario vigente y resolución anual de UVT DIAN antes de declarar impuestos.",
    estado: "pendiente",
    notaVerificacion: "Pendiente enlazar resolución oficial anual UVT DIAN y validar tratamiento fiscal según régimen (SIMPLE / ordinario / no responsable) con contador.",
    fuenteEtiqueta: "DIAN / Finagro · Normativa Agro",
    moduloEtiqueta: "Finanzas y Presupuestos",
    rutaApp: "/finanzas",
    implementa: [
      { que: "Valor UVT vigente y tarifas de retención como parámetros confirmados por la granja", archivo: "src/lib/settings.ts", token: "Valor UVT DIAN vigente" }
    ],
    limite: "Los topes UVT y las tarifas cambian cada año fiscal y se confirman en la app. Esta página no reemplaza la asesoría de tu contador.",
  },
  {
    id: "norm-ntc-1240",
    codigo: "NTC 1240",
    tipo: "estandar",
    etiquetaTipo: "Norma técnica voluntaria",
    autoridad: "ICONTEC Colombia",
    jurisdiccion: "Colombia",
    titulo: "Clasificación por gramaje, conservación y manejo de huevo de gallina fresco",
    alcance: "Aplica específicamente a huevo fresco de gallina para consumo humano en cáscara (no aplica por extensión a huevo de codorniz ni de pato). Norma técnica voluntaria salvo adopción contractual o reglamento técnico expreso.",
    estado: "pendiente",
    notaVerificacion: "Naturaleza voluntaria validada según lineamientos SICAL; pendiente cotejo de anexos completos por especialista contra edición paga ICONTEC.",
    fuenteEtiqueta: "ICONTEC · Tienda oficial (NTC 1240) / SICAL",
    moduloEtiqueta: "Huevos e Inventario",
    rutaApp: "/produccion/huevos",
    implementa: [
      { que: "Clasificación del huevo fresco por calibre de peso", archivo: "src/lib/ntc1240.ts", token: "classifyWeightNtc1240" },
      { que: "Código de lote de huevo con fecha, granja y sufijo", archivo: "src/lib/ntc1240.ts", token: "generateEggLotCode" },
      { que: "Aviso cuando temperatura o humedad de bodega salen del rango de la granja", archivo: "src/lib/ntc1240.ts", token: "checkEggStorageTelemetry" }
    ],
    limite: "Norma voluntaria y solo de gallina. El rango de bodega que chequea la app es configurable por granja; su referencia canónica hoy es 10–15 °C y 75–85 % HR, y el cotejo contra la edición paga de ICONTEC sigue pendiente.",
  },
  {
    id: "std-fedna-nrc-nutricion",
    codigo: "Tablas FEDNA / NRC Nutrición Animal",
    tipo: "estandar",
    etiquetaTipo: "Estándar de referencia",
    autoridad: "FEDNA / National Research Council",
    jurisdiccion: "Internacional",
    titulo: "Requerimientos nutricionales de proteína, energía metabolizable, calcio y fósforo",
    alcance: "Referencia técnica orientativa por especie y fase productiva; debe ajustarse al concentrado comercial, forraje disponible y altitud local.",
    estado: "pendiente",
    notaVerificacion: "Pendiente validar cada tabla nutricional por especie/fase contra la edición vigente de FEDNA y NRC.",
    fuenteEtiqueta: "FEDNA · Tablas Nutricionales",
    moduloEtiqueta: "Alimentación y Raciones",
    rutaApp: "/produccion/alimentacion",
    implementa: [
      { que: "Requerimientos por especie y etapa (proteína, energía, calcio, fósforo, fibra)", archivo: "src/lib/configuration/nutrition-master.ts", token: "NUTRITION_STAGES" },
      { que: "Validación del programa de alimentación contra esos rangos", archivo: "src/lib/feeding/nutrition-validator.ts", token: "proteinDmMinPct" }
    ],
    limite: "Los rangos son referencia editorial: el balanceo fino de la fórmula lo define el zootecnista o el médico veterinario responsable.",
  },
  {
    id: "std-ith-nh3-ambiente",
    codigo: "Estándar ITH & NH3 · Confort Térmico",
    tipo: "estandar",
    etiquetaTipo: "Estándar de referencia",
    autoridad: "Zootecnia Ambiental / Open-Meteo",
    jurisdiccion: "Internacional",
    titulo: "Índice de Temperatura y Humedad (ITH), estrés calórico, riesgo de frío y límite de amoníaco",
    alcance: "Monitoreo bioclimático orientativo por municipio DIVIPOLA y lecturas internas de galpón o poza.",
    estado: "pendiente",
    notaVerificacion: "Fórmula bioclimática estándar integrada con API Open-Meteo; pendiente validación empírica local de umbrales por piso térmico.",
    fuenteEtiqueta: "Open-Meteo API Docs / Zootecnia Ambiental",
    moduloEtiqueta: "Clima y Sensores",
    rutaApp: "/analisis/fuentes-externas",
    implementa: [
      { que: "ITH = 1.8·T + 32 − (0.55 − 0.0055·HR)·(1.8·T − 26), con alerta en 72 y estrés severo en 78", archivo: "src/lib/sensor-metrics.ts", token: "0.0055" },
      { que: "Pronóstico de temperatura y humedad por municipio para anticipar manejo", archivo: "src/lib/external-sources/wave1-territory-weather-market.ts", token: "0.0055" }
    ],
    limite: "El ITH es un índice zootécnico de confort, no un límite legal: no hay norma colombiana que fije un valor máximo de ITH o de amoníaco en galpón.",
  },
  {
    id: "guia-aviagen-cobb-engorde",
    codigo: "Guías Ross 308 / Cobb 500 (Engorde)",
    tipo: "guia",
    etiquetaTipo: "Guía de manejo",
    autoridad: "Aviagen / Cobb-Vantress",
    jurisdiccion: "Internacional",
    titulo: "Curvas objetivo de peso, FCR, EPEF y manejo de recepción en pollo de engorde",
    alcance: "Líneas genéticas de pollo de engorde (Ross 308 / Cobb 500); ajustar metas de crecimiento en granjas ubicadas por encima de 1.800 msnm.",
    estado: "pendiente",
    notaVerificacion: "Pendiente enlazar URL directa al manual oficial PDF de objetivos de rendimiento por estirpe.",
    fuenteEtiqueta: "Aviagen / Cobb · Guías Broiler",
    moduloEtiqueta: "Pollo de Engorde y Peso",
    rutaApp: "/produccion/peso",
    implementa: [
      { que: "Curvas objetivo por semana, raza y sexo cargadas en `breed_weight_standards`", archivo: "src/lib/breed-standards.ts", token: "ALL_BREED_STANDARD_DEFS" },
      { que: "Consulta y edición de los estándares de peso desde la app", archivo: "src/app/api/configuracion/estandares-peso/route.ts", token: "breedWeightStandards" }
    ],
    limite: "La app compara contra la curva cargada en la granja; no verifica que esa curva sea la edición vigente del manual de la casa genética.",
  },
  {
    id: "guia-hyline-isa-postura",
    codigo: "Guías Hy-Line Brown / ISA Brown / Lohmann",
    tipo: "guia",
    etiquetaTipo: "Guía de manejo",
    autoridad: "Hy-Line / Hendrix Genetics",
    jurisdiccion: "Internacional",
    titulo: "Manejo de levante, fotoperiodo estimulatorio, curva de postura y HAA en ponedoras",
    alcance: "Gallinas ponedoras comerciales (Hy-Line, ISA Brown, Lohmann) y referencia general para manejo lumínico en codorniz.",
    estado: "pendiente",
    notaVerificacion: "Pendiente enlazar URL directa a fichas técnicas oficiales por línea genética.",
    fuenteEtiqueta: "Hy-Line / Hendrix · Postura",
    moduloEtiqueta: "Gallinas y Postura",
    rutaApp: "/produccion/gallinas",
    implementa: [
      { que: "Fin de postura, peso de venta y etapas del ciclo leídos de `app_settings`", archivo: "src/lib/settings.ts", token: "fin_postura_weeks" },
      { que: "Observaciones diarias de postura que alimentan HD% y HAA", archivo: "src/lib/analytics/laying-observations.ts", token: "export" }
    ],
    limite: "Las curvas de postura y el fotoperiodo son los que la granja declare. Si cambias de línea genética, la curva objetivo hay que actualizarla a mano.",
  },
  {
    id: "guia-inia-fao-cuyes-conejos",
    codigo: "Manuales INIA / FAO · Cuyes y Conejos",
    tipo: "guia",
    etiquetaTipo: "Guía de manejo",
    autoridad: "INIA / FAO Producción Animal",
    jurisdiccion: "Internacional",
    titulo: "Reproducción controlada, gestación, nidal, destete y manejo sanitario en mamíferos menores",
    alcance: "Cunicultura (conejos) y cuyicultura (cuyes/curíes) en sistemas familiares y comerciales.",
    estado: "pendiente",
    notaVerificacion: "Pendiente enlazar URL directa a las publicaciones técnicas específicas de FAO/INIA.",
    fuenteEtiqueta: "FAO / INIA · Cunicultura y Cuyicultura",
    moduloEtiqueta: "Reproducción e Incubación",
    rutaApp: "/produccion/incubacion",
    implementa: [
      { que: "Parámetros por especie: gestación de 31–32 días en coneja y 64–68 en hembra de cuy", archivo: "src/lib/species-params.ts", token: "gestationDaysRange" },
      { que: "Calendarios sanitarios por especie", archivo: "src/lib/vaccination-schedules.ts", token: "VACCINATION_SCHEDULES" }
    ],
    limite: "Los parámetros de mamíferos menores vienen de manuales técnicos, no de una norma colombiana: son criterio de manejo, no exigencia legal.",
  },
  {
    id: "norm-ica-30292-agrosavia",
    codigo: "AGROSAVIA Compostaje · Antecedente ICA 30292/2017",
    tipo: "guia",
    etiquetaTipo: "Guía técnica (antecedente derogado)",
    autoridad: "AGROSAVIA / ICA (histórico Newcastle)",
    jurisdiccion: "Colombia",
    titulo: "Compostaje técnico de mortalidad y excretas (3:1:1 y 7:2:2) y trazabilidad sanitaria de gallinaza",
    alcance: "Guía operativa de compostaje aeróbico para excretas y mortalidad en granja. Nota normativa: la Res. ICA 30292/2017 sobre Newcastle (que regulaba movilización de gallinaza sanitizada) fue derogada tras la declaratoria sanitaria (Res. ICA 094488/2021).",
    estado: "reemplazado",
    notaVerificacion: "Res. ICA 30292/2017 derogada/reemplazada en el marco de Newcastle (Res. ICA 094488/2021); las proporciones 3:1:1 y 7:2:2 provienen de guías técnicas AGROSAVIA y permanecen pendientes de enlace directo al manual oficial.",
    fuenteEtiqueta: "AGROSAVIA · Publicaciones de Compostaje",
    moduloEtiqueta: "Gallinaza y Compostaje",
    rutaApp: "/operaciones/compostaje",
    implementa: [
      { que: "Cálculo del material carbonoso para las fórmulas 3:1:1 y 7:2:2", archivo: "src/lib/compost-formula.ts", token: "3:1:1" },
      { que: "Sugerencia de carbono por lote en el módulo de compostaje", archivo: "src/lib/compost-formula.ts", token: "suggestCarbonKg" }
    ],
    limite: "La Res. ICA 30292/2017 quedó reemplazada por la Res. ICA 094488/2021 y no era una norma de compostaje. La base operativa real son los manuales de AGROSAVIA, que es lo que la app calcula.",
  }
];

export const NORMATIVA_GRUPOS = [
  {
    id: "norma",
    titulo: "Requisitos legales",
    resumen: "Lo que el ICA, el INVIMA, la DIAN o MinAgricultura sí exigen, con su sanción detrás.",
  },
  {
    id: "estandar",
    titulo: "Estándares y NTC",
    resumen: "Referencias técnicas voluntarias: elevan el estándar comercial, pero no son obligación legal salvo adopción expresa.",
  },
  {
    id: "guia",
    titulo: "Guías técnicas",
    resumen: "Manuales de manejo de casas genéticas e instituciones. Son buen criterio de trabajo, no requisito.",
  },
] as const;

export const NORMATIVA_RESUMEN = {
  total: NORMATIVA_ITEMS.length,
  verificadas: NORMATIVA_ITEMS.filter((i) => i.estado === "verificado").length,
  pendientes: NORMATIVA_ITEMS.filter((i) => i.estado === "pendiente").length,
  reemplazados: NORMATIVA_ITEMS.filter((i) => i.estado === "reemplazado").length,
  porTipo: {
    norma: NORMATIVA_ITEMS.filter((i) => i.tipo === "norma").length,
    estandar: NORMATIVA_ITEMS.filter((i) => i.tipo === "estandar").length,
    guia: NORMATIVA_ITEMS.filter((i) => i.tipo === "guia").length,
  },
};

export const NORMATIVA_ADVERTENCIA = {
  texto:
    "Esta página es una guía operativa, no asesoría legal. Resume el catálogo normativo que la app carga para recordar cumplimientos y explicar qué calcula cada módulo; no interpreta las resoluciones del ICA, no sustituye su consulta en la fuente oficial y no reemplaza el criterio de un abogado, un contador o el médico veterinario responsable de la granja. Antes de una visita, un despacho o una declaración, verifica el texto vigente.",
  enlaces: [
    { href: "/metodologia", label: "Cómo calcula BioCorral" },
    { href: "/contacto", label: "Escríbenos" },
  ],
};

export const NORMATIVA_PANEL = {
  /** Etiquetas tal como las muestra la app en Configuración › Catálogos › Normas. */
  etiquetas: [
    `Versión ${NORMATIVA_VERSION}`,
    `${NORMATIVA_RESUMEN.total} referencias`,
    `${NORMATIVA_RESUMEN.verificadas} verificadas · ${NORMATIVA_RESUMEN.pendientes} pendientes`,
    `${NORMATIVA_RESUMEN.porTipo.norma} obligatorias · ${NORMATIVA_RESUMEN.porTipo.estandar} estándares · ${NORMATIVA_RESUMEN.porTipo.guia} guías`,
  ],
};

export const NORMATIVA_IMAGEN = {
  src: "/images/guia/catalogo-normas.webp",
  alt:
    "Captura de la pantalla Configuración › Catálogos › Normas de BioCorral: catálogo de normas, estándares y guías aplicables con su versión, conteo de referencias y filtros por tipo.",
  pie:
    "Configuración › Catálogos › Normas, en la app. La cabecera declara la versión del catálogo y el conteo real: cero referencias verificadas por un especialista hasta hoy. Al hacer clic en «Ocultar detalle» cada ficha muestra su checklist, sus preguntas para Gina y su enlace a la fuente oficial.",
};
