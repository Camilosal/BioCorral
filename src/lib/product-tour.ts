export interface TourStep {
  slug: string;
  /** Cuándo ocurre en la primera semana: «Día 1» o «Diario». */
  momento: string;
  /** Nombre corto de la pantalla en el recorrido. */
  pantalla: string;
  /** Ruta real de la app. */
  ruta: string;
  captura: { src: string; alt: string; dims: { width: number; height: number } };
  /** Qué muestra la pantalla medida, con citas del producto en «comillas». */
  muestra: string;
  /** Qué haces ahí, según los controles reales de la pantalla. */
  acciones: string[];
  guiaSlug: string;
}

/**
 * Tour del producto (primera semana) del plan de contenido, superficie A.
 * El orden replica el hilo «Arranque, rutina diaria y cierre» de
 * GUIDE_WORKFLOWS (src/lib/guide-data.ts) y cada cifra o cita salió de la
 * pantalla real renderizada (DOM y captura 1200x750), no de la memoria.
 */
export const TOUR_STEPS: TourStep[] = [
  {
    slug: "inicio",
    momento: "Día 1",
    pantalla: "Inicio y registro rápido",
    ruta: "/inicio",
    captura: {
      src: "/images/guia/tour-inicio.webp",
      alt: "Inicio de BioCorral con el resumen del día (14 animales activos, 2 huevos por día, −48 días de alimento en stock crítico), la lista Requiere atención y los accesos directos a huevos, alimentación, control de peso y reproducción",
      dims: { width: 1200, height: 750 },
    },
    muestra:
      "El Inicio abre con el encabezado de la operación —«Granja Iwagé», «Operación diaria · La Granja», «Mediano · 5/5»— y el bloque «Resumen del día»: «Animales activos 14», «Huevos por día 2» y «Días de alimento −48 d» con el aviso «Stock crítico — reponer». Debajo, «REQUIERE ATENCIÓN (3)» reúne lo urgente (alimento bajo, 1 lote listo para salida, 4 insumos con stock bajo) y «Accesos directos» lleva a Recoger huevos, Alimentación, Control de peso y Reproducción.",
    acciones: [
      "Revisa el «Resumen del día» y la lista «REQUIERE ATENCIÓN» antes de salir al galpón.",
      "Toca «Registro rápido»: el aviso «Regla de los 2 minutos» recuerda que registrar huevos y alimento al salir del galpón toma menos de 2 minutos y evita que se pierda el dato del día.",
      "Entra a «Recoger huevos», «Alimentación», «Control de peso» o «Reproducción» desde los accesos directos.",
    ],
    guiaSlug: "primeros-pasos",
  },
  {
    slug: "escala",
    momento: "Día 1",
    pantalla: "Escala y módulos",
    ruta: "/configuracion/modulos",
    captura: {
      src: "/images/guia/tour-escala.webp",
      alt: "Escala y módulos de BioCorral con los contadores de la granja (14 aves vivas, 2 especies, 9 de 9 capacidades activas), las tarjetas Pequeño Productor y Mediano Tecnificado y los propósitos del perfil Mixto",
      dims: { width: 1200, height: 750 },
    },
    muestra:
      "«Onboarding Progresivo, Escala y Módulos» adapta la app a tu operación «sobre la misma base de código, sin migraciones ni pérdida de historial». La granja de la captura muestra «14 Aves vivas activas», «2 Especies operadas», «0 Mamíferos / pie cría» y «9 / 9 Capacidades activas», con el perfil «Mixto (Hogar + Negocio)».",
    acciones: [
      "Elige escala: «Pequeño Productor (Enfoque Diario)» activa las 4 funciones esenciales —captura offline, inventario en bultos 40 kg, sanidad/retiros/compostaje y parte diario compartible (Telegram)— y «Mediano / Tecnificado (Control Total)» desbloquea los 9 módulos.",
      "Marca tus propósitos: en la captura «Alimentar a mi familia» está «Prioritario» y «Mejorar mis ingresos y costos» «Activo».",
      "Cambia de Pequeño Productor a Mediano Tecnificado en un clic sin migrar datos ni perder historial.",
    ],
    guiaSlug: "escala-y-modulos",
  },
  {
    slug: "rutina",
    momento: "Diario",
    pantalla: "Rutina del día",
    ruta: "/planeacion/calendario",
    captura: {
      src: "/images/guia/tour-rutinas.webp",
      alt: "Calendario y rutinas de BioCorral con los contadores de cumplimiento (1/4 hoy, 46% semanal, 20 incumplidos, 12 hitos próximos), las pestañas del calendario y la rutina activa del día con 3 tareas pendientes",
      dims: { width: 1200, height: 750 },
    },
    muestra:
      "«Calendario Maestro, Rutinas y Cumplimiento» unifica «todas las fechas de producción, sanidad ICA, incubación, reproducción, cosecha de lotes, compostaje y finanzas con tu rutina diaria auto-ajustable». Los contadores son «1/4 (25%) Cumplimiento Hoy», «46% Disciplina Semanal (7d)», «20 Incumplidos / Vencidos» y «12 Hitos Próximos (30–90d)», y la rutina activa avisa «Tienes 3 tarea(s) pendiente(s) hoy según tu rutina».",
    acciones: [
      "Ejecuta «Tareas de Hoy»: recolección y clasificación de huevos, ración y agua, ventas y gastos del día y ronda sanitaria; «Progreso de hoy» marca el avance.",
      "Las tareas conectadas a módulos «se marcan automáticamente al guardar el registro, o puedes confirmarlas con 1 toque».",
      "«Configurar Rutina» y «Nueva Tarea de Rutina» ajustan la rutina, y «Revisar incumplidos (20)» recupera lo vencido de días anteriores.",
    ],
    guiaSlug: "calendario-rutinas",
  },
  {
    slug: "huevos",
    momento: "Diario",
    pantalla: "Recolección de huevos",
    ruta: "/produccion/huevos",
    captura: {
      src: "/images/guia/tour-huevos.webp",
      alt: "Producción de huevos multiespecie en BioCorral con los contadores del día (84 huevos, 3 de promedio, 27 para el hogar, 55 excedentes venta, 0 rotos), la postura esperada y la gráfica de evolución hogar contra venta",
      dims: { width: 1200, height: 750 },
    },
    muestra:
      "«Producción de Huevos Multiespecie» registra la «Recolección de huevos de Gallinas, Codornices y Patos con partición para el hogar y venta». El tablero del día muestra «84 Total Huevos», «3 Promedio/día», «27 uds Para el Hogar», «55 uds Excedentes Venta» y «0 Rotos / Descarte», con «Postura esperada — gallinas en etapa productiva» en 2.6 huevos/día; la tarjeta de sustitución hogar declara «Sin precio» en vez de estimar un valor.",
    acciones: [
      "«+ Registrar Recolección» carga la postura del día y separa lo que va al hogar de lo que va a venta.",
      "Clasifica por calibre: el aviso «Valor por calibre» recuerda que «Clasificar en Jumbo, AAA, AA, A y B según NTC 1240 evita regalar gramos en cubeta genérica».",
      "Filtra por especie —«Todas las Aves (56)», «Gallinas (28)», «Codornices (28)»— y sigue la «Evolución de Postura y Distribución (Hogar vs Venta)».",
    ],
    guiaSlug: "recoger-huevos",
  },
  {
    slug: "alimentacion",
    momento: "Diario",
    pantalla: "Alimentación y cobertura",
    ruta: "/produccion/alimentacion",
    captura: {
      src: "/images/guia/tour-alimentacion.webp",
      alt: "Gestión de alimentación de BioCorral con los contadores de inventario (8 alimentos, 10 suplementarios, 16 stock bajo, 100 movimientos, 14 animales en programas) y el panel de alertas de stock bajo con mínimos y deudas de alimento",
      dims: { width: 1200, height: 750 },
    },
    muestra:
      "«Gestión de Alimentación» lleva «Alimentos, movimientos, programas por etapa y predicción de consumo»: la captura muestra «8 Alimentos de Granja», «10 Suplementarios», «16 Stock Bajo», «100 Movimientos» y «14 Animales en Programas». El panel «Alertas de Stock Bajo» marca mínimos y deudas de alimento —por ejemplo «Maíz en grano — −1.20 kg (deuda de alimento)»— en vez de dejar el faltante en silencio.",
    acciones: [
      "«Entrada» y «Salida» mueven bodega, y «Registrar ración» descuenta el consumo del día.",
      "«Inventario», «Movimientos» y «Etapas y Programas» organizan el consumo por etapa; «Predicción de Stock» anticipa la necesidad en bultos.",
      "El aviso «70 % del costo total» recuerda que «El concentrado representa cerca del 70 % del costo productivo» y que ajustar comederos reduce desperdicio.",
    ],
    guiaSlug: "alimentar-aves",
  },
  {
    slug: "cierre",
    momento: "Diario",
    pantalla: "Cierre diario auditable",
    ruta: "/operaciones/cierre",
    captura: {
      src: "/images/guia/tour-cierre.webp",
      alt: "Cierre diario de BioCorral con el panel de cierre operativo del día (huevos, bajas, ventas y sanidad en cero con la jornada abierta), las tarjetas de alertas ITH y NH3 sin lecturas y la conciliación de la jornada sin diferencias",
      dims: { width: 1200, height: 750 },
    },
    muestra:
      "«Cierre Diario Auditable y Telemetría Ambiental» cierra la jornada con «Bloqueo operativo de jornadas cerradas (reapertura restringida a Admin/Propietario) y monitoreo ITH, NH3, T°, HR% y básculas». El panel «Cierre Operativo del Día» concilia «Huevos», «Bajas», «Ventas COP» y «Sanidad» del día y muestra el estado «Jornada abierta»; la captura de ejemplo los tiene en cero porque la jornada aún no se ha cerrado y «No hay lecturas de telemetría registradas».",
    acciones: [
      "«Cerrar y Bloquear Jornada» audita el día: «Bloquea ediciones retroactivas una vez auditada la jornada».",
      "«+ Registrar Lectura Sensor» carga ITH, NH3, T°, HR% y peso de báscula; sin lecturas, los indicadores muestran «—» en vez de un número inventado.",
      "«Conciliación de la jornada» contrasta rutinas y registros del día —en la captura, «No se encontraron diferencias»— y el historial guarda cada cierre.",
    ],
    guiaSlug: "cierre-sensores",
  },
];

export const TOUR_LIMITS: string[] = [
  "El tour recorre las seis pantallas de la rutina diaria; los demás módulos —sanidad y bloqueos de retiro, inventarios y PEPS, finanzas y contabilidad analítica, incubación y reproducción, compostaje— tienen su propia página en Funcionalidades.",
  "Las cifras de cada captura son las de una granja de ejemplo el día de la captura; tu granja mostrará tus números, no estos.",
  "El tour enseña el orden de trabajo; no sustituye las guías paso a paso de cada pantalla ni reemplaza el registro diario.",
];
