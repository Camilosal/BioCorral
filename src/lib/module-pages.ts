export interface ModulePageStep {
  paso: string;
  detalle: string;
}

export interface ModulePage {
  slug: string;
  title: string;
  summary: string;
  queResuelve: string;
  captura: { src: string; alt: string; dims: { width: number; height: number } };
  flujo: ModulePageStep[];
  guiaSlug: string;
  herramienta?: { href: string; label: string };
  queNoHace: string[];
}

/**
 * Superficie A del plan de contenido: una página por módulo con qué resuelve,
 * captura real, flujo en 3 pasos, enlace a su guía y calculadora, y qué no hace.
 * Las capturas se recapturan del producto real en viewport 1200x750.
 */
export const MODULE_PAGES: ModulePage[] = [
  {
    slug: "sanidad-bloqueos-retiro",
    title: "Sanidad y bloqueos de retiro",
    summary:
      "Vademécum ICA, tratamientos con tiempos de retiro y bloqueos automáticos que impiden vender o beneficiar un lote mientras dure la carencia.",
    queResuelve:
      "El módulo de sanidad concentra el vademécum ICA, los tratamientos y sus tiempos de retiro farmacológico. Cuando registras un producto con días de retiro mayores a cero, BioCorral calcula la fecha límite y bloquea preventivamente la venta de huevo, la carne y el beneficio del lote, la gallina o la ubicación afectada hasta que la carencia vence.",
    captura: {
      src: "/images/guia/sanidad-control.webp",
      alt: "Control sanitario de BioCorral con el historial de vacunaciones y tratamientos, su costo por producto y la fecha de retiro ICA marcada en el lote afectado",
      dims: { width: 1200, height: 750 },
    },
    flujo: [
      {
        paso: "Registra el tratamiento",
        detalle:
          "Elige el producto del vademécum ICA —que precarga principio activo, vía y días de retiro— o escanea la etiqueta del frasco para extraer registro, lote y vencimiento.",
      },
      {
        paso: "El sistema fija el bloqueo",
        detalle:
          "Calcula la fecha «retiro hasta» y bloquea preventivamente la venta y la faena del lote, la gallina o la ubicación afectada mientras corra la carencia.",
      },
      {
        paso: "Sigue el desbloqueo",
        detalle:
          "Las alertas muestran qué lotes están retenidos y cuánto falta; cuando la fecha límite pasa, el lote vuelve a estar disponible para venta y beneficio.",
      },
    ],
    guiaSlug: "control-sanitario",
    queNoHace: [
      "No diagnostica ni sustituye la prescripción veterinaria: precarga datos oficiales del producto, pero la indicación la decide y firma el profesional responsable.",
      "No emite certificados ni documentos oficiales del ICA: organiza tu evidencia interna de tratamientos y bloqueos, no reemplaza el registro gubernamental.",
    ],
  },
  {
    slug: "finanzas-contabilidad-analitica",
    title: "Finanzas y contabilidad analítica",
    summary:
      "Ingresos, costos y márgenes por especie, lote y calibre, con prorrateo de gastos compartidos y costo unitario real para decidir precios.",
    queResuelve:
      "La contabilidad analítica reparte el movimiento económico de la granja por línea productiva: muestra ingresos, costos, utilidad y margen por especie, lote y calibre, prorratea los gastos indirectos compartidos cuando el módulo de centros de costo está activo y contrasta el costo unitario real con el precio promedio de venta de cada producto.",
    captura: {
      src: "/images/guia/finanzas-contabilidad-analitica.webp",
      alt: "Detalle analítico de BioCorral por especie y por galpón con ingresos, costo directo, gastos compartidos, costo total, alimento consumido, ganancia y margen porcentual",
      dims: { width: 1200, height: 750 },
    },
    flujo: [
      {
        paso: "Registra el movimiento",
        detalle:
          "Carga ventas, compras, egresos y nómina con su especie, lote y categoría del catálogo estándar, desde la web o con la captura rápida cuando no hay señal.",
      },
      {
        paso: "Revisa el costo por línea",
        detalle:
          "El análisis separa los costos directos por especie y lote y prorratea los gastos compartidos entre las líneas que los consumen cuando hay centros de costo activos.",
      },
      {
        paso: "Contrasta costo y precio",
        detalle:
          "Compara el costo unitario con el precio promedio de venta, revisa el margen por calibre y usa la calculadora pública de punto de equilibrio para fijar precios y cantidades.",
      },
    ],
    guiaSlug: "balance-financiero",
    herramienta: {
      href: "/recursos/herramientas/punto-de-equilibrio",
      label: "Calculadora pública de punto de equilibrio",
    },
    queNoHace: [
      "No reemplaza la contabilidad tributaria ni la declaración de renta: los reportes son analíticos para decidir dentro de la granja, no libros contables oficiales.",
      "No calcula impuestos ni retenciones: las cargas fiscales se determinan con tu contador según la norma vigente.",
    ],
  },
  {
    slug: "registros-por-especie",
    title: "Registros por especie",
    summary:
      "Gallinas y gallos por ficha, lotes por especie y peso por grupo: todo el inventario vivo en un registro unificado filtrable por especie.",
    queResuelve:
      "BioCorral unifica el inventario vivo en un registro por especie: aves individuales —gallinas y gallos— y lotes agrupados de pollos, codornices, patos, conejos y cuyes, cada uno con su origen, su lugar de manejo actual, la cantidad y el peso promedio, más filtros por especie y una composición de la granja que resume aves y kilos por tipo de animal.",
    captura: {
      src: "/images/guia/registros-por-especie.webp",
      alt: "Composición por especie y registro unificado de animales en BioCorral con filtros por gallinas, gallos y lotes de pollos, y columnas de origen, lugar actual, cantidad, peso promedio y peso total por grupo",
      dims: { width: 1200, height: 750 },
    },
    flujo: [
      {
        paso: "Registra aves y lotes",
        detalle:
          "Da de alta cada gallina o gallo con su código y su origen, o crea un lote de pollos, codornices, patos, conejos o cuyes con la cantidad de entrada y su fecha.",
      },
      {
        paso: "Ubícalos y pésalos",
        detalle:
          "Asigna cada grupo a un lugar de manejo —galpón, jaula o corral— y registra el peso; BioCorral calcula el peso promedio y el peso total del grupo.",
      },
      {
        paso: "Filtra por especie",
        detalle:
          "El registro unificado agrupa aves y lotes con filtros por especie para ver de un vistazo la composición, la cantidad y los kilos de cada tipo de animal.",
      },
    ],
    guiaSlug: "gestionar-gallinas",
    queNoHace: [
      "No sustituye el registro oficial del ICA ni la trazabilidad de predio: organiza tu inventario vivo interno, pero la identificación y el movimiento de animales siguen ante la autoridad.",
      "No registra la producción diaria —postura, faena o mortalidad— ni el control sanitario: esos datos se cargan en sus propios módulos y aquí solo se resume el inventario y su composición.",
    ],
  },
  {
    slug: "alimentacion-y-cobertura",
    title: "Alimentación y cobertura",
    summary:
      "Stock de alimento por ficha, para qué animales sirve, mínimo por producto y días de cobertura restantes para pedir el alimento a tiempo.",
    queResuelve:
      "El inventario de alimentación muestra cuánto alimento queda de cada ficha —concentrados, preparados, frescos y granos—, para qué especies sirve, el stock actual frente al mínimo configurado y los días de cobertura restantes según el consumo del programa, con filtros por especie y alertas de stock bajo.",
    captura: {
      src: "/images/guia/alimentacion-y-cobertura.webp",
      alt: "Inventario de alimentación de BioCorral con filtros por especie —gallinas, gallos, pollos, codornices, patos, conejos y cuyes— y la tabla de alimentos con categoría, stock, stock mínimo y días de cobertura restantes",
      dims: { width: 1200, height: 750 },
    },
    flujo: [
      {
        paso: "Carga el inventario",
        detalle:
          "Registra cada compra de alimento con su ficha —concentrado, preparado, fresco o grano—, la cantidad, el costo y la fecha de entrada al almacén.",
      },
      {
        paso: "Define el consumo",
        detalle:
          "Aplica los consumos del programa de alimentación y fija un stock mínimo por alimento; con eso BioCorral proyecta los días de cobertura restantes.",
      },
      {
        paso: "Pide a tiempo",
        detalle:
          "Filtra por especie, revisa los días restantes de cada alimento y atiende las alertas de stock bajo para hacer el pedido antes de que se agote.",
      },
    ],
    guiaSlug: "inventario-alimentos",
    queNoHace: [
      "No formula raciones ni define requerimientos nutricionales: proyecta la cobertura con el consumo que registres, pero la formulación la decide el técnico o el nutricionista.",
      "No genera pedidos ni compras automáticamente: te avisa cuándo se acaba el alimento, pero la orden con tu proveedor la haces tú.",
    ],
  },
  {
    slug: "inventarios-y-peps",
    title: "Inventarios y PEPS",
    summary:
      "Inventario de huevos con resumen por calibre y movimiento PEPS: cada venta se descuenta primero de los lotes más antiguos, con edad y estado por lote.",
    queResuelve:
      "El inventario de huevos cruza producción, ventas y disponibilidad por tamaño —jumbo, extra, grande, mediano y pequeño— y lleva el movimiento con criterio PEPS: cada venta se descuenta primero de los lotes más antiguos de cada calibre, mostrando la fecha del lote, las unidades iniciales, vendidas y disponibles, la edad en días y si sigue Disponible o está Agotado.",
    captura: {
      src: "/images/guia/inventarios-y-peps.webp",
      alt: "Resumen del inventario de huevos por tamaño en BioCorral y su movimiento PEPS con fecha de lote, unidades iniciales, vendidas y disponibles, edad en días y estado Agotado o Disponible",
      dims: { width: 1200, height: 750 },
    },
    flujo: [
      {
        paso: "Entra la producción",
        detalle:
          "Cada recolección diaria se registra con su calibre —jumbo, extra, grande, mediano o pequeño según la NTC 1240— y crea un lote con fecha propia.",
      },
      {
        paso: "Las ventas descuentan en orden",
        detalle:
          "Al registrar una venta, el sistema descuenta primero las unidades de los lotes más antiguos de ese calibre y actualiza el disponible.",
      },
      {
        paso: "Revisa edad y estado",
        detalle:
          "El resumen por tamaño muestra producido, apto a venta, vendido, perdido y disponible; el movimiento PEPS muestra la edad de cada lote y si está Agotado o Disponible.",
      },
    ],
    guiaSlug: "inventario-huevos",
    herramienta: {
      href: "/recursos/herramientas/costo-por-huevo",
      label: "Calculadora pública de costo por huevo",
    },
    queNoHace: [
      "No administra el alimento ni los insumos del almacén: esos inventarios tienen sus propias fichas con stock, mínimo y días de cobertura; aquí el foco es el huevo y su rotación PEPS.",
      "No contabiliza la venta: descuenta las unidades por lote, pero el ingreso, el costo y el margen de cada venta se analizan en finanzas.",
    ],
  },
  {
    slug: "incubacion-y-reproduccion",
    title: "Incubación y reproducción",
    summary:
      "Incubación natural y artificial multiespecie y reproducción de conejos y cuyes: del huevo cargado al nacimiento, y del empadre al destete.",
    queResuelve:
      "La incubación sigue cada tanda desde que cargas los huevos —especie, lugar destino de las crías, incubadora, bandeja y fecha— hasta la eclosión: calcula la fecha esperada de nacimiento y el día en que se detiene el volteo, y registra ovoscopía y nacimientos con su porcentaje sobre fértiles. En la misma área, la reproducción de conejos y cuyes documenta empadres, partos y destetes por hembra.",
    captura: {
      src: "/images/guia/incubacion-y-reproduccion.webp",
      alt: "Tarjetas de incubaciones activas en BioCorral con contador de días para la eclosión, fecha de inicio, día en que se detiene el volteo, huevos cargados, meta de temperatura y humedad, y botones de ovoscopía y eclosión",
      dims: { width: 1200, height: 750 },
    },
    flujo: [
      {
        paso: "Carga la tanda",
        detalle:
          "Escoge la especie —gallina, codorniz o pato—, el lugar destino de las crías, la incubadora y la bandeja, y define la fecha de inicio y el número de huevos.",
      },
      {
        paso: "Controla la fertilidad",
        detalle:
          "Registra la ovoscopía de cada tanda: los huevos fértiles confirmados y los claros o abortos retirados, contra los huevos cargados.",
      },
      {
        paso: "Cierra la eclosión",
        detalle:
          "Al nacer, registra las crías nacidas —hembras y machos en gallina— y la tanda pasa al historial con su porcentaje de eclosión sobre fértiles.",
      },
    ],
    guiaSlug: "incubacion",
    queNoHace: [
      "No decide la técnica de incubación ni reemplaza el manejo de la nacedora: registra la tanda, las fechas calculadas y los resultados que capturas.",
      "No garantiza la fertilidad ni el porcentaje de nacimiento: la meta de eclosión es un parámetro para evaluar los resultados, no una promesa.",
      "No cría animales por ti: la reproducción documenta empadres, partos y destetes, pero el plan genético y la selección de reproductores siguen siendo del productor.",
    ],
  },
  {
    slug: "compostaje-y-gallinaza",
    title: "Compostaje y gallinaza",
    summary:
      "Estima la gallinaza diaria por grupo, registra ventas y ajustes reales, y sigue cada pila de compostaje con mezclas, volteos, temperatura y cosecha.",
    queResuelve:
      "La producción de gallinaza estima cuánto genera cada grupo de animales por día con los factores por ave vigentes, contrasta la estimación mensual con los ajustes medidos y acumula las ventas por fecha, cantidad, precio por kilo, presentación y comprador. El compostaje registra cada pila de mortalidad y estiércol —mezclas, volteos, temperatura, humedad y cosecha— y cuenta las alertas térmicas de las pilas.",
    captura: {
      src: "/images/guia/compostaje-y-gallinaza.webp",
      alt: "Estimación de producción de gallinaza en BioCorral con tarjetas de kilos por día, stock disponible e ingresos de los últimos 30 días, y tabla de factores por grupo de animales con aves, factor kg/ave/día y aporte diario",
      dims: { width: 1200, height: 750 },
    },
    flujo: [
      {
        paso: "Define los factores",
        detalle:
          "Los factores por grupo —pollito, juvenil, pre-postura, postura, gallos y lotes de engorde— se mantienen en Catálogos y alimentan la estimación diaria de kilos.",
      },
      {
        paso: "Registra lo medido",
        detalle:
          "Cada venta de gallinaza entra con fecha, cantidad, precio por kilo, presentación y comprador, y los ajustes de inventario reflejan las mediciones reales.",
      },
      {
        paso: "Lleva las pilas",
        detalle:
          "Abre una pila de compostaje con su mezcla y registra volteos, temperatura y humedad hasta la cosecha del compost, con sus alertas térmicas.",
      },
    ],
    guiaSlug: "compostaje",
    queNoHace: [
      "No pesa la gallinaza por ti: la cifra diaria es una estimación a partir de los factores por ave, y los días sin registro no se reconstruyen; usa los ajustes para reflejar mediciones reales.",
      "No sustituye el análisis de compost ni la normativa sanitaria: el registro de pilas apoya el manejo, pero el criterio técnico de AGROSAVIA y del ICA es de quien opera la granja.",
    ],
  },
  {
    slug: "offline-y-qr",
    title: "Offline y QR",
    summary:
      "Trabaja sin señal y registra con QR: escanea un galpón, un lote o un equipo, captura facturas y etiquetas, y sube los partes cuando vuelve la conexión.",
    queResuelve:
      "El escáner de granja abre la ficha exacta de un lugar, lote, equipo o animal desde su placa QR —o por búsqueda de su código— para registrar acciones al instante. Los partes tomados sin conexión quedan firmados localmente y se suben apenas detecta señal, y el escáner OCR digitaliza facturas, etiquetas ICA con días de retiro, pagos y comprobantes para abrir el módulo correspondiente.",
    captura: {
      src: "/images/guia/offline-y-qr.webp",
      alt: "Escáner QR de granja en BioCorral con botón de abrir cámara, búsqueda de lugar, lote, equipo o animal, y escáner OCR de facturas, etiquetas ICA y comprobantes con captura por foto o subida de imagen o PDF",
      dims: { width: 1200, height: 750 },
    },
    flujo: [
      {
        paso: "Escanea o busca",
        detalle:
          "Apunta a la placa QR de la puerta del galpón, del lote o del equipo —o escribe su código— y la ficha se abre sin recorrer listas largas.",
      },
      {
        paso: "Registra sin señal",
        detalle:
          "En campo sin conexión sigues registrando: cada parte queda firmado localmente en el teléfono y sale a la nube apenas detecta señal.",
      },
      {
        paso: "Digitaliza el soporte",
        detalle:
          "Con el escáner OCR toma la foto de la factura, de la etiqueta ICA o del comprobante —o sube la imagen o el PDF— y el soporte queda adjunto al módulo que corresponde.",
      },
    ],
    guiaSlug: "modo-offline-voz",
    queNoHace: [
      "No funciona sin electricidad ni cubre una operación completa sin cierre diario: el modo sin conexión está pensado para la captura en campo durante la jornada.",
      "No reemplaza el documento original: el escáner OCR digitaliza lo que fotografías para abrir el módulo correspondiente, pero el soporte oficial sigue siendo la factura o la etiqueta física.",
    ],
  },
  {
    slug: "usuarios-y-permisos",
    title: "Usuarios y permisos por rol",
    summary:
      "Crea una cuenta por persona, asígnale uno de los siete roles y consulta la matriz que define qué puede registrar, consultar o cerrar.",
    queResuelve:
      "La pantalla de usuarios asigna accesos por función: cada cuenta recibe uno de los siete roles —Operario de Granja, Veterinario / Zootecnista, Comercial / Ventas, Finanzas / Nómina, Gerente, Directivo o Propietario— y la matriz de permisos muestra, acción por acción, quién puede registrar producción, aplicar tratamientos, vender, registrar pagos, exportar datos o cerrar la jornada. El encabezado indica la granja activa y el cupo de cuentas usado frente al que permite el plan.",
    captura: {
      src: "/images/guia/usuarios-y-permisos.webp",
      alt:
        "Matriz de permisos por rol en BioCorral: acciones de campo y oficina en las filas y los roles Operario de Granja, Veterinario / Zootecnista, Comercial / Ventas y Finanzas / Nómina en las columnas, marcadas con Sí o con un guion",
      dims: { width: 1200, height: 750 },
    },
    flujo: [
      {
        paso: "Crea la cuenta",
        detalle:
          "Registra el nombre, el usuario y una contraseña propia de la persona, sin compartir tu clave ni que todo el equipo entre con el mismo acceso.",
      },
      {
        paso: "Asigna el rol",
        detalle:
          "Escoge el rol según el trabajo real —campo, veterinaria, ventas, finanzas, gerencia, consulta o propiedad— y con eso quedan habilitadas sus acciones.",
      },
      {
        paso: "Verifica la matriz",
        detalle:
          "Abre la matriz de permisos por rol y revisa fila por fila quién puede hacer qué antes de repartir el trabajo, incluidas las diferencias entre ventas y finanzas.",
      },
    ],
    guiaSlug: "usuarios-y-roles",
    queNoHace: [
      "No administra varias granjas desde una cuenta ni un padrón de beneficiarios: esa capacidad todavía no está disponible en la app.",
      "No decide qué módulos aparecen en el menú: eso se configura en Escala y Módulos; el rol define qué puede hacer cada persona dentro de lo activo.",
    ],
  },
  {
    slug: "exportaciones-y-conectores",
    title: "Exportaciones y conectores ERP",
    summary:
      "Descarga la operación en CSV o Excel, respalda la granja en JSON y conecta tu ERP o dashboard con tokens de solo lectura.",
    queResuelve:
      "La exportación entrega la operación en el formato que uses: cada dataset sale en CSV o en Excel —resumen diario de operación, huevos, gallinas, lotes, pesajes, gallinaza, sacrificio, sanidad, mortalidad, alimento, ventas, finanzas, cierres, activos y sensores— o se descarga de una vez el libro XLSX con las dieciocho hojas analíticas. Junto a eso, el respaldo en JSON cubre todas las tablas de la granja y los tokens de solo lectura permiten que un ERP o un dashboard consulte los datos sin compartir tu contraseña.",
    captura: {
      src: "/images/guia/exportaciones-y-conectores.webp",
      alt:
        "Pestaña de exportación de BioCorral con los datasets agrupados por categoría —Operación diaria, 2 archivos, y Producción, 6 archivos—; las tarjetas de Resumen diario de operación, Cierres diarios, Producción de huevos y Gallinas muestran su granularidad y sus botones de CSV y Excel",
      dims: { width: 1200, height: 750 },
    },
    flujo: [
      {
        paso: "Delimita el período",
        detalle:
          "Elige el rango de fechas o usa los atajos de últimos 30 días, últimos 90 días, este mes o este año, con una ventana máxima de 731 días por descarga.",
      },
      {
        paso: "Descarga en tu formato",
        detalle:
          "Cada dataset tiene su botón de CSV y de Excel con la granularidad y las columnas a la vista; el libro XLSX reúne las dieciocho hojas analíticas en un solo archivo.",
      },
      {
        paso: "Conecta el sistema externo",
        detalle:
          "Genera un token de solo lectura con los alcances que necesites para SIIGO, Alegra, Odoo, Zoho o una API JSON propia, y prueba cada endpoint desde la misma pantalla.",
      },
    ],
    guiaSlug: "integraciones-erp-agentes",
    queNoHace: [
      "No reemplaza el respaldo íntegro de datos: el token sirve para alimentar Power BI, Looker Studio o tu propio tablero, no para restaurar la granja.",
      "No escribe en tu contabilidad: los conectores son de solo lectura, así que la sincronización hacia el ERP la ejecutan tu software o tu integrador.",
    ],
  },
  {
    slug: "escuela-biocorral",
    title: "Prácticas de campo en microlecciones",
    summary:
      "Catorce prácticas de granja en microlecciones cortas: qué observar, cómo hacerlo, un ejemplo en campo y una tarea para probar.",
    queResuelve:
      "La Escuela agrupa catorce prácticas en cinco etapas —del punto de partida a la evaluación— y cubren el trabajo real del galpón: diagnóstico, registro sin señal, instalaciones, alimentación y bodega, sanidad y bioseguridad, producción y trazabilidad, reproducción, autoconsumo, costos y comercialización. Cada microlección abre con una pregunta de campo, explica cómo hacerlo en lenguaje sencillo, trae un ejemplo por especie y etapa, una lista de verificación y una tarea para probar en la granja, con un botón que lleva al módulo donde se registra.",
    captura: {
      src: "/images/guia/escuela-biocorral.webp",
      alt:
        "Pantalla Escuela BioCorral con el catálogo de prácticas agrupado por etapa: bajo el encabezado Punto de partida aparecen las tarjetas ilustradas de Diagnóstico y plan de mejora y de Registro, identidad y trabajo sin señal, cada una con su botón Abrir práctica",
      dims: { width: 1200, height: 750 },
    },
    flujo: [
      {
        paso: "Elige la práctica",
        detalle:
          "Las tarjetas se agrupan por etapa de la ruta y cada una dice qué dificultad de la granja atiende, sin imponer el mismo curso a todas las unidades.",
      },
      {
        paso: "Abre la microlección",
        detalle:
          "Adentro está la pregunta de campo, para qué sirve, cómo hacerlo, el ejemplo en una especie y etapa concretas, la lista de verificación y los minutos que toma.",
      },
      {
        paso: "Pruébala en el módulo",
        detalle:
          "El botón de práctica abre el módulo donde se registra el cambio, y el material de consulta enlaza la guía de uso, la ficha QR de la estación y la lección ampliada en Formación.",
      },
    ],
    guiaSlug: "primeros-pasos",
    queNoHace: [
      "No entrega certificados ni avales oficiales: es material de práctica interna del equipo, no un diploma ni un registro ante autoridad.",
      "No sustituye la visita técnica ni la prescripción veterinaria: orienta qué observar y qué registrar, pero el diagnóstico y el tratamiento los define un profesional.",
    ],
  },
];

export function getModulePage(slug: string): ModulePage | undefined {
  return MODULE_PAGES.find((m) => m.slug === slug);
}
