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
  | "comercializadoPct"
  | "gramosCompradosPorAveDia"
  | "precioKgConcentrado"
  | "gramosPropiosPorAveDia"
  | "precioKgPropio"
  | "insumos"
  | "empaqueHuevoUnidad"
  | "empaqueCarneUnidad"
  | "manoObra"
  | "galpon"
  | "ruta"
  | "depreciacion"
  | "avesCarne"
  | "pesoCanalAve"
  | "precioCubeta"
  | "precioKgCanal"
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
    detail: "De aquí salen los huevos del período, las unidades que salen a la venta y los aves-día del reparto.",
  },
  alimento: {
    title: "Lo que comieron",
    detail: "Balanceado comprado y alimento de la granja, cada kilo con su precio. Comen todas las aves del galpón.",
  },
  gastoAves: {
    title: "Gastos que cambian con las aves",
    detail: "Salieron por estas aves en estos días. El empaque se cobra por unidad vendida y no se reparte: cada línea carga el suyo.",
  },
  gastoPeriodo: {
    title: "Gastos generales del período",
    detail: "Los paga el galpón, no un huevo: se reparten entre las dos líneas con los aves-día.",
  },
  ventas: {
    title: "Lo que sale de la granja",
    detail: "Huevos y carne se cobran en unidades distintas: cada precio va con su medida.",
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
    help: "De cada cien aves, cuántas pusieron un huevo al día. Si recoges 170 entre 200, escribe 85. El conteo es lo que salió del nido.",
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
    key: "comercializadoPct",
    group: "plantel",
    label: "Porcentaje comercializado",
    help: "De lo producido, lo que de verdad sale del portón: el huevo que se queda en la casa, el regalado y las pérdidas no traen dinero pero costaron. Déjalo vacío y la cuenta asume que vendiste todo.",
    suffix: "%",
    kind: "qty",
  },
  {
    key: "gramosCompradosPorAveDia",
    group: "alimento",
    label: "Concentrado comprado por ave y día",
    help: "Lo que baja del costal cada 24 horas por ave, contadas también las que salieron para carne. Una ponedora en producción ronda los 90 gramos de balanceado.",
    suffix: "g",
    kind: "qty",
  },
  {
    key: "precioKgConcentrado",
    group: "alimento",
    label: "Precio del kilo comprado",
    help: "Divide lo que pagaste por el costal entre los kilos que trae: así el consumo queda en kilo real y no por saco completo. El bulto de 40 kg es la presentación más común.",
    suffix: "$/kg",
    kind: "cop",
  },
  {
    key: "gramosPropiosPorAveDia",
    group: "alimento",
    label: "Alimento de la granja por ave y día",
    help: "Maíz, grano partido, cosecha del predio o sobradera de la casa que también baja al comedero. Pésalo aparte: vale aunque no haya factura.",
    suffix: "g",
    kind: "qty",
  },
  {
    key: "precioKgPropio",
    group: "alimento",
    label: "Costo del kilo propio",
    help: "Tasa lo cosechado en el predio a lo que cuesta comprarlo, o a lo invertido en semilla, abono y cosecha. Dejarlo en cero es el hueco más grande de la cuenta.",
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
    key: "empaqueHuevoUnidad",
    group: "gastoAves",
    label: "Empaque por cubeta",
    help: "Huevera, cartón y bolsa que protegen los treinta antes de salir del portón. Se multiplica por las cubetas que vendes.",
    suffix: "$/cubeta",
    kind: "cop",
  },
  {
    key: "empaqueCarneUnidad",
    group: "gastoAves",
    label: "Empaque por kilo de canal",
    help: "Bolsa, amarre, hielo y etiqueta que acompañan cada kilo beneficiado. Se multiplica por los kilos que despachas.",
    suffix: "$/kg",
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

/** El único componente cuyo nombre cambia de línea: en carne el gasto directo es la bolsa, no la huevera. */
export const MEAT_BREAKDOWN_LABELS: Record<PoolComponentKey, string> = {
  ...BREAKDOWN_LABELS,
  directExpenses: "Empaque de la carne",
};

/** Una sola regla para nombrar el gasto directo: si cada consumidor eligiera su tabla, la lista cruda volvería a decir "empaque del huevo" en la carne. */
export const breakdownLabelsFor = (line: LineKey): Record<PoolComponentKey, string> =>
  line === "huevos" ? BREAKDOWN_LABELS : MEAT_BREAKDOWN_LABELS;

export const BLANK_VALUES: RawValues = {
  avesPonedoras: "",
  posturaPct: "",
  dias: "",
  comercializadoPct: "",
  gramosCompradosPorAveDia: "",
  precioKgConcentrado: "",
  gramosPropiosPorAveDia: "",
  precioKgPropio: "",
  insumos: "",
  empaqueHuevoUnidad: "",
  empaqueCarneUnidad: "",
  manoObra: "",
  galpon: "",
  ruta: "",
  depreciacion: "",
  avesCarne: "",
  pesoCanalAve: "",
  precioCubeta: "",
  precioKgCanal: "",
  repartoCarnePct: "",
};

export const EXAMPLE_VALUES: RawValues = {
  avesPonedoras: "200",
  posturaPct: "85",
  dias: "30",
  comercializadoPct: "90",
  gramosCompradosPorAveDia: "90",
  precioKgConcentrado: "2800",
  gramosPropiosPorAveDia: "22",
  precioKgPropio: "450",
  insumos: "80000",
  empaqueHuevoUnidad: "900",
  empaqueCarneUnidad: "400",
  manoObra: "400000",
  galpon: "300000",
  ruta: "120000",
  depreciacion: "60000",
  avesCarne: "10",
  pesoCanalAve: "1.8",
  precioCubeta: "16000",
  precioKgCanal: "10500",
  repartoCarnePct: "",
};

/** Redondeo centavo: toda cifra que se muestra o se suma por separado pasa por aquí. */
export const round2 = (n: number) => Number(n.toFixed(2));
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

/** Un margen se lee con signo: sin él, "-4,94" parece un faltante de conteo y no una pérdida. */
export const formatSignedPct = (value: number | null): string =>
  value === null || !Number.isFinite(value) ? "—" : `${value > 0 ? "+" : ""}${quantity.format(value)}%`;

/** El signo de un monto va antes de la moneda: "$ -136.050" se lee como un dato roto, no como pérdida. */
export const formatSignedCop = (value: number | null): string =>
  value === null || !Number.isFinite(value)
    ? "—"
    : `${value < 0 ? "-" : ""}$ ${money.format(Math.abs(value))}`;

export interface FlockModel {
  avesPonedoras: number;
  posturaPct: number;
  dias: number;
  huevosDia: number;
  huevos: number;
  cubetas: number;
  comercializadoPct: number;
  huevosComerciales: number;
  cubetasComerciales: number;
  avesCarne: number;
  pesoCanalAve: number;
  kgCanal: number;
  kgCanalComercial: number;
  avesComiendo: number;
  gramosCompradosPorAveDia: number;
  gramosPropiosPorAveDia: number;
  kgComprado: number;
  kgPropio: number;
  kgAlimento: number;
  precioKgConcentrado: number;
  precioKgPropio: number;
  avesDiaHuevos: number;
  avesDiaCarne: number;
  repartoAutoPct: number;
  repartoPct: number;
  repartoEscrito: boolean;
}

export interface ExpenseAmounts {
  alimento: number;
  /** Las dos fuentes del comedero se tasan por separado: el balanceado factura y lo propio no. */
  alimentoComprado: number;
  alimentoPropio: number;
  insumos: number;
  empaqueHuevo: number;
  empaqueCarne: number;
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
  marginPct: number | null;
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
  const avesCarne = toNumber(raw.avesCarne);
  const pesoCanalAve = toNumber(raw.pesoCanalAve);

  // Vacío significa "todo lo que produje lo vendí", no "no vendí nada": es el supuesto neutro.
  const comercializadoPct =
    raw.comercializadoPct === "" ? 100 : Math.min(toNumber(raw.comercializadoPct), 100);

  const huevosDia = round2((aves * postura) / 100);
  const huevos = round2(huevosDia * dias);
  const cubetas = huevos > 0 ? round2(huevos / EGGS_PER_CUBETA) : 0;
  const huevosComerciales = round2((huevos * comercializadoPct) / 100);
  const cubetasComerciales = huevosComerciales > 0 ? round2(huevosComerciales / EGGS_PER_CUBETA) : 0;

  const avesComiendo = aves + avesCarne;
  const gramosCompradosPorAveDia = toNumber(raw.gramosCompradosPorAveDia);
  const gramosPropiosPorAveDia = toNumber(raw.gramosPropiosPorAveDia);
  const kgComprado = round2(((avesComiendo * gramosCompradosPorAveDia) / 1000) * dias);
  const kgPropio = round2(((avesComiendo * gramosPropiosPorAveDia) / 1000) * dias);
  const kgAlimento = round2(kgComprado + kgPropio);
  const precioKgConcentrado = toNumber(raw.precioKgConcentrado);
  const precioKgPropio = toNumber(raw.precioKgPropio);
  const alimentoComprado = round2(kgComprado * precioKgConcentrado);
  const alimentoPropio = round2(kgPropio * precioKgPropio);
  const costoAlimento = round2(alimentoComprado + alimentoPropio);

  const kgCanal = round2(avesCarne * pesoCanalAve);
  const kgCanalComercial = round2((kgCanal * comercializadoPct) / 100);

  const avesDiaHuevos = round2(aves * dias);
  const avesDiaCarne = round2(avesCarne * dias);
  const avesDiaTotales = avesDiaHuevos + avesDiaCarne;
  const repartoAutoPct = avesDiaTotales > 0 ? round2((avesDiaCarne / avesDiaTotales) * 100) : 0;
  const repartoEscrito = raw.repartoCarnePct !== "";
  const repartoPct = repartoEscrito ? Math.min(toNumber(raw.repartoCarnePct), 100) : repartoAutoPct;

  // Una línea que no produjo no puede cargar gasto: si no, ese pedazo de costo desaparece del período.
  const repartoEfectivo = huevos <= 0 ? 100 : kgCanal <= 0 ? 0 : repartoPct;

  const insumos = toNumber(raw.insumos);
  const manoObra = toNumber(raw.manoObra);
  const galpon = toNumber(raw.galpon);
  const ruta = toNumber(raw.ruta);
  const depreciacion = toNumber(raw.depreciacion);

  const alimento = splitCop(costoAlimento, repartoEfectivo);
  const suministros = splitCop(insumos, repartoEfectivo);
  const trabajo = splitCop(manoObra, repartoEfectivo);
  const generales = splitCop(galpon + ruta, repartoEfectivo);
  const desgaste = splitCop(depreciacion, repartoEfectivo);

  // El empaque no se reparte: se compra por unidad que realmente sale, y esa unidad ya sabe a qué línea va.
  const empaqueHuevo = round2(toNumber(raw.empaqueHuevoUnidad) * cubetasComerciales);
  const empaqueCarne = round2(toNumber(raw.empaqueCarneUnidad) * kgCanalComercial);

  const sharedBase = round2(costoAlimento + insumos + manoObra + galpon + ruta + depreciacion);
  const totalExpenses = round2(sharedBase + empaqueHuevo + empaqueCarne);

  const precioCubeta = toNumber(raw.precioCubeta);
  const precioKgCanal = toNumber(raw.precioKgCanal);

  // El denominador son las unidades comercializadas: el huevo que se queda en la casa no tiene
  // a quién venderse, así que su parte del gasto la carga lo que sí sale del portón.
  const eggEngine = computeUnitBreakEven({
    directExpenses: empaqueHuevo,
    accruedFeedCost: alimento.egg,
    accruedSupplyCost: suministros.egg,
    proratedSharedCost: generales.egg,
    imputedOwnerLabor: trabajo.egg,
    depreciationCost: desgaste.egg,
    usefulUnits: huevosComerciales,
  });
  const meatEngine = computeUnitBreakEven({
    directExpenses: empaqueCarne,
    accruedFeedCost: alimento.meat,
    accruedSupplyCost: suministros.meat,
    proratedSharedCost: generales.meat,
    imputedOwnerLabor: trabajo.meat,
    depreciationCost: desgaste.meat,
    usefulUnits: kgCanalComercial,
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
    units: huevosComerciales,
    tradeUnits: cubetasComerciales,
    poolCost: eggEngine.poolCost,
    breakdown: eggEngine.poolBreakdown,
    costPerUnit: eggEngine.costPerUnit,
    costPerTrade: eggEngine.costPerTray30,
    pricePerTrade: precioCubeta,
    hasPrice: precioCubeta > 0,
    marginPerTrade: eggMargin,
    belowBreakEven: eggMargin !== null && eggMargin < 0,
    revenue: precioCubeta > 0 ? round2(cubetasComerciales * precioCubeta) : 0,
  };
  const meat: LineResult = {
    ...baseLine("carne"),
    active: kgCanal > 0,
    units: kgCanalComercial,
    tradeUnits: kgCanalComercial,
    poolCost: meatEngine.poolCost,
    breakdown: meatEngine.poolBreakdown,
    costPerUnit: meatEngine.costPerUnit,
    costPerTrade: meatEngine.costPerUnit,
    pricePerTrade: precioKgCanal,
    hasPrice: precioKgCanal > 0,
    marginPerTrade: meatMargin,
    belowBreakEven: meatMargin !== null && meatMargin < 0,
    revenue: precioKgCanal > 0 ? round2(kgCanalComercial * precioKgCanal) : 0,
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
      comercializadoPct,
      huevosComerciales,
      cubetasComerciales,
      avesCarne,
      pesoCanalAve,
      kgCanal,
      kgCanalComercial,
      avesComiendo,
      gramosCompradosPorAveDia,
      gramosPropiosPorAveDia,
      kgComprado,
      kgPropio,
      kgAlimento,
      precioKgConcentrado,
      precioKgPropio,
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
      alimentoComprado,
      alimentoPropio,
      insumos,
      empaqueHuevo,
      empaqueCarne,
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
    marginPct:
      totalRevenue === null || totalExpenses <= 0
        ? null
        : round2(((totalRevenue - totalExpenses) / totalExpenses) * 100),
    linesWithoutPrice: [egg, meat].filter((line) => line.active && !line.hasPrice).map((line) => line.key),
    hasAnything: totalExpenses > 0 || huevos > 0 || kgCanal > 0,
  };
}
