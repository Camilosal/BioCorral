import { APP_BRAND, APP_DEVELOPER } from "@/lib/branding";
import { LEGAL } from "@/lib/legal";

/**
 * Kit de prensa. Todo lo que aquí se afirma se puede recomputar del repositorio:
 * los activos se miden en disco, las cifras salen de su archivo fuente y la
 * identidad se lee de los mismos módulos que usan la app y las páginas legales.
 */

export const PRENSA_SITIO = "https://biocorral.iwage.co";
export const PRENSA_REPO = "https://github.com/Camilosal/BioCorral";
export const PRENSA_LICENCIA_CODIGO = "GNU AGPL-3.0";
export const PRENSA_VERIFICADO = "23 de diciembre de 2026";

export interface PrensaActivo {
  ruta: string;
  nombre: string;
  uso: string;
  ancho: number;
  alto: number;
  formato: "WebP" | "PNG";
}

export const PRENSA_LOGOS: PrensaActivo[] = [
  {
    ruta: "/logo-biocorral-horizontal.webp",
    nombre: "BioCorral horizontal",
    uso: "Uso general: notas de prensa, cabeceras, firmas de correo.",
    ancho: 1057,
    alto: 368,
    formato: "WebP",
  },
  {
    ruta: "/logo-biocorral.webp",
    nombre: "BioCorral cuadrado",
    uso: "Recuadros, avatares y tarjetas donde no cabe la versión horizontal.",
    ancho: 310,
    alto: 310,
    formato: "WebP",
  },
  {
    ruta: "/logo-biocorral-mark.webp",
    nombre: "Isotipo",
    uso: "Icono de aplicación, sellos pequeños y espacios muy comprimidos.",
    ancho: 512,
    alto: 512,
    formato: "WebP",
  },
  {
    ruta: "/icon-512.png",
    nombre: "Icono de aplicación (PNG)",
    uso: "Cuando el medio no acepta WebP.",
    ancho: 512,
    alto: 512,
    formato: "PNG",
  },
  {
    ruta: "/icon-192.png",
    nombre: "Icono de aplicación pequeño (PNG)",
    uso: "Listados y miniaturas.",
    ancho: 192,
    alto: 192,
    formato: "PNG",
  },
];

export const PRENSA_GRAFICOS: PrensaActivo[] = [
  {
    ruta: "/hero-illustration.webp",
    nombre: "Ilustración institucional",
    uso: "Cabecera de nota o artículo. También disponible en PNG.",
    ancho: 1024,
    alto: 768,
    formato: "WebP",
  },
  {
    ruta: "/modules-diagram.png",
    nombre: "Diagrama de módulos",
    uso: "Explicar cómo se conectan las áreas de la app.",
    ancho: 1024,
    alto: 1024,
    formato: "PNG",
  },
  {
    ruta: "/traceability-flow.png",
    nombre: "Flujo de trazabilidad",
    uso: "Mostrar el recorrido del dato, de la captura en galpón al reporte.",
    ancho: 1792,
    alto: 1024,
    formato: "PNG",
  },
];

export interface PrensaCaptura {
  ruta: string;
  pantalla: string;
  que_muestra: string;
  ancho: number;
  alto: number;
}

export const PRENSA_CAPTURAS: PrensaCaptura[] = [
  {
    ruta: "/images/guia/inicio-dashboard.webp",
    pantalla: "Inicio",
    que_muestra: "La torre de control del día: resumen, tareas y accesos directos de la granja.",
    ancho: 1366,
    alto: 860,
  },
  {
    ruta: "/images/guia/tour-rutinas.webp",
    pantalla: "Planeación › Calendario",
    que_muestra: "Los contadores de cumplimiento del calendario y la rutina activa del día con sus tareas pendientes.",
    ancho: 1200,
    alto: 750,
  },
  {
    ruta: "/images/guia/produccion-huevos.webp",
    pantalla: "Producción › Huevos",
    que_muestra: "Tarjetas de resumen, la tendencia diaria y la tabla de recolecciones registradas.",
    ancho: 1200,
    alto: 750,
  },
  {
    ruta: "/images/guia/alimentacion-gestion.webp",
    pantalla: "Producción › Alimentación",
    que_muestra: "Tipos de alimento, movimientos de entrada y consumo, y los programas automáticos de ración.",
    ancho: 1200,
    alto: 750,
  },
  {
    ruta: "/images/guia/sanidad-calendario.webp",
    pantalla: "Sanidad › Calendario",
    que_muestra: "Las vacunas programadas con los días restantes hasta el vencimiento y su botón de aplicación.",
    ancho: 1200,
    alto: 750,
  },
  {
    ruta: "/images/guia/catalogo-normas.webp",
    pantalla: "Configuración › Catálogos › Normas",
    que_muestra: "El catálogo de referencias con su estado real de verificación, sin maquillar.",
    ancho: 1200,
    alto: 820,
  },
];

export interface PrensaColor {
  token: string;
  hex: string;
  nombre: string;
  uso: string;
}

export const PRENSA_PALETA: PrensaColor[] = [
  { token: "color.forest", hex: "#315245", nombre: "Verde bosque", uso: "Estructura, superficies de marca y navegación." },
  { token: "color.forest-dark", hex: "#26463A", nombre: "Verde bosque oscuro", uso: "Fondos profundos y estados presionados." },
  { token: "color.paper", hex: "#F3EDE0", nombre: "Crema", uso: "Fondo de página, la superficie editorial del producto." },
  { token: "color.ochre", hex: "#B17A45", nombre: "Ocre", uso: "Acento secundario, nunca señal de estado crítico." },
  { token: "color.terracotta", hex: "#C76E4C", nombre: "Terracota", uso: "Acento cálido para énfasis no críticos." },
  { token: "color.graphite", hex: "#253238", nombre: "Grafito", uso: "Texto y contornos sobre crema." },
  { token: "color.success", hex: "#286B4A", nombre: "Éxito", uso: "Estados de salud y confirmaciones." },
  { token: "color.warning", hex: "#9A5C1A", nombre: "Advertencia", uso: "Alertas que piden atención, sin bloquear." },
  { token: "color.danger", hex: "#A83F32", nombre: "Peligro", uso: "Riesgo sanitario o pérdida de datos." },
];

export const PRENSA_TIPOGRAFIAS = [
  { rol: "Títulos editoriales", familia: "Fraunces", respaldo: "Georgia, serif" },
  { rol: "Interfaz, texto corrido y cifras", familia: "Inter", respaldo: "system-ui, sans-serif" },
] as const;

export interface PrensaCifra {
  valor: string;
  etiqueta: string;
  /** Archivo del repositorio de donde se recomputa el número. */
  fuente: string;
}

export const PRENSA_CIFRAS: PrensaCifra[] = [
  { valor: "6", etiqueta: "especies gestionadas en un solo modelo", fuente: "src/lib/species-pages.ts" },
  { valor: "77", etiqueta: "fichas de cálculo publicadas, con su fórmula", fuente: "docs/formulas-y-calculos.md" },
  { valor: "216", etiqueta: "parámetros de referencia curados", fuente: "db/seed/reference-settings-canonical.sql" },
  { valor: "12", etiqueta: "referencias normativas cargadas en el catálogo", fuente: "db/seed/normative-catalog-canonical.sql" },
  { valor: "0", etiqueta: "de esas referencias verificadas contra el texto vigente", fuente: "db/seed/normative-catalog-canonical.sql" },
  { valor: "74", etiqueta: "capturas reales de pantalla publicadas", fuente: "public/images/guia" },
  { valor: "167", etiqueta: "archivos de prueba automatizada", fuente: "tests" },
  { valor: "53", etiqueta: "páginas públicas indexables del sitio", fuente: "src/lib/seo.ts" },
  { valor: "4", etiqueta: "calculadoras abiertas, sin cuenta y sin enviar datos", fuente: "src/app/recursos/herramientas" },
];

export const PRENSA_TEXTOS = {
  corta:
    "BioCorral: control de granjas mixtas en Colombia. Seis especies, sanidad, inventarios, finanzas por lote y trabajo sin señal. Núcleo de código abierto.",
  media:
    "BioCorral es una aplicación web y instalable para administrar granjas mixtas en Colombia: registra producción, alimento, sanidad, inventarios y finanzas por lote y por especie, y funciona sin señal de celular. El núcleo es código abierto bajo GNU AGPL-3.0 y se desarrolla desde Ibagué, Tolima.",
  larga:
    "BioCorral, desarrollado por " +
    APP_DEVELOPER.name +
    " bajo el ecosistema Iwagé, es una plataforma de gestión para granjas mixtas de pequeño y mediano tamaño. Cubre gallinas ponedoras, pollos de engorde, codornices, patos, conejos y cuyes con un mismo modelo de datos, y enlaza lo que pasa en el galpón con lo que pasa en el bolsillo: ración e inventario de alimento, plan sanitario con bloqueos por tiempo de retiro, clasificación de huevo por calibre, costos por lote y punto de equilibrio. El producto está pensado para condiciones reales de campo —sol directo, sin cobertura, con guantes puestos— y por eso funciona sin conexión, identifica cada estación con código QR y exige confirmación explícita antes de escribir cualquier dato. El núcleo se publica bajo GNU AGPL-3.0, sus fórmulas de cálculo están documentadas ficha por ficha en el repositorio y su catálogo de parámetros de referencia se versiona con el código.",
} as const;

export const PRENSA_COMO_CITAR = [
  "BioCorral, en una sola palabra y con la B mayúscula.",
  "Cuando corresponda: BioCorral · por Iwagé.",
  `Enlace canónico: ${PRENSA_SITIO}`,
  "Si se menciona el código: repositorio público y licencia GNU AGPL-3.0.",
] as const;

export const PRENSA_LIMITES = [
  {
    titulo: "Sin cifras de adopción",
    texto:
      "No publicamos número de usuarios, granjas activas ni facturación. Mientras no tengamos el dato medido y con período claro, preferimos decir que no lo tenemos.",
  },
  {
    titulo: "Sin testimonios ni casos sin autorización",
    texto:
      "Ningún productor aparece con nombre, foto o cifras suyas sin consentimiento escrito. Por eso no hay casos de éxito en este kit, aunque los tengamos en campo.",
  },
  {
    titulo: "Sin precios de terceros",
    texto:
      "No citamos cuánto cuesta otro producto. Cambian sin avisar y verificarlos en cada nota no es nuestra función.",
  },
  {
    titulo: "El catálogo normativo no está verificado",
    texto:
      "La app carga 12 referencias sanitarias y técnicas, pero cero han sido cotejadas contra el texto oficial vigente por un especialista. La página de normativa lo dice en la propia pantalla.",
  },
  {
    titulo: "No es un sello ni una certificación",
    texto:
      "BioCorral no certifica, no autoriza y no reemplaza al médico veterinario zootecnista ni al técnico responsable. Es una herramienta de registro y cálculo.",
  },
  {
    titulo: "La marca todavía está en tránsito",
    texto:
      "El cambio de nombre a BioCorral está publicado en el repositorio pero pendiente de despliegue en el sitio: puede encontrar pantallas y documentos firmados como IwaGranja o como El Gallinero, que es el nombre que aún se lee en las capturas de este kit.",
  },
] as const;

export const PRENSA_CONTACTO = {
  email: LEGAL.email,
  ciudad: LEGAL.ciudad,
  operado: LEGAL.razonSocial,
  persona: LEGAL.tipoPersona,
  nit: LEGAL.nit,
  marca: LEGAL.marca,
  slogan: APP_BRAND.slogan,
  desarrollador: { nombre: APP_DEVELOPER.name, url: APP_DEVELOPER.url },
  tiempoRespuesta: "1 día hábil",
} as const;

export const PRENSA_ENLACES = [
  { href: "/nosotros", label: "Quiénes somos", descripcion: "La historia y el porqué del proyecto." },
  { href: "/metodologia", label: "Cómo calcula BioCorral", descripcion: "Las fichas, sus convenciones y sus límites." },
  { href: "/normativa", label: "Normativa aplicada", descripcion: "Qué referencias conoce la app y cuáles faltan verificar." },
  { href: "/open-source", label: "Código abierto", descripcion: "Licencia, repositorio y cómo participar." },
  { href: "/recursos/novedades", label: "Novedades por versión", descripcion: "Qué cambió, cuándo y para quién." },
  { href: "/contacto", label: "Contacto y acompañamiento", descripcion: "El canal para pedidos de entrevista o material." },
] as const;
