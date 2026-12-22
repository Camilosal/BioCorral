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
];

export function getModulePage(slug: string): ModulePage | undefined {
  return MODULE_PAGES.find((m) => m.slug === slug);
}
