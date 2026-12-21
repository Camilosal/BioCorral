import {
  computeUnitBreakEven,
  type PoolBreakdownEntry,
  type PoolComponentKey,
} from "@/lib/analytics/unit-break-even";

export type Kind = "cop" | "qty";
export type LineKey = "huevos" | "carne";

/** Definición FIN-05: la cubeta comercializa 30 huevos. Es convención de comercio, no un rendimiento estimado. */
export const EGGS_PER_CUBETA = 30;

export type FieldKey =
  | "avesPonedoras"
  | "posturaPct"
  | "dias"
  | "gramosPorAveDia"
  | "precioKgAlimento"
  | "precioCubeta"
  | "avesCarne"
  | "pesoCanalAve"
  | "precioKgCanal"
  | "insumos"
  | "empaque"
  | "manoObra"
  | "galpon"
  | "ruta"
  | "depreciacion"
  | "repartoCarnePct";

export type RawValues = Record<FieldKey, string>;

export type FieldGroup = "plantel" | "alimento" | "ventas" | "gastoAves" | "gastoPeriodo" | "reparto";

export interface FieldDef {
  key: FieldKey;
  group: FieldGroup;
  label: string;
  help: string;
  suffix: string;
  kind: Kind;
}

export const GROUP_TITLES: Record<FieldGroup, { title: string; detail: string }> = {
  plantel: {
    title: "El plantel y el período",
    detail: "De aquí salen los huevos del período y los aves-día con los que se reparten los gastos.",
  },
  alimento: {
    title: "Lo que comieron",
    detail: "El alimento se calcula con las aves que estuvieron en el galpón, incluidas las que salieron para carne.",
  },
  ventas: {
    title: "Lo que sale de la granja",
    detail: "Huevos y carne se cobran en unidades distintas: cada precio va con su medida.",
  },
  gastoAves: {
    title: "Gastos que cambian con las aves",
    detail: "Salieron por estas aves en estos días. El empaque es el único que no se reparte: lo carga solo el huevo.",
  },
  gastoPeriodo: {
    title: "Gastos generales del período",
    detail: "Los paga el galpón, no un huevo: se reparten entre las dos líneas con los aves-día.",
  },
  reparto: {
    title: "Reparto entre huevos y carne",
    detail: "Aves-día: las aves de cada línea multiplicadas por los días del período.",
  },
};

export const FIELDS: FieldDef[] = [
  {
    key: "avesPonedoras",
    group: "plantel",
    label: "Aves en postura",
    help: "Las que están dando huevo en estos días, sin pollitas de reemplazo ni gallos. Es la base de la producción y de los aves-día.",
    suffix: "aves",
    kind: "qty",
  },
  {
    key: "posturaPct",
    group: "plantel",
    label: "Postura promedio",
    help: "De cada cien aves, cuántas pusieron un huevo al día. Si recoges 170 entre 200, escribe 85. Ya deben salir rotos y descartes.",
    suffix: "%",
    kind: "qty",
  },
  {
    key: "dias",
    group: "plantel",
    label: "Días del período",
    help: "Los días que abarca la cuenta. Un mes cerrado suele ser 30; usa menos si revisas una quincena o un corte incompleto.",
    suffix: "días",
    kind: "qty",
  },
  {
    key: "gramosPorAveDia",
    group: "alimento",
    label: "Alimento por ave y día",
    help: "Lo que baja del comedero por cada ave en 24 horas. Una ponedora en producción ronda los 110 gramos; anota lo que pesaste.",
    suffix: "g",
    kind: "qty",
  },
  {
    key: "precioKgAlimento",
    group: "alimento",
    label: "Precio del kilo de alimento",
    help: "Toma el bulto de 40 kg y divide lo pagado entre sus kilos: el consumo se mide así, no por saco completo.",
    suffix: "$/kg",
    kind: "cop",
  },
  {
    key: "avesCarne",
    group: "ventas",
    label: "Aves que salieron para carne",
    help: "Descarte de postura o excedente que salió del galpón con destino al comprador de animales en pie. Cero si no despachaste ninguna.",
    suffix: "aves",
    kind: "qty",
  },
  {
    key: "pesoCanalAve",
    group: "ventas",
    label: "Peso en canal por ave",
    help: "Cuántos kilos quedan del animal limpio, sin plumas ni vísceras. Por esa medida se cobra, no por lo que pesaba en pie.",
    suffix: "kg/ave",
    kind: "qty",
  },
  {
    key: "precioCubeta",
    group: "ventas",
    label: "Precio de la cubeta",
    help: "Lo que te pagan por la fila llena de 30. La calculadora lo parte entre 30 para compararlo con el costo por huevo y te muestra el paso.",
    suffix: "$",
    kind: "cop",
  },
  {
    key: "precioKgCanal",
    group: "ventas",
    label: "Precio del kilo en canal",
    help: "Lo que pagaron por cada unidad ya beneficiada. Si te compraron en pie, ajusta el peso: el rendimiento del beneficio no se estima aquí.",
    suffix: "$/kg",
    kind: "cop",
  },
  {
    key: "insumos",
    group: "gastoAves",
    label: "Insumos y sanitarios",
    help: "Vitaminas, desinfectantes, cama, gas y todo lo que salió de bodega para estas aves en estos días. En pesos.",
    suffix: "$",
    kind: "cop",
  },
  {
    key: "empaque",
    group: "gastoAves",
    label: "Hueveras y empaque",
    help: "Cartones, canastillas y bolsas que protegieron lo recolectado. Es el único gasto que no se reparte: lo carga solo el huevo.",
    suffix: "$",
    kind: "cop",
  },
  {
    key: "manoObra",
    group: "gastoPeriodo",
    label: "Mano de obra y trabajo de la casa",
    help: "Salarios, jornal del ayudante y las horas de la familia tasadas a lo que costaría pagarlas. Aunque no salga plata, es costo.",
    suffix: "$",
    kind: "cop",
  },
  {
    key: "galpon",
    group: "gastoPeriodo",
    label: "Galpón, tierra y servicios",
    help: "Arriendo o predial del lote, agua, luz y mantenimiento del lugar donde viven las aves. Ningún huevo los produce solo.",
    suffix: "$",
    kind: "cop",
  },
  {
    key: "ruta",
    group: "gastoPeriodo",
    label: "Transporte, ventas y otros",
    help: "Gasolina de la ruta, canastos, peajes, comisiones y cualquier gasto de estos días que no tenga casilla propia.",
    suffix: "$",
    kind: "cop",
  },
  {
    key: "depreciacion",
    group: "gastoPeriodo",
    label: "Desgaste de galpón y equipos",
    help: "La fracción de jaulas, comederos, bebederos y herramientas consumida en estos días: el valor del bien entre su vida útil.",
    suffix: "$",
    kind: "cop",
  },
  {
    key: "repartoCarnePct",
    group: "reparto",
    label: "Parte que se le imputa a la carne",
    help: "Déjalo vacío y sale de los aves-día. Escríbelo solo si sabes que el grupo destinado al corte comió más o menos que esa proporción.",
    suffix: "%",
    kind: "qty",
  },
];

export const BREAKDOWN_LABELS: Record<PoolComponentKey, string> = {
  directExpenses: "Empaque del huevo",
  accruedFeedCost: "Alimento consumido",
  accruedSupplyCost: "Insumos consumidos",
  proratedSharedCost: "Generales del período",
  imputedOwnerLabor: "Trabajo de la casa",
  depreciationCost: "Desgaste de equipos",
};

export const BLANK_VALUES: RawValues = {
  avesPonedoras: "",
  posturaPct: "",
  dias: "",
  gramosPorAveDia: "",
  precioKgAlimento: "",
  precioCubeta: "",
  avesCarne: "",
  pesoCanalAve: "",
  precioKgCanal: "",
  insumos: "",
  empaque: "",
  manoObra: "",
  galpon: "",
  ruta: "",
  depreciacion: "",
  repartoCarnePct: "",
};

export const EXAMPLE_VALUES: RawValues = {
  avesPonedoras: "200",
  posturaPct: "85",
  dias: "30",
  gramosPorAveDia: "112",
  precioKgAlimento: "1850",
  precioCubeta: "13500",
  avesCarne: "10",
  pesoCanalAve: "1.8",
  precioKgCanal: "7500",
  insumos: "80000",
  empaque: "90000",
  manoObra: "400000",
  galpon: "300000",
  ruta: "120000",
  depreciacion: "60000",
  repartoCarnePct: "",
};

const round2 = (n: number) => Number(n.toFixed(2));
const positive = (n: number) => (Number.isFinite(n) && n > 0 ? n : 0);

export const toNumber = (canonical: string): number => positive(Number(canonical));

/** Acepta lo que la persona escribe ("1.200,5" o "1200.5") y devuelve la forma canónica ("1200.5"). */
export function toCanonical(display: string, kind: Kind): string {
  const cleaned = display.trim().replace(/\s|%/g, "");
  if (!cleaned) return "";
  if (kind === "cop") {
    const digits = cleaned.replace(/\D/g, "");
    return digits === "" ? "" : String(Number(digits));
  }
  // El propio campo muestra 1.250 para mil doscientas cincuenta aves, así que ese punto tiene
  // que leerse como separador de miles: si no, borrar o reescribir un número de cuatro cifras
  // lo convierte en un decimal absurdo. La coma sigue siendo la marca decimal colombiana.
  if (/^\d{1,3}(?:\.\d{3})+$/.test(cleaned)) return String(Number(cleaned.replace(/\./g, "")));
  const decimalComma = cleaned.lastIndexOf(",");
  const decimalDot = cleaned.lastIndexOf(".");
  const mark = Math.max(decimalComma, decimalDot);
  if (mark === -1) {
    const digits = cleaned.replace(/[^\d]/g, "");
    return digits === "" ? "" : String(Number(digits));
  }
  const grouping = cleaned.slice(0, mark).replace(/[^\d]/g, "");
  const fraction = cleaned.slice(mark + 1).replace(/[^\d]/g, "");
  const head = grouping === "" ? "0" : String(Number(grouping));
  return fraction === "" ? head : `${head}.${fraction.slice(0, 2)}`;
}

export function formatNumber(canonical: string, kind: Kind): string {
  if (canonical === "") return "";
  const value = Number(canonical);
  if (!Number.isFinite(value)) return "";
  return new Intl.NumberFormat("es-CO", {
    minimumFractionDigits: 0,
    maximumFractionDigits: kind === "cop" ? 0 : 2,
    useGrouping: true,
  }).format(value);
}

export const digitsBeforeCaret = (text: string, caret: number): number =>
  text.slice(0, caret).replace(/\D/g, "").length;

/**
 * Al borrar, los puntos que siguen en el campo los puso la máscara, así que son miles: sin esto,
 * quitar la última cifra de 1.250 dejaría «1.25» y el campo leería un ave y cuarto.
 */
export function collapseDeletion(shown: string, next: string, caret: number): string {
  const deleted = shown[caret];
  const isSingleDeletion =
    deleted !== undefined &&
    /\d/.test(deleted) &&
    next.length === shown.length - 1 &&
    next === shown.slice(0, caret) + shown.slice(caret + 1);
  return isSingleDeletion ? next.replace(/\./g, "") : next;
}

export function caretForDigits(text: string, digits: number): number {
  if (digits <= 0) return 0;
  let seen = 0;
  for (let i = 0; i < text.length; i += 1) {
    if (/\d/.test(text[i])) {
      seen += 1;
      if (seen === digits) return i + 1;
    }
  }
  return text.length;
}

// `style: "currency"` hereda los decimales de la moneda desde los datos ICU del entorno: el
// servidor y el navegador pueden resolver cifras distintas y romper la hidratación. Los
// decimales se fijan a mano, como hace el resto del producto.
const money = new Intl.NumberFormat("es-CO", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
const quantity = new Intl.NumberFormat("es-CO", { minimumFractionDigits: 0, maximumFractionDigits: 2 });

export const formatCop = (value: number | null): string =>
  value === null || !Number.isFinite(value) ? "—" : `$ ${money.format(value)}`;

export const formatQty = (value: number | null): string =>
  value === null || !Number.isFinite(value) ? "—" : quantity.format(value);

export interface FlockModel {
  avesPonedoras: number;
  posturaPct: number;
  dias: number;
  huevosDia: number;
  huevos: number;
  cubetas: number;
  avesCarne: number;
  pesoCanalAve: number;
  kgCanal: number;
  avesComiendo: number;
  gramosPorAveDia: number;
  precioKgAlimento: number;
  kgAlimento: number;
  costoAlimento: number;
  avesDiaHuevos: number;
  avesDiaCarne: number;
  repartoAutoPct: number;
  repartoPct: number;
  repartoEscrito: boolean;
}

export interface ExpenseAmounts {
  alimento: number;
  insumos: number;
  empaque: number;
  manoObra: number;
  galpon: number;
  ruta: number;
  depreciacion: number;
  /** Lo que se reparte con los aves-día: alimento, insumos y los cuatro generales. */
  compartidos: number;
  /** Arriendo, servicios, ruta y desgaste: lo que paga el galpón entero. */
  generales: number;
}

export interface LineResult {
  key: LineKey;
  active: boolean;
  unitName: string;
  unitPlural: string;
  /** Cómo se cobra la línea: la fila de 30 o el kilo beneficiado. */
  tradeName: string;
  tradeUnits: number;
  units: number;
  poolCost: number;
  breakdown: PoolBreakdownEntry[];
  costPerUnit: number | null;
  costPerTrade: number | null;
  pricePerTrade: number;
  hasPrice: boolean;
  marginPerTrade: number | null;
  belowBreakEven: boolean;
  revenue: number;
}

export interface PeriodModel {
  flock: FlockModel;
  expenses: ExpenseAmounts;
  egg: LineResult;
  meat: LineResult;
  totalExpenses: number;
  totalRevenue: number | null;
  result: number | null;
  coveragePct: number | null;
  linesWithoutPrice: LineKey[];
  hasAnything: boolean;
}

/** La partición debe sumar exactamente el total: lo que no va a carne queda en el huevo, centavo a centavo. */
function splitCop(amount: number, meatPct: number): { egg: number; meat: number } {
  const meat = round2((amount * meatPct) / 100);
  return { egg: round2(amount - meat), meat };
}

function baseLine(key: LineKey): LineResult {
  return {
    key,
    active: false,
    unitName: key === "huevos" ? "huevo" : "kilo de canal",
    unitPlural: key === "huevos" ? "huevos" : "kilos de canal",
    tradeName: key === "huevos" ? `cubeta de ${EGGS_PER_CUBETA}` : "kilo de canal",
    tradeUnits: 0,
    units: 0,
    poolCost: 0,
    breakdown: [],
    costPerUnit: null,
    costPerTrade: null,
    pricePerTrade: 0,
    hasPrice: false,
    marginPerTrade: null,
    belowBreakEven: false,
    revenue: 0,
  };
}

export function buildPeriodModel(raw: RawValues): PeriodModel {
  const aves = toNumber(raw.avesPonedoras);
  const postura = toNumber(raw.posturaPct);
  const dias = toNumber(raw.dias);
  const gramos = toNumber(raw.gramosPorAveDia);
  const precioKgAlimento = toNumber(raw.precioKgAlimento);
  const avesCarne = toNumber(raw.avesCarne);
  const pesoCanalAve = toNumber(raw.pesoCanalAve);

  const huevosDia = round2((aves * postura) / 100);
  const huevos = round2(huevosDia * dias);
  const cubetas = huevos > 0 ? round2(huevos / EGGS_PER_CUBETA) : 0;
  const avesComiendo = aves + avesCarne;
  const kgAlimento = round2(((avesComiendo * gramos) / 1000) * dias);
  const costoAlimento = round2(kgAlimento * precioKgAlimento);
  const kgCanal = round2(avesCarne * pesoCanalAve);

  const avesDiaHuevos = round2(aves * dias);
  const avesDiaCarne = round2(avesCarne * dias);
  const avesDiaTotales = avesDiaHuevos + avesDiaCarne;
  const repartoAutoPct = avesDiaTotales > 0 ? round2((avesDiaCarne / avesDiaTotales) * 100) : 0;
  const repartoEscrito = raw.repartoCarnePct !== "";
  const repartoPct = repartoEscrito ? Math.min(toNumber(raw.repartoCarnePct), 100) : repartoAutoPct;

  // Una línea que no produjo no puede cargar gasto: si no, ese pedazo de costo desaparece del período.
  const repartoEfectivo = huevos <= 0 ? 100 : kgCanal <= 0 ? 0 : repartoPct;

  const insumos = toNumber(raw.insumos);
  const empaque = toNumber(raw.empaque);
  const manoObra = toNumber(raw.manoObra);
  const galpon = toNumber(raw.galpon);
  const ruta = toNumber(raw.ruta);
  const depreciacion = toNumber(raw.depreciacion);

  const alimento = splitCop(costoAlimento, repartoEfectivo);
  const suministros = splitCop(insumos, repartoEfectivo);
  const trabajo = splitCop(manoObra, repartoEfectivo);
  const generales = splitCop(galpon + ruta, repartoEfectivo);
  const desgaste = splitCop(depreciacion, repartoEfectivo);

  const sharedBase = round2(costoAlimento + insumos + manoObra + galpon + ruta + depreciacion);
  const totalExpenses = round2(sharedBase + empaque);

  const precioCubeta = toNumber(raw.precioCubeta);
  const precioKgCanal = toNumber(raw.precioKgCanal);

  const eggEngine = computeUnitBreakEven({
    directExpenses: empaque,
    accruedFeedCost: alimento.egg,
    accruedSupplyCost: suministros.egg,
    proratedSharedCost: generales.egg,
    imputedOwnerLabor: trabajo.egg,
    depreciationCost: desgaste.egg,
    usefulUnits: huevos,
  });
  const meatEngine = computeUnitBreakEven({
    directExpenses: 0,
    accruedFeedCost: alimento.meat,
    accruedSupplyCost: suministros.meat,
    proratedSharedCost: generales.meat,
    imputedOwnerLabor: trabajo.meat,
    depreciationCost: desgaste.meat,
    usefulUnits: kgCanal,
  });

  const eggMargin =
    precioCubeta <= 0 || eggEngine.costPerTray30 === null
      ? null
      : round2(precioCubeta - eggEngine.costPerTray30);
  const meatMargin =
    precioKgCanal <= 0 || meatEngine.costPerUnit === null
      ? null
      : round2(precioKgCanal - meatEngine.costPerUnit);

  const egg: LineResult = {
    ...baseLine("huevos"),
    active: huevos > 0,
    units: huevos,
    tradeUnits: cubetas,
    poolCost: eggEngine.poolCost,
    breakdown: eggEngine.poolBreakdown,
    costPerUnit: eggEngine.costPerUnit,
    costPerTrade: eggEngine.costPerTray30,
    pricePerTrade: precioCubeta,
    hasPrice: precioCubeta > 0,
    marginPerTrade: eggMargin,
    belowBreakEven: eggMargin !== null && eggMargin < 0,
    revenue: precioCubeta > 0 ? round2(cubetas * precioCubeta) : 0,
  };
  const meat: LineResult = {
    ...baseLine("carne"),
    active: kgCanal > 0,
    units: kgCanal,
    tradeUnits: kgCanal,
    poolCost: meatEngine.poolCost,
    breakdown: meatEngine.poolBreakdown,
    costPerUnit: meatEngine.costPerUnit,
    costPerTrade: meatEngine.costPerUnit,
    pricePerTrade: precioKgCanal,
    hasPrice: precioKgCanal > 0,
    marginPerTrade: meatMargin,
    belowBreakEven: meatMargin !== null && meatMargin < 0,
    revenue: precioKgCanal > 0 ? round2(kgCanal * precioKgCanal) : 0,
  };

  const priced = [egg, meat].filter((line) => line.active && line.hasPrice);
  const totalRevenue = priced.length === 0 ? null : round2(priced.reduce((sum, line) => sum + line.revenue, 0));

  return {
    flock: {
      avesPonedoras: aves,
      posturaPct: postura,
      dias,
      huevosDia,
      huevos,
      cubetas,
      avesCarne,
      pesoCanalAve,
      kgCanal,
      avesComiendo,
      gramosPorAveDia: gramos,
      precioKgAlimento,
      kgAlimento,
      costoAlimento,
      avesDiaHuevos,
      avesDiaCarne,
      repartoAutoPct,
      repartoPct: repartoEfectivo,
      repartoEscrito,
    },
    egg,
    meat,
    expenses: {
      alimento: costoAlimento,
      insumos,
      empaque,
      manoObra,
      galpon,
      ruta,
      depreciacion,
      compartidos: sharedBase,
      generales: round2(manoObra + galpon + ruta + depreciacion),
    },
    totalExpenses,
    totalRevenue,
    result: totalRevenue === null ? null : round2(totalRevenue - totalExpenses),
    coveragePct:
      totalRevenue === null || totalExpenses <= 0 ? null : round2((totalRevenue / totalExpenses) * 100),
    linesWithoutPrice: [egg, meat].filter((line) => line.active && !line.hasPrice).map((line) => line.key),
    hasAnything: totalExpenses > 0 || huevos > 0 || kgCanal > 0,
  };
}
