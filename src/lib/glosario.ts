export interface GlosarioTerm {
  termin: string;
  alias: string;
  grupo: "Producción y postura" | "Inventario y trazabilidad" | "Finanzas de la granja";
  definicion: string;
  formula?: string;
  codigos: string[];
  archivo?: string;
  enlaces: { href: string; label: string }[];
}

/**
 * Glosario técnico de BioCorral: cada término está anclado a su ficha de
 * `docs/formulas-y-calculos.md` (por código) y, si aplica, al archivo del
 * repositorio que lo implementa. Los tests de `tests/help-center.test.ts`
 * verifican que ningún código, fórmula ni archivo citado sea inventado.
 */
export const GLOSARIO_TERMS: GlosarioTerm[] = [
  {
    termin: "FCR",
    alias: "Conversión alimenticia (ICA)",
    grupo: "Producción y postura",
    definicion:
      "Kilos de alimento que consume un animal por cada kilo de peso ganado. Es la palanca de rentabilidad del engorde: a menor conversión, menos alimento por kilo vendido. En BioCorral el valor vive en los parámetros productivos por especie (feedConversionRatio) y alimenta el índice EPEF y los costos cárnicos; si el peso vivo o la edad no están registrados, la app muestra «—» en vez de estimar.",
    codigos: ["ZOO-06"],
    archivo: "src/lib/species-params.ts",
    enlaces: [
      { href: "/funcionalidades/alimentacion-y-cobertura", label: "Módulo de alimentación y cobertura" },
      { href: "/guia/alimentar-aves", label: "Guía: alimentar aves" },
    ],
  },
  {
    termin: "HD%",
    alias: "Postura gallina-día",
    grupo: "Producción y postura",
    definicion:
      "Porcentaje de postura sobre las aves elegibles del día: mide cuánto puso hoy la parvada que realmente puede poner. Es el indicador diario de postura y se muestra junto al HAA% en el KPI de postura.",
    formula: "HD% = (huevosElegibles / (avesElegibles × días)) × 100",
    codigos: ["HUE-03", "KPI-02"],
    enlaces: [
      { href: "/guia/kpis-reportes", label: "Guía: KPIs y reportes" },
      { href: "/funcionalidades/registros-por-especie", label: "Módulo de registros por especie" },
    ],
  },
  {
    termin: "HAA%",
    alias: "Postura ave alojada",
    grupo: "Producción y postura",
    definicion:
      "Porcentaje de postura sobre la población alojada al inicio del período, no solo sobre las aves vivas de hoy. Por eso el denominador nunca baja de las aves elegibles actuales: la mortalidad no puede inflar la tasa por encima del 100 %. Es el indicador con el que se compara el desempeño del lote a lo largo del ciclo.",
    formula: "HAA% = (huevosElegibles / (poblaciónAlojada × días)) × 100",
    codigos: ["HUE-04", "KPI-03"],
    enlaces: [
      { href: "/guia/kpis-reportes", label: "Guía: KPIs y reportes" },
      { href: "/funcionalidades/registros-por-especie", label: "Módulo de registros por especie" },
    ],
  },
  {
    termin: "PEPS",
    alias: "Primero en entrar, primero en salir",
    grupo: "Inventario y trazabilidad",
    definicion:
      "Método de rotación de inventario: lo primero que entró a bodega es lo primero que se vende. En el huevo, cada venta consume los lotes de producción en orden de fecha y el saldo contable global se usa como invariante para rechazar sobreventas; solo la porción vendible entra al PEPS —autoconsumo, incubación, rotos y descartados nunca se venden—. Cada lote de producción lleva su código trazable.",
    formula: "available = max(0, saleableProduced − sold − lost)",
    codigos: ["INV-02", "HUE-08"],
    enlaces: [
      { href: "/funcionalidades/inventarios-y-peps", label: "Módulo de inventarios y PEPS" },
      { href: "/guia/inventario-huevos", label: "Guía: inventario de huevos" },
    ],
  },
  {
    termin: "NTC 1240",
    alias: "Clasificación comercial del huevo por calibre",
    grupo: "Inventario y trazabilidad",
    definicion:
      "Norma técnica colombiana que clasifica el huevo por peso en calibres comerciales. En BioCorral es la base de la clasificación del huevo, del inventario por calibre y de los márgenes por calibre; acepta los códigos oficiales y los alias heredados (extra, grande, mediano…).",
    formula: "Jumbo ≥ 78,1 g; AAA 67–77,9; AA 60–66,9; A 53–59,9; B 46–52,9; C < 46",
    codigos: ["HUE-06", "INV-01"],
    archivo: "src/lib/ntc1240.ts",
    enlaces: [
      { href: "/guia/normas-estandares", label: "Guía: normas y estándares aplicables" },
      { href: "/funcionalidades/inventarios-y-peps", label: "Módulo de inventarios y PEPS" },
    ],
  },
  {
    termin: "Gallinaza",
    alias: "Estiércol de aves y base del compostaje",
    grupo: "Inventario y trazabilidad",
    definicion:
      "El estiércol de las aves, materia prima del compostaje y línea de ingreso propia de la granja mixta. BioCorral estima su producción diaria a partir de los animales presentes, mantiene su inventario por movimientos y trae la receta de carbono del compost; el precio de respaldo del catálogo son 300 COP/kg cuando no hay precio de venta registrado.",
    formula: "3:1:1 → carbono = gallinaza / 3",
    codigos: ["GAL-01", "GAL-02", "INV-07"],
    enlaces: [
      { href: "/funcionalidades/compostaje-y-gallinaza", label: "Módulo de compostaje y gallinaza" },
      { href: "/guia/gallinaza-produccion", label: "Guía: producción de gallinaza" },
    ],
  },
  {
    termin: "Punto de equilibrio",
    alias: "Precio de venta que cubre el costo real",
    grupo: "Finanzas de la granja",
    definicion:
      "El precio unitario al que la venta cubre exactamente el costo real de producir, sin ganancia ni pérdida. El costo real por huevo suma gastos directos, alimento devengado, insumos, prorrateo de indirectos, trabajo propio y depreciación; el margen unitario contra el precio promedio de venta dispara la alerta «Venta < costo» cuando es negativo.",
    formula: "precioEquilibrio = costoReal",
    codigos: ["FIN-05", "FIN-06", "FIN-11"],
    enlaces: [
      { href: "/recursos/herramientas/punto-de-equilibrio", label: "Calculadora pública de punto de equilibrio" },
      { href: "/funcionalidades/finanzas-contabilidad-analitica", label: "Módulo de contabilidad analítica" },
    ],
  },
  {
    termin: "Subsidio cruzado",
    alias: "Cuando una línea paga los costos de otra",
    grupo: "Finanzas de la granja",
    definicion:
      "El error de costeo que ocurre cuando los gastos compartidos se cargan completos a una sola especie o producto: la línea «rentable» en realidad está siendo financiada por la otra. BioCorral lo evita prorrateando los gastos indirectos por centro de costo (especie, ubicación, lote) antes de calcular el costo real por huevo o por kilo de carne.",
    formula: "asignación = montoDelGasto × proporciónDelCentroDeCosto",
    codigos: ["FIN-02", "FIN-05"],
    enlaces: [
      { href: "/funcionalidades/finanzas-contabilidad-analitica", label: "Módulo de contabilidad analítica" },
      { href: "/guia/balance-financiero", label: "Guía: balance financiero" },
    ],
  },
];
