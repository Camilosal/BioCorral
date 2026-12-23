import type { ModulePage } from "@/lib/module-pages";

/**
 * Páginas por especie (superficie A). Cada cifra citada fue leída de la pantalla
 * real de Catálogos → Producción por especie del entorno de demostración, y cada
 * comportamiento descrito existe en código (reproducción de mamíferos, días de
 * incubación por especie, curvas de peso por raza).
 */
export const SPECIES_PAGES: ModulePage[] = [
  {
    slug: "gallina-ponedora",
    title: "Gallina ponedora: postura, huevo y retiro",
    summary:
      "Postura diaria, consumo de alimento y costo real por huevo de las ponedoras, con bloqueo sanitario por tiempo de retiro.",
    queResuelve:
      "El catálogo de la granja define a la ponedora con ciclo de 80 semanas (560 días), peso de 1,80 kg, consumo de 115 g por ave y día, 0,85 huevos por ave y día, $850 por huevo y $19.571 por kilo de canal de descarte. Con esos números, la app convierte los registros diarios en cobertura de alimento, inventario de huevos y costo por unidad.",
    captura: {
      src: "/images/guia/especie-gallina-ponedora.webp",
      alt:
        "Tabla Parámetros productivos por especie de BioCorral filtrada por «gallina»: una fila de Gallina ponedora (Postura / Descarte) con $19.571 por kilo de canal, 65% de rendimiento, ciclo de 80 semanas, peso 1,80 kg, consumo 115 g, 0,85 huevos por día y $850 por huevo",
      dims: { width: 1200, height: 750 },
    },
    flujo: [
      {
        paso: "Alta del lote de aves",
        detalle:
          "Registras las ponedoras por galpón y semana de edad; el sistema arranca con el ciclo y el consumo que cargaste en Catálogos.",
      },
      {
        paso: "Captura de postura en el galpón",
        detalle:
          "Sumas los huevos del día y el alimento entregado; la captura funciona sin señal y se sincroniza al reconectar.",
      },
      {
        paso: "Decisión con números",
        detalle:
          "Comparas producción contra consumo, ves cuántos días de alimento quedan y cuánto cuesta realmente cada huevo.",
      },
    ],
    guiaSlug: "recoger-huevos",
    herramienta: {
      href: "/recursos/herramientas/costo-por-huevo",
      label: "Calcular el costo por huevo y por cubeta",
    },
    queNoHace: [
      "No ajusta la ración por sí sola: los 115 g por ave y día son un parámetro que tú editas en Catálogos.",
      "No diagnostica enfermedades ni define tratamientos; el bloqueo por retiro se aplica sobre lo que registras.",
      "No emite certificados ni documentos oficiales de venta o de trazabilidad.",
    ],
  },
  {
    slug: "pollo-de-engorde",
    title: "Pollo de engorde: ciclos, pesajes y canal",
    summary:
      "Ciclos Cobb, Ross y criollo con pesajes de control, curva de referencia por raza y costo repartido entre kilos de canal.",
    queResuelve:
      "En el catálogo, el pollo de engorde (Cobb 500 / Ross 308) cierra a las 7 semanas (49 días) con 2,50 kg y 72 % de rendimiento de canal, y el criollo a las 12 semanas (84 días) con 2,00 kg y 68 %, ambos a $12.147 por kilo de canal. BioCorral usa esos valores para comparar los pesajes reales contra la curva de la raza y para repartir el costo del lote entre los kilos producidos.",
    captura: {
      src: "/images/guia/especie-pollo-de-engorde.webp",
      alt:
        "Tabla Parámetros productivos por especie de BioCorral filtrada por «pollo»: dos filas, Pollo de engorde (Cobb 500 / Ross 308) con 7 semanas y 2,50 kg y Pollo criollo campero con 12 semanas y 2,00 kg, ambas a $12.147 por kilo de canal",
      dims: { width: 1200, height: 750 },
    },
    flujo: [
      {
        paso: "Abrir el lote con su línea",
        detalle:
          "Al registrar la parvada eliges la línea; el sistema toma el ciclo, el consumo diario y el rendimiento declarados en Catálogos.",
      },
      {
        paso: "Pesear por muestreo",
        detalle:
          "Los controles de peso se comparan con la curva de Cobb, Ross o pollo criollo cargada en Estándares de peso.",
      },
      {
        paso: "Cerrar el lote en kilos de canal",
        detalle:
          "Al faenar, el peso vivo se convierte en canal con el porcentaje del catálogo y el costo se divide entre los kilos producidos.",
      },
    ],
    guiaSlug: "control-peso",
    herramienta: {
      href: "/recursos/herramientas/punto-de-equilibrio",
      label: "Calcular el punto de equilibrio por kilo de canal",
    },
    queNoHace: [
      "No autoriza ni certifica la faena: el registro documenta lo que hiciste, no reemplaza la norma aplicable.",
      "No compra alimento ni estima la ración que falta si no registras los consumos del lote.",
      "No tiene curva de peso para líneas de pollo distintas a las cargadas en Estándares de peso.",
    ],
  },
  {
    slug: "codorniz",
    title: "Codorniz: huevo y carne en poco espacio",
    summary:
      "Doble propósito: postura diaria, 25 g de consumo por ave e incubación con un parámetro de días propio de la codorniz.",
    queResuelve:
      "La codorniz japónica de doble propósito figura en el catálogo con ciclo de 6 semanas (42 días), 0,16 kg de peso, 25 g de consumo diario, 0,90 huevos por ave y día, $167 por huevo y $18.008 por kilo de canal. Con esos números la app sigue la postura y el consumo del lote, y la incubación de codorniz usa su propio parámetro de días —separado del de gallina— para calcular la fecha esperada de nacimiento.",
    captura: {
      src: "/images/guia/especie-codorniz.webp",
      alt:
        "Tabla Parámetros productivos por especie de BioCorral filtrada por «codorniz»: la fila Codorniz Japónica (Doble propósito) con $18.008 por kilo de canal, 65% de rendimiento, ciclo de 6 semanas, peso 0,16 kg, consumo 25 g y 0,90 huevos por día",
      dims: { width: 1200, height: 750 },
    },
    flujo: [
      {
        paso: "Registrar las aves por grupo",
        detalle:
          "Das de alta las codornices con su edad; el consumo de 25 g por ave y el ciclo de 6 semanas (42 días) vienen del catálogo.",
      },
      {
        paso: "Sumar huevos y abrir tandas",
        detalle:
          "Cada día registras la postura y abres una tanda de incubación cuya fecha de salida se calcula con los días configurados para codorniz.",
      },
      {
        paso: "Repartir el ingreso entre huevo y carne",
        detalle:
          "El costo por huevo y el margen por kilo de canal salen de los mismos datos, así decides si el lote va a postura o a faena.",
      },
    ],
    guiaSlug: "incubacion",
    herramienta: {
      href: "/recursos/herramientas/costo-por-huevo",
      label: "Calcular el costo por huevo y por cubeta",
    },
    queNoHace: [
      "No calcula la viabilidad de eclosión si no registras los huevos puestos en la tanda ni los nacidos.",
      "No sustituye el cálculo nutricional de una fórmula de alimento para codorniz.",
      "No tiene curva de peso para razas distintas a la Codorniz Japónica cargada en el catálogo.",
    ],
  },
  {
    slug: "pato",
    title: "Pato: engorde, incubación y canal",
    summary:
      "Pekín y Muscovy con ciclos de 8 y 12 semanas, rendimiento de canal del 70 y 73 % e incubación con días propios.",
    queResuelve:
      "El catálogo carga dos líneas: el Pato Pekín cierra a las 8 semanas (56 días) con 3,00 kg y 70 % de canal, y el Muscovy o criollo a las 12 semanas (84 días) con 3,20 kg y 73 %, con consumo de 200 y 180 g por ave y día y $19.102 por kilo de canal. La incubación del pato tiene su propio parámetro de días, separado del de la gallina, para calcular la fecha de nacimiento.",
    captura: {
      src: "/images/guia/especie-pato.webp",
      alt:
        "Tabla Parámetros productivos por especie de BioCorral filtrada por «pato»: dos filas, Pato Pekín con 8 semanas y 3,00 kg y Pato Muscovy Criollo con 12 semanas y 3,20 kg, ambas a $19.102 por kilo de canal y $720 por huevo",
      dims: { width: 1200, height: 750 },
    },
    flujo: [
      {
        paso: "Abrir el lote de patos",
        detalle:
          "Registra la parvada con su línea, Pekín o Muscovy, y el sistema aplica el ciclo, el consumo y el rendimiento del catálogo.",
      },
      {
        paso: "Controlar peso y alimento",
        detalle:
          "Los pesajes se comparan con la curva de la raza y el consumo diario define cuántos días de alimento quedan cubiertos.",
      },
      {
        paso: "Incubar con la cuenta del pato",
        detalle:
          "Al abrir una tanda, la fecha de nacimiento se calcula con los días de incubación configurados para pato.",
      },
    ],
    guiaSlug: "produccion-carne",
    herramienta: {
      href: "/recursos/herramientas/punto-de-equilibrio",
      label: "Calcular el punto de equilibrio por kilo de canal",
    },
    queNoHace: [
      "No ajusta la ración: los 200 g por ave y día son un parámetro editable del catálogo.",
      "No tiene curva de peso para líneas de pato distintas a Pekín y Muscovy.",
      "No corrige la incubadora: calcula fechas, no controla temperatura ni humedad.",
    ],
  },
  {
    slug: "conejo",
    title: "Conejo: reproducción, destete y engorde",
    summary:
      "Engorde de 11 semanas con 2,40 kg y 55 % de canal, y control del ciclo de la madre desde el empadre hasta el destete.",
    queResuelve:
      "El catálogo registra el conejo de engorde (Nueva Zelanda / California) con ciclo de 11 semanas (77 días), peso de 2,40 kg, consumo de 130 g por día, 55 % de rendimiento de canal y $25.959 por kilo de canal. Sobre esos números, la app lleva el ciclo reproductivo de las hembras —gestación de 31 días con palpación al día 14, caja nido al día 26 y destete al día 32— y el engorde de las camadas.",
    captura: {
      src: "/images/guia/especie-conejo.webp",
      alt:
        "Tabla Parámetros productivos por especie de BioCorral filtrada por «conejo»: la fila Conejo de engorde (Nueva Zelanda / California) con $25.959 por kilo de canal, 55% de rendimiento, ciclo de 11 semanas, peso 2,40 kg y consumo 130 g",
      dims: { width: 1200, height: 750 },
    },
    flujo: [
      {
        paso: "Cargar madres y padres",
        detalle:
          "Registra los animales reproductores con su linaje; el módulo de reproducción está habilitado para conejos y cuyes.",
      },
      {
        paso: "Seguir cada gestación",
        detalle:
          "Desde el empadre, la app agenda la palpación al día 14, la caja nido al día 26 y el destete al día 32.",
      },
      {
        paso: "Cerrar la camada en canal",
        detalle:
          "Los gazapos pasan a engorde y el costo de la madre y del alimento se reparte entre los kilos producidos.",
      },
    ],
    guiaSlug: "reproduccion-cunicola",
    herramienta: {
      href: "/recursos/herramientas/punto-de-equilibrio",
      label: "Calcular el punto de equilibrio por kilo de canal",
    },
    queNoHace: [
      "No valida parentescos si los padres de los reproductores no están cargados en su ficha.",
      "No ajusta la ración de lactancia: los 130 g por día son un parámetro del catálogo.",
      "No sustituye la revisión veterinaria en casos de mastitis, sarna o problemas digestivos.",
    ],
  },
  {
    slug: "cuy",
    title: "Cuy: pozas, gestación y engorde",
    summary:
      "Cuy mejorado y criollo con FCR cargado en el catálogo, gestación de 67 días, destete al día 18 y curva de peso por línea.",
    queResuelve:
      "El cuy es la especie con más parámetros visibles en el cuadro: el Cuy Mejorado (Perú / Andino) cierra a las 13 semanas (90 días) con 1,10 kg, 55 g de consumo, FCR 3,10 y 68 % de canal, y el Cuy Criollo a las 16 semanas (112 días) con 0,85 kg, 45 g y FCR 3,60, ambos a $35.265 por kilo de canal y con sistema de manejo registrado como pozas. Es la única especie del catálogo mostrado cuyo FCR aparece cargado.",
    captura: {
      src: "/images/guia/especie-cuy.webp",
      alt:
        "Tabla Parámetros productivos por especie de BioCorral filtrada por «cuy»: dos filas, Cuy Mejorado (Perú / Andino) con FCR 3,10 y Cuy Criollo con FCR 3,60, ambas a $35.265 por kilo de canal y estado Activo",
      dims: { width: 1200, height: 750 },
    },
    flujo: [
      {
        paso: "Abrir la poza con sus animales",
        detalle:
          "Registra reproductores y lotes de engorde; el sistema distingue cuy mejorado y criollo con sus propios parámetros.",
      },
      {
        paso: "Seguir la cría desde el empadre",
        detalle:
          "Con 67 días de gestación, la app agenda la palpación al día 18, el nidal al día 58 y el destete a los 18 días del parto.",
      },
      {
        paso: "Medir el engorde y el costo",
        detalle:
          "El ciclo de 13 o 16 semanas se compara con la curva de peso de la línea y el costo se reparte entre kilos de canal.",
      },
    ],
    guiaSlug: "reproduccion-cunicola",
    herramienta: {
      href: "/recursos/herramientas/punto-de-equilibrio",
      label: "Calcular el punto de equilibrio por kilo de canal",
    },
    queNoHace: [
      "No lleva postura ni venta de huevo: en su fila, huevos por día y precio del huevo quedan vacíos.",
      "No tiene curva de peso para líneas distintas a Cuy Mejorado y Cuy Criollo.",
      "No emite guías de movilización ni registros oficiales ante la autoridad sanitaria.",
    ],
  },
];

export function getSpeciesPage(slug: string): ModulePage | undefined {
  return SPECIES_PAGES.find((s) => s.slug === slug);
}
