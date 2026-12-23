/**
 * Registro de novedades del producto, espejo verificable de `CHANGELOG.md` y de
 * las piezas publicadas en el sitio. Cada entrada declara dónde se comprueba.
 */

export type NovedadTipo = "agregado" | "cambiado" | "corregido";
export type NovedadEstado = "publicada" | "en_preparacion";

export interface NovedadEvidencia {
  /** Ruta dentro del repositorio. */
  archivo: string;
  /** Fragmento literal que debe aparecer en ese archivo. Si falta, basta que exista el archivo. */
  texto?: string;
}

export interface NovedadCambio {
  tipo: NovedadTipo;
  titulo: string;
  detalle: string;
  /** Ruta viva del sitio a la que se puede ir para comprobarlo, si existe. */
  ruta?: string;
  evidencia: NovedadEvidencia;
}

export interface NovedadVersion {
  version: string;
  fecha: string;
  fechaLegible: string;
  estado: NovedadEstado;
  titular: string;
  resumen: string;
  paraQuien: string[];
  cambios: NovedadCambio[];
}

const CHANGELOG: NovedadEvidencia = { archivo: "CHANGELOG.md" };
const withChangelog = (texto: string): NovedadEvidencia => ({ ...CHANGELOG, texto });

export const NOVEDADES_CAMBIO_TIPOS: Record<NovedadTipo, string> = {
  agregado: "Agregado",
  cambiado: "Cambiado",
  corregido: "Corregido",
};

export const NOVEDADES_ESTADOS: Record<NovedadEstado, string> = {
  publicada: "Publicada",
  en_preparacion: "En preparación",
};

export const NOVEDADES_VERSIONES: NovedadVersion[] = [
  {
    version: "Sin publicar",
    fecha: "2026-12-03",
    fechaLegible: "3 de diciembre de 2026",
    estado: "en_preparacion",
    titular: "El producto pasa a llamarse BioCorral",
    resumen:
      "La marca se unifica en documentación, interfaz, logotipos y metadatos, y el repositorio se renombra. Iwagé queda como ecosistema matriz. Los identificadores técnicos, las rutas y los dominios heredados se conservan para no romper nada de quien ya usa la app.",
    paraQuien: ["Todo quien nos cite", "Desarrolladores que integran"],
    cambios: [
      {
        tipo: "cambiado",
        titulo: "Cambio de marca con historial intacto",
        detalle:
          "Las entradas anteriores del registro conservan sus nombres y fechas originales: lo que se publicó como IwaGranja sigue firmado así en el changelog.",
        evidencia: withChangelog("Identificadores técnicos heredados, rutas y dominios actuales se conservan por compatibilidad."),
      },
      {
        tipo: "cambiado",
        titulo: "Todavía no está desplegado",
        detalle:
          "El propio changelog lo declara: el cambio visible en el sitio sigue pendiente de despliegue y verificación. Preferimos decirlo antes que anunciarlo por adelantado.",
        evidencia: withChangelog("El cambio visible en el sitio sigue pendiente de despliegue y verificación"),
      },
    ],
  },
  {
    version: "1.2.0",
    fecha: "2026-11-17",
    fechaLegible: "17 de noviembre de 2026",
    estado: "publicada",
    titular: "El asistente sale del galpón: Telegram, API y servidor MCP",
    resumen:
      "Se cierran las dos primeras rutas del producto. La operadora Gina empieza a entregar su briefing sola, se puede operar por Telegram y por API, y el agente queda expuesto como herramientas documentadas. También se corrige un error contable que subdeclaraba la deuda de los clientes.",
    paraQuien: ["Productores y técnicos", "Integraciones y desarrolladores", "Quien revisa los números"],
    cambios: [
      {
        tipo: "agregado",
        titulo: "Briefing diario proactivo",
        detalle:
          "Un cron entrega cada mañana el resumen de la granja en la bandeja, por notificación y por Telegram, con la marca horaria de Bogotá.",
        evidencia: withChangelog("Gina proactiva"),
      },
      {
        tipo: "agregado",
        titulo: "Telegram bidireccional con confirmación auditada",
        detalle:
          "Consulta y registra desde el chat: los comandos de resumen y parte se responden ahí, y toda escritura queda con origen y chat identificados.",
        ruta: "/guia",
        evidencia: withChangelog("Telegram bidireccional"),
      },
      {
        tipo: "agregado",
        titulo: "API de herramientas del agente y servidor MCP",
        detalle:
          "Las acciones del asistente se exponen con tokens de alcance de lectura y escritura, límite de frecuencia y auditoría propia, más un endpoint MCP sobre el mismo ejecutor.",
        evidencia: withChangelog("API v1 de herramientas del agente"),
      },
      {
        tipo: "agregado",
        titulo: "Telemetría de adopción",
        detalle:
          "Cuánto tarda un productor nuevo en dejar de registrar en papel y cuántos registros hace por minuto, incluido sin señal. Sirve para medir el producto, no para vigilar a nadie.",
        evidencia: withChangelog("Telemetría de adopción persistida"),
      },
      {
        tipo: "agregado",
        titulo: "Protocolo de pilotos escrito",
        detalle:
          "Antes de contar un caso como piloto se fijan los criterios: mínimo de granjas, días de seguimiento y adherencia exigida.",
        evidencia: withChangelog("Protocolo de pilotos"),
      },
      {
        tipo: "corregido",
        titulo: "Cobros y pagos por el valor bruto de la factura",
        detalle:
          "Las ventas a crédito guardaban el valor neto tributario como deuda del comprador, restando impuestos que el comprador sí debe. La deuda volvió al bruto y el desglose tributario quedó en la transacción.",
        ruta: "/funcionalidades/finanzas-contabilidad-analitica",
        evidencia: withChangelog("Cuentas por cobrar y pagar por el valor bruto de la factura"),
      },
      {
        tipo: "cambiado",
        titulo: "Capacidades declaradas donde los buscadores y la IA las leen",
        detalle:
          "El archivo de instrucciones para modelos y buscadores pasó a listar las capacidades agénticas verificables, con fechas de sitemap reales y las rutas privadas excluidas por prueba.",
        evidencia: withChangelog("llms.txt"),
      },
    ],
  },
  {
    version: "1.1.0",
    fecha: "2026-11-13",
    fechaLegible: "13 de noviembre de 2026",
    estado: "publicada",
    titular: "De gallinas a seis especies, y funcionando sin señal",
    resumen:
      "La plataforma deja de ser avícola a secas: entra el modelo polimórfico por especie, la app se vuelve usable sin cobertura y aparece la operadora Gina con lectura de facturas por cámara. Se formaliza el modelo de código abierto con licencia dual.",
    paraQuien: ["Granjas mixtas", "Trabajo de campo sin cobertura", "Comunidad de código abierto"],
    cambios: [
      {
        tipo: "agregado",
        titulo: "Seis especies en un solo modelo",
        detalle:
          "Lote e individuo comparten esquema para ponedoras, engorde, codorniz, pato, conejo y cuy, con trazabilidad de tres generaciones y control de consanguinidad.",
        ruta: "/especies",
        evidencia: withChangelog("Plataforma Multi-Especie (6 especies)"),
      },
      {
        tipo: "agregado",
        titulo: "Aplicación instalable que funciona sin señal",
        detalle:
          "La copia completa se queda en el teléfono, lo registrado sin cobertura entra a una cola de sincronización que no duplica al reconectar, y las notas de voz se graban en el galpón.",
        ruta: "/funcionalidades/offline-y-qr",
        evidencia: withChangelog("PWA Offline-First e IndexedDB"),
      },
      {
        tipo: "agregado",
        titulo: "Gina, la operadora que no escribe sin confirmar",
        detalle:
          "Consulta los datos en vivo, lee facturas y etiquetas con la cámara, recuerda el historial de la granja y siempre muestra una tarjeta de confirmación antes de guardar.",
        evidencia: withChangelog("Gina (Asistente Operativa)"),
      },
      {
        tipo: "agregado",
        titulo: "Arranque según el tamaño de la granja",
        detalle:
          "Un asistente de tres pasos en el primer día, con importación de lista, y módulos que se desbloquean al crecer en vez de aparecer todos de golpe.",
        ruta: "/perfiles",
        evidencia: withChangelog("Onboarding Progresivo (Pequeño vs. Mediano)"),
      },
      {
        tipo: "agregado",
        titulo: "Norma y técnica dentro del cálculo",
        detalle:
          "Clasificación de huevo por calibre, listas de bioseguridad y bienestar, compostaje térmico de referencia, cierre diario con hash y contabilidad analítica con prorrateo de indirectos.",
        ruta: "/normativa",
        evidencia: withChangelog("Estándares Técnicos y Normativos"),
      },
      {
        tipo: "agregado",
        titulo: "Código abierto con licencia dual formalizada",
        detalle:
          "Se publican el documento de licencia comercial y la estrategia de código abierto junto a la licencia base del núcleo.",
        ruta: "/open-source",
        evidencia: withChangelog("Formalización Open-Core y Licenciamiento Dual"),
      },
    ],
  },
  {
    version: "1.0.0",
    fecha: "2026-08-08",
    fechaLegible: "8 de agosto de 2026",
    estado: "publicada",
    titular: "Primer lanzamiento: la gestión completa de la granja",
    resumen:
      "Sale la primera versión bajo el nombre IwaGranja, con producción, inventarios, sanidad, operaciones, finanzas, análisis y configuración, y las finanzas conectadas a todas las demás áreas.",
    paraQuien: ["Productores avícolas"],
    cambios: [
      {
        tipo: "agregado",
        titulo: "Lanzamiento inicial",
        detalle:
          "Sistema completo de gestión, con diccionario de datos desde el principio y las finanzas alimentadas por las operaciones en vez de digitarse aparte.",
        evidencia: withChangelog("Sistema de gestión avícola completo"),
      },
      {
        tipo: "agregado",
        titulo: "Licencia GNU AGPLv3 desde la primera línea",
        detalle:
          "El núcleo se publicó abierto desde el inicio, no como gesto de marketing posterior.",
        ruta: "/open-source",
        evidencia: withChangelog("Licencia GNU AGPLv3."),
      },
    ],
  },
];

/** Piezas del sitio publicadas en la oleada de contenido de diciembre de 2026. */
export interface NovedadPieza {
  fecha: string;
  titulo: string;
  descripcion: string;
  ruta: string;
  evidencia: NovedadEvidencia;
}

export const NOVEDADES_PIEZAS: NovedadPieza[] = [
  {
    fecha: "2026-12-23",
    titulo: "Kit de prensa",
    descripcion:
      "Logos, paleta, capturas reales, cifras con su fuente y contacto en una sola página, con lo que preferimos que no se publique.",
    ruta: "/prensa",
    evidencia: { archivo: "src/app/prensa/page.tsx" },
  },
  {
    fecha: "2026-12-23",
    titulo: "Cómo calcula BioCorral y qué normativa conoce",
    descripcion:
      "Las 77 fichas de cálculo con sus convenciones y límites, y las 12 referencias del catálogo con su estado real de verificación.",
    ruta: "/metodologia",
    evidencia: { archivo: "docs/formulas-y-calculos.md", texto: "## 1." },
  },
  {
    fecha: "2026-12-23",
    titulo: "Centro de ayuda: glosario, preguntas frecuentes y borrado de cuenta",
    descripcion:
      "Términos técnicos con su fórmula real, respuestas de soporte ancladas al código y el procedimiento para pedir la supresión de datos.",
    ruta: "/glosario",
    evidencia: { archivo: "src/app/glosario/page.tsx" },
  },
  {
    fecha: "2026-12-23",
    titulo: "Demo pública con datos de ejemplo",
    descripcion:
      "El ciclo diario del producto, usable sin crear cuenta y sin que ningún dato salga del navegador.",
    ruta: "/demo",
    evidencia: { archivo: "src/app/demo/page.tsx" },
  },
  {
    fecha: "2026-12-23",
    titulo: "Tour de la primera semana",
    descripcion:
      "Seis pantallas en el orden real en que un productor las necesita, con capturas de la app.",
    ruta: "/tour",
    evidencia: { archivo: "src/app/tour/page.tsx" },
  },
  {
    fecha: "2026-12-23",
    titulo: "Seis páginas de especie y seis perfiles de granja",
    descripcion:
      "Qué hace la app con cada especie y qué cambia según el propósito de la granja, con los parámetros que el producto carga.",
    ruta: "/especies",
    evidencia: { archivo: "src/lib/species-pages.ts" },
  },
  {
    fecha: "2026-12-21",
    titulo: "Calculadora de punto de equilibrio",
    descripcion:
      "La misma fórmula que usa la app, publicada con su ficha de cálculo y sin enviar datos a ningún servidor.",
    ruta: "/recursos/herramientas/punto-de-equilibrio",
    evidencia: { archivo: "src/app/recursos/herramientas/punto-de-equilibrio/page.tsx" },
  },
];

export const NOVEDADES_NOTA_VERSION =
  "BioCorral sigue Versionado Semántico. Las versiones y fechas de esta página salen del changelog del repositorio, y cada afirmación dice dónde se comprueba.";

/** Última versión publicada: las entradas en preparación no se cuentan. */
export function ultimaVersionPublicada(): string {
  const publicada = NOVEDADES_VERSIONES.find((version) => version.estado === "publicada");
  if (!publicada) throw new Error("El registro no tiene ninguna versión publicada");
  return publicada.version;
}

export const NOVEDADES_ENLACES = [
  { href: "/prensa", label: "Kit de prensa", descripcion: "Logos, cifras con fuente y contacto." },
  { href: "/metodologia", label: "Cómo calcula BioCorral", descripcion: "Las fichas detrás de cada número." },
  { href: "/open-source", label: "Código abierto", descripcion: "Licencia, repositorio y cómo participar." },
  { href: "/bitacora", label: "Artículos y bitácoras", descripcion: "Las notas técnicas largas." },
] as const;
