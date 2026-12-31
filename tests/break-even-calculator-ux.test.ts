import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { computeUnitBreakEven, type PoolComponentKey } from "@/lib/analytics/unit-break-even";
import {
  BLANK_VALUES,
  BREAKDOWN_LABELS,
  EGGS_PER_CUBETA,
  EXAMPLE_VALUES,
  FIELDS,
  GROUP_TITLES,
  MEAT_BREAKDOWN_LABELS,
  buildPeriodModel,
  breakdownLabelsFor,
  caretForDigits,
  collapseDeletion,
  digitsBeforeCaret,
  formatCop,
  formatNumber,
  formatQty,
  formatSignedCop,
  formatSignedPct,
  toCanonical,
  type RawValues,
} from "@/app/recursos/herramientas/punto-de-equilibrio/calculator-model";

const ROUTE_DIR = "src/app/recursos/herramientas/punto-de-equilibrio";
const ROUTE_FILES = [
  `${ROUTE_DIR}/page.tsx`,
  `${ROUTE_DIR}/BreakEvenCalculator.tsx`,
  `${ROUTE_DIR}/CalculatorVisuals.tsx`,
  `${ROUTE_DIR}/NumericField.tsx`,
  `${ROUTE_DIR}/calculator-model.ts`,
];

const read = (relative: string) => fs.readFileSync(path.join(process.cwd(), relative), "utf8");
const calculatorSource = read(`${ROUTE_DIR}/BreakEvenCalculator.tsx`);
const modelSource = read(`${ROUTE_DIR}/calculator-model.ts`);
const visualsSource = read(`${ROUTE_DIR}/CalculatorVisuals.tsx`);
const pageSource = read(`${ROUTE_DIR}/page.tsx`);
const indexSource = read("src/app/recursos/herramientas/page.tsx");
const resourcesSource = read("src/app/recursos/page.tsx");
const cardSource = read("src/components/ResourceVisualCard.tsx");
const racionSource = read("src/app/recursos/herramientas/calculadora-de-raciones/RacionCalculator.tsx");
const panelSource = read("src/app/recursos/herramientas/calculadora-de-raciones/PanelResultado.tsx");
const listaSource = read("src/components/racion/ListaIngredientes.tsx");
const uiSource = read("src/components/ui.tsx");
const navSource = read("src/lib/navigation.ts");
const appCalculadoraSource = read("src/app/(app)/formulador/_components/FormuladorRacionClient.tsx");

/** Los tres textos que se leen en una tarjeta, con el contador de artículos ya resuelto. */
const cardsIn = (source: string) =>
  [
    ...source.matchAll(
      /category:\s*(?:"([^"]*)"|`([^`]*)`)[\s\S]{0,90}?title:\s*(?:"([^"]*)"|`([^`]*)`)[\s\S]{0,90}?summary:\s*(?:"([^"]*)"|`([^`]*)`)/g,
    ),
  ].map((match) => ({
    category: match[1] ?? match[2],
    title: match[3] ?? match[4],
    summary: (match[5] ?? match[6]).replace(/\$\{[^}]+\}/g, "12"),
  }));

/** A 261 px de tarjeta —la fila de cuatro a 1440 px— se midieron 24,5 caracteres por línea. */
const MAX_CATEGORY_CHARS = 26;
const MAX_SUMMARY_CHARS = 100;
const imagesIn = (source: string) => [...source.matchAll(/image: "(\/media\/[^"]+)"/g)].map((m) => m[1]);

const example = (changes: Partial<RawValues> = {}) => buildPeriodModel({ ...EXAMPLE_VALUES, ...changes });

/** Compara equilibrios sin aceptar un nulo silencioso: si falta el cálculo, la prueba explota antes. */
const costo = (value: number | null): number => {
  expect(value, "el equilibrio debería estar calculado").not.toBeNull();
  return value as number;
};

const STOP = new Set([
  "antes",
  "cada",
  "contra",
  "despues",
  "esta",
  "este",
  "estos",
  "estas",
  "igual",
  "otras",
  "otros",
  "solamente",
  "solo",
  "tambien",
  "todas",
  "todos",
  "unicamente",
  "unico",
  "unica",
]);

/** Palabras que cargan información: 5+ letras, sin lo que va entre paréntesis, sin acentos. */
const contentWords = (text: string): string[] =>
  text
    .replace(/\([^)]*\)/g, " ")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .split(/[^a-z]+/)
    .filter((word) => word.length >= 5 && !STOP.has(word));

describe("el formulario arranca del plantel y clasifica el gasto", () => {
  it("los veinte campos tienen ayuda larga que no repite su etiqueta", () => {
    expect(FIELDS.map((field) => field.key).sort()).toEqual(Object.keys(BLANK_VALUES).sort());
    expect(Object.keys(BLANK_VALUES).sort()).toEqual(Object.keys(EXAMPLE_VALUES).sort());
    for (const field of FIELDS) {
      const overlap = contentWords(field.label).filter((word) => contentWords(field.help).includes(word));
      expect(overlap, `La ayuda de «${field.key}» repite ${overlap.join(", ")}`).toEqual([]);
      expect(field.help.length, `La ayuda de «${field.key}» quedó muy corta`).toBeGreaterThanOrEqual(60);
    }
  });

  it("el plantel pregunta qué parte sale realmente a la venta", () => {
    const campo = FIELDS.find((f) => f.key === "comercializadoPct");
    expect(campo?.group).toBe("plantel");
    expect(campo?.suffix).toBe("%");
    expect(campo?.help).toMatch(/casa/);
    expect(campo?.help).toMatch(/vacío/);
  });

  it("el alimento se escribe en dos fuentes, cada una con su precio", () => {
    const keys = FIELDS.filter((f) => f.group === "alimento").map((f) => f.key);
    expect(keys).toEqual([
      "gramosCompradosPorAveDia",
      "precioKgConcentrado",
      "gramosPropiosPorAveDia",
      "precioKgPropio",
    ]);
  });

  it("cada grupo tiene un título corto y una explicación que aporta algo", () => {
    const groups = new Set(FIELDS.map((field) => field.group));
    expect([...groups].sort()).toEqual(Object.keys(GROUP_TITLES).sort());
    const titles = [...groups].map((group) => GROUP_TITLES[group].title);
    expect(new Set(titles).size).toBe(groups.size);
    for (const group of groups) {
      const { title, detail } = GROUP_TITLES[group];
      expect(title.split(/\s+/).length, group).toBeLessThanOrEqual(6);
      expect(detail.length, group).toBeGreaterThanOrEqual(40);
      expect(detail, group).not.toBe(title);
    }
  });

  it("distingue lo que cambia con las aves de lo que paga el galpón entero", () => {
    const porAves = FIELDS.filter((f) => f.group === "gastoAves").map((f) => f.key);
    const delPeriodo = FIELDS.filter((f) => f.group === "gastoPeriodo").map((f) => f.key);
    expect(porAves).toEqual(["insumos", "empaqueHuevoUnidad", "empaqueCarneUnidad"]);
    expect(delPeriodo).toEqual(["manoObra", "galpon", "ruta", "depreciacion"]);
    expect(GROUP_TITLES.gastoPeriodo.title).toMatch(/período/i);
    expect(GROUP_TITLES.gastoAves.detail).toMatch(/no se reparte/i);
  });

  it("el dinero lleva la moneda en el sufijo, nunca en la etiqueta", () => {
    for (const field of FIELDS) {
      expect(field.label, field.key).not.toMatch(/COP|pesos/i);
      if (field.kind === "cop") expect(field.suffix, field.key).toMatch(/^\$/);
      else expect(field.suffix, field.key).not.toMatch(/^\$/);
    }
    expect(FIELDS.filter((f) => f.kind === "cop").length).toBe(11);
    expect(FIELDS.filter((f) => f.kind === "qty").length).toBe(9);
  });

  it("el empaque se cobra por unidad vendida, no como un total adivinado", () => {
    const huevera = FIELDS.find((f) => f.key === "empaqueHuevoUnidad");
    const carne = FIELDS.find((f) => f.key === "empaqueCarneUnidad");
    expect(huevera?.kind).toBe("cop");
    expect(huevera?.suffix).toBe("$/cubeta");
    expect(carne?.kind).toBe("cop");
    expect(carne?.suffix).toBe("$/kg");
    expect(GROUP_TITLES.gastoAves.detail).toMatch(/por unidad/);
  });
});

describe("las cantidades salen del plantel, no de un total escrito", () => {
  const model = example();

  it("huevos del período: aves × postura × días, y solo una parte sale a la venta", () => {
    expect(model.flock.huevosDia).toBe(170);
    expect(model.flock.huevos).toBe(5100);
    expect(model.flock.cubetas).toBe(170);
    expect(model.flock.comercializadoPct).toBe(90);
    expect(model.flock.huevosComerciales).toBe(4590);
    expect(model.flock.cubetasComerciales).toBe(153);
    expect(EGGS_PER_CUBETA).toBe(30);
  });

  it("el alimento suma las dos fuentes y cada una lleva su precio", () => {
    expect(model.flock.avesComiendo).toBe(210);
    expect(model.flock.kgComprado).toBe(567);
    expect(model.flock.kgPropio).toBe(138.6);
    expect(model.flock.kgAlimento).toBe(705.6);
    expect(model.expenses.alimentoComprado).toBe(1_587_600);
    expect(model.expenses.alimentoPropio).toBe(62_370);
    expect(model.expenses.alimento).toBe(1_649_970);
  });

  it("la carne es aves × peso en canal, y esa multiplicación se muestra", () => {
    expect(model.flock.kgCanal).toBe(18);
    expect(model.flock.kgCanalComercial).toBe(16.2);
    expect(calculatorSource).toMatch(/avesCarne[\s\S]{0,260}pesoCanalAve/);
  });

  it("los aves-día de cada línea son la base del reparto automático", () => {
    expect(model.flock.avesDiaHuevos).toBe(6000);
    expect(model.flock.avesDiaCarne).toBe(300);
    expect(model.flock.repartoAutoPct).toBe(4.76);
    expect(model.flock.repartoEscrito).toBe(false);
    expect(model.flock.repartoPct).toBe(4.76);
  });
});

describe("el gasto se reparte centavo a centavo y nunca se pierde", () => {
  it("el ejemplo reparte 4,76% a la carne y el resto al huevo", () => {
    const model = example();
    expect(model.meat.poolCost).toBe(130_714.57);
    expect(model.egg.poolCost).toBe(2_623_435.43);
    expect(model.totalExpenses).toBe(2_754_150);
    expect(model.egg.costPerUnit).toBe(571.55);
    expect(model.egg.costPerTrade).toBe(17_146.5);
    expect(model.meat.costPerUnit).toBe(8_068.8);
  });

  it("las dos cubetas suman exactamente el total del período", () => {
    for (const changes of [
      {},
      { repartoCarnePct: "20" },
      { comercializadoPct: "0" },
      { comercializadoPct: "100" },
      { avesCarne: "0" },
      { avesPonedoras: "0" },
    ]) {
      const model = example(changes);
      expect(
        model.egg.poolCost + model.meat.poolCost,
        `se pierde gasto con ${JSON.stringify(changes)}`,
      ).toBeCloseTo(model.totalExpenses, 2);
    }
  });

  it("cada empaque carga solo su línea: la huevera al huevo, la bolsa a la carne", () => {
    expect(example().egg.breakdown.find((e) => e.key === "directExpenses")?.amount).toBe(137_700);
    expect(example().meat.breakdown.find((e) => e.key === "directExpenses")?.amount).toBe(6_480);
    expect(example({ repartoCarnePct: "100" }).egg.poolCost).toBe(137_700);
    expect(BREAKDOWN_LABELS.directExpenses).toMatch(/huevo/i);
    expect(MEAT_BREAKDOWN_LABELS.directExpenses).toMatch(/carne/i);
    expect(BREAKDOWN_LABELS.proratedSharedCost).toMatch(/Generales del período/i);
  });

  it("la lista cruda nombra el empaque de cada línea en vez de heredar el del huevo", () => {
    expect(breakdownLabelsFor("huevos").directExpenses).toMatch(/huevo/i);
    expect(breakdownLabelsFor("carne").directExpenses).toMatch(/carne/i);
    // Las dos superficies que muestran el desglose eligen etiquetas por línea, no por tabla fija.
    expect(calculatorSource).toContain("breakdownLabelsFor(line.key)");
    expect(calculatorSource).not.toMatch(/[^_]BREAKDOWN_LABELS\[/);
  });

  it("el empaque sigue a las unidades vendidas, no a las producidas", () => {
    expect(example().expenses.empaqueHuevo).toBe(137_700);
    expect(example({ comercializadoPct: "100" }).expenses.empaqueHuevo).toBe(153_000);
    expect(example({ comercializadoPct: "0" }).expenses.empaqueHuevo).toBe(0);
    expect(example({ avesCarne: "0" }).expenses.empaqueCarne).toBe(0);
  });

  it("retener producción sube el equilibrio: lo que se queda en la casa lo paga lo que se vende", () => {
    const todo = example({ comercializadoPct: "100" });
    expect(todo.egg.units).toBe(5100);
    expect(todo.egg.costPerUnit).toBe(517.4);
    expect(todo.egg.costPerTrade).toBe(15_522);
    expect(todo.meat.costPerUnit).toBe(7_301.92);
    expect(costo(todo.egg.costPerTrade)).toBeLessThan(costo(example().egg.costPerTrade));
  });

  it("dejar el porcentaje vacío significa vender todo, no no vender nada", () => {
    expect(example({ comercializadoPct: "" })).toEqual(example({ comercializadoPct: "100" }));
  });

  it("sin unidades comercializadas no se inventa un equilibrio", () => {
    const nada = example({ comercializadoPct: "0" });
    expect(nada.flock.cubetasComerciales).toBe(0);
    expect(nada.egg.costPerUnit).toBeNull();
    expect(nada.egg.revenue).toBe(0);
    expect(nada.egg.poolCost).toBeGreaterThan(0);
  });

  it("subir la parte de la carne abarata el huevo: el subsidio cruzado se ve", () => {
    const auto = example();
    const escrito = example({ repartoCarnePct: "20" });
    expect(escrito.meat.poolCost).toBe(528_474);
    expect(escrito.egg.poolCost).toBe(2_225_676);
    expect(escrito.meat.costPerUnit).toBe(32_621.85);
    expect(escrito.egg.costPerUnit).toBe(484.9);
    expect(costo(escrito.meat.costPerUnit)).toBeGreaterThan(costo(auto.meat.costPerUnit));
    expect(costo(escrito.egg.costPerUnit)).toBeLessThan(costo(auto.egg.costPerUnit));
    expect(escrito.flock.repartoEscrito).toBe(true);
  });

  it("una línea que no produjo no puede cargar gasto: el peso pasa a la otra", () => {
    const sinCarne = example({ avesCarne: "0", repartoCarnePct: "30" });
    expect(sinCarne.meat.active).toBe(false);
    expect(sinCarne.meat.poolCost).toBe(0);
    expect(sinCarne.egg.poolCost).toBe(2_669_100);
    expect(sinCarne.flock.repartoPct).toBe(0);

    const sinHuevos = example({ avesPonedoras: "0" });
    expect(sinHuevos.egg.active).toBe(false);
    expect(sinHuevos.egg.costPerUnit).toBeNull();
    expect(sinHuevos.meat.poolCost).toBe(1_045_050);
    expect(sinHuevos.flock.repartoPct).toBe(100);
  });

  it("un galpón solo de postura sigue dando equilibrio por huevo", () => {
    const model = example({ avesCarne: "0", pesoCanalAve: "", precioKgCanal: "" });
    expect(model.meat.active).toBe(false);
    expect(model.egg.costPerUnit).toBe(581.5);
    // Quitar la línea de carne baja el gasto total pero sube el equilibrio del huevo:
    // el alimento de esas aves se paga con huevo si no hay otra línea que lo cargue.
    expect(model.totalExpenses).toBeLessThan(example().totalExpenses);
    expect(costo(model.egg.costPerUnit)).toBeGreaterThan(costo(example().egg.costPerUnit));
    expect(model.linesWithoutPrice).toEqual([]);
    expect(model.totalRevenue).toBe(2_448_000);
  });
});

describe("el precio de venta lo escribe la persona, no se inventa", () => {
  it("abre prellenada y puede vaciarse sin perder la fórmula", () => {
    expect(FIELDS.every((f) => EXAMPLE_VALUES[f.key] !== undefined)).toBe(true);
    expect(Object.values(BLANK_VALUES).every((value) => value === "")).toBe(true);
    const vacio = buildPeriodModel(BLANK_VALUES);
    expect(vacio.hasAnything).toBe(false);
    expect(vacio.totalExpenses).toBe(0);
    expect(vacio.egg.costPerUnit).toBeNull();
    expect(calculatorSource).toContain("Vaciar campos");
    expect(calculatorSource).toContain("Ejemplo ilustrativo");
  });

  it("sin precios escritos hay costo, pero no ingreso ni resultado", () => {
    const model = example({ precioCubeta: "", precioKgCanal: "" });
    expect(model.egg.costPerUnit).toBe(571.55);
    expect(model.meat.costPerUnit).toBe(8_068.8);
    expect(model.egg.hasPrice).toBe(false);
    expect(model.egg.marginPerTrade).toBeNull();
    expect(model.meat.marginPerTrade).toBeNull();
    expect(model.totalRevenue).toBeNull();
    expect(model.result).toBeNull();
    expect(model.coveragePct).toBeNull();
    expect(model.marginPct).toBeNull();
    expect(model.linesWithoutPrice).toEqual(["huevos", "carne"]);
  });

  it("el costo no cambia por mucho precio que se escriba", () => {
    expect(example({ precioCubeta: "" }).egg.costPerUnit).toBe(example({ precioCubeta: "99000" }).egg.costPerUnit);
  });

  it("el ingreso del período suma las dos líneas en la misma vista", () => {
    const model = example();
    expect(model.egg.revenue).toBe(2_448_000);
    expect(model.meat.revenue).toBe(170_100);
    expect(model.totalRevenue).toBe(2_618_100);
    expect(model.result).toBe(-136_050);
    expect(model.coveragePct).toBe(95.06);
    expect(model.marginPct).toBe(-4.94);
    expect(calculatorSource).toMatch(/LineBlock line=\{model\.egg\}/);
    expect(calculatorSource).toMatch(/LineBlock line=\{model\.meat\}/);
  });

  it("el margen sobre el costo es la misma resta medida sobre los egresos", () => {
    for (const changes of [{}, { comercializadoPct: "100" }, { precioCubeta: "10000" }]) {
      const model = example(changes);
      expect(model.marginPct, JSON.stringify(changes)).toBeCloseTo((model.coveragePct ?? 0) - 100, 2);
    }
    const verde = example({ comercializadoPct: "100" });
    expect(verde.result).toBe(138_830);
    expect(verde.marginPct).toBe(5.01);
  });

  it("el precio de la cubeta y del kilo parten de la base del mercado", () => {
    expect(EXAMPLE_VALUES.precioCubeta).toBe("16000");
    expect(EXAMPLE_VALUES.precioKgCanal).toBe("10500");
    expect(EXAMPLE_VALUES.precioKgConcentrado).toBe("2800");
    expect(EXAMPLE_VALUES.precioKgPropio).toBe("450");
  });

  it("si falta un precio, el ingreso queda incompleto y se nombra la línea que falta", () => {
    const model = example({ precioKgCanal: "" });
    expect(model.totalRevenue).toBe(2_448_000);
    expect(model.linesWithoutPrice).toEqual(["carne"]);
    expect(visualsSource).toMatch(/incompleto/);
  });

  it("un precio por debajo del equilibrio se marca, no se esconde", () => {
    const bajo = example({ precioCubeta: "10000" });
    expect(bajo.egg.marginPerTrade).toBe(-7_146.5);
    expect(bajo.egg.belowBreakEven).toBe(true);
    expect(bajo.meat.belowBreakEven).toBe(false);
    expect(bajo.result).toBe(-1_054_050);
  });
});

describe("la calculadora pública usa la fórmula de la app", () => {
  it("importa computeUnitBreakEven en vez de reimplementar la división", () => {
    expect(modelSource).toContain('from "@/lib/analytics/unit-break-even"');
    expect((modelSource.match(/computeUnitBreakEven\(/g) ?? []).length).toBe(2);
    expect(modelSource).not.toMatch(/export function computeUnitBreakEven/);
  });

  it("llega al mismo número llamando al motor con el mismo reparto", () => {
    const model = example();
    const engine = computeUnitBreakEven({
      directExpenses: 137_700,
      accruedFeedCost: 1_571_431.43,
      accruedSupplyCost: 76_192,
      proratedSharedCost: 400_008,
      imputedOwnerLabor: 380_960,
      depreciationCost: 57_144,
      usefulUnits: model.flock.huevosComerciales,
    });
    expect(model.egg.costPerUnit).toBe(engine.costPerUnit);
    expect(model.egg.costPerTrade).toBe(engine.costPerTray30);
    expect(model.egg.poolCost).toBe(engine.poolCost);
    const keys = model.egg.breakdown.map((entry) => entry.key);
    expect(keys).toEqual((Object.keys(BREAKDOWN_LABELS) as PoolComponentKey[]).slice());
  });

  it("los componentes de la cubeta del huevo se leen en español de granja", () => {
    const labels = example().egg.breakdown.map((entry) => BREAKDOWN_LABELS[entry.key as PoolComponentKey]);
    expect(labels).toEqual([
      "Empaque del huevo",
      "Alimento consumido",
      "Insumos consumidos",
      "Generales del período",
      "Trabajo de la casa",
      "Desgaste de equipos",
    ]);
  });
});

describe("formato de números colombianos", () => {
  it("acepta lo que la persona escribe y guarda la forma canónica", () => {
    expect(toCanonical("1.200.000", "cop")).toBe("1200000");
    expect(toCanonical("$ 1.200.000", "cop")).toBe("1200000");
    expect(toCanonical("1,200.5", "qty")).toBe("1200.5");
    expect(toCanonical("1.8", "qty")).toBe("1.8");
    expect(toCanonical("85 %", "qty")).toBe("85");
    expect(toCanonical("  ", "cop")).toBe("");
    expect(toCanonical("abc", "cop")).toBe("");
    expect(toCanonical("1.234,567", "qty")).toBe("1234.56");
  });

  it("devuelve separadores de miles al mostrar", () => {
    expect(formatNumber("1305360", "cop")).toBe("1.305.360");
    expect(formatNumber("705.6", "qty")).toBe("705,6");
    expect(formatNumber("", "cop")).toBe("");
  });

  it("lee el punto de miles como miles, no como decimal", () => {
    expect(toCanonical("1.250", "qty")).toBe("1250");
    expect(toCanonical("1.200.500", "qty")).toBe("1200500");
    expect(toCanonical("2.000", "qty")).toBe("2000");
    // Con una o dos cifras después del punto sigue siendo decimal escrito a la inglesa.
    expect(toCanonical("1.8", "qty")).toBe("1.8");
    expect(toCanonical("1.75", "qty")).toBe("1.75");
  });

  it("lo que el campo muestra vuelve a entrar sin cambiar de valor", () => {
    const cases = [
      ["200", "qty"],
      ["1250", "qty"],
      ["1.8", "qty"],
      ["705.6", "qty"],
      ["1850", "cop"],
      ["1305360", "cop"],
    ] as const;
    for (const [canonical, kind] of cases) {
      const shown = formatNumber(canonical, kind);
      expect(toCanonical(shown, kind), `«${shown}» (${kind})`).toBe(canonical);
    }
  });

  it("las cifras no dependen de los datos ICU del entorno", () => {
    expect(formatCop(440.69)).toBe("$ 440,69");
    expect(formatCop(5990.62)).toBe("$ 5.990,62");
    expect(formatCop(null)).toBe("—");
    expect(formatQty(112.5)).toBe("112,5");
    expect(modelSource).not.toMatch(/currency:\s*"COP"/);
    expect(modelSource).toMatch(/minimumFractionDigits: 0/);
  });

  it("el margen se lee con signo, no como un cubrimiento", () => {
    expect(formatSignedPct(5.01)).toBe("+5,01%");
    expect(formatSignedPct(-4.94)).toBe("-4,94%");
    expect(formatSignedPct(0)).toBe("0%");
    expect(formatSignedPct(null)).toBe("—");
    expect(formatSignedCop(-136_050)).toBe("-$ 136.050");
    expect(formatSignedCop(138_830)).toBe("$ 138.830");
    expect(formatSignedCop(null)).toBe("—");
    expect(calculatorSource).toContain("formatSignedCop(model.result)");
  });

  it("borrar una cifra de los miles baja el número, no lo vuelve decimal", () => {
    expect(collapseDeletion("1.250", "1.25", 4)).toBe("125");
    expect(toCanonical(collapseDeletion("1.250", "1.25", 4), "qty")).toBe("125");
    expect(collapseDeletion("1.200.000", "1.200.00", 8)).toBe("120000");
    // Si lo borrado es un decimal escrito con coma, la coma no se toca.
    expect(collapseDeletion("1,25", "1,2", 2)).toBe("1,2");
    // Borrar el separador que puso la máscara deja el entero intacto.
    expect(toCanonical(collapseDeletion("1.250", "1250", 1), "qty")).toBe("1250");
    // Una inserción no es una supresión: se parsea lo que la persona escribió.
    expect(collapseDeletion("125", "1.25", 1)).toBe("1.25");
  });

  it("conserva la posición del cursor mientras se ponen los separadores", () => {
    expect(digitsBeforeCaret("1.200.000", 5)).toBe(4);
    expect(caretForDigits("1.200.000", 4)).toBe(5);
    expect(caretForDigits("1.200.000", 0)).toBe(0);
    expect(caretForDigits("1.200.000", 99)).toBe(9);
  });

  it("el campo enmascarado existe y se usa en los seis grupos", () => {
    expect(calculatorSource).toContain("<NumericField");
    expect(calculatorSource).toContain("kind={field.kind}");
    expect(read(`${ROUTE_DIR}/NumericField.tsx`)).toContain("setSelectionRange");
    expect(read(`${ROUTE_DIR}/NumericField.tsx`)).toContain("collapseDeletion(");
  });
});

describe("la vista de resultados", () => {
  it("presenta egresos, ingresos, la resta y el margen sobre el costo", () => {
    const uiSource = `${calculatorSource}\n${visualsSource}`;
    for (const label of [
      "Egresos del período",
      "Ingresos del período",
      "Ingresos menos egresos",
      "Margen sobre el costo",
      "Punto de equilibrio por huevo",
      "Equilibrio por kilo de canal",
    ]) {
      expect(uiSource, label).toContain(label);
    }
    expect(uiSource).toMatch(/no es la utilidad del negocio/);
    expect(calculatorSource).not.toContain("Gastos cubiertos");
  });

  it("cada resultado trae su propia explicación en un tooltip", () => {
    const tiles = calculatorSource.match(/<ResultTile\b/g) ?? [];
    expect(tiles.length).toBe(4);
    // Se acepta literal o expresión: lo que se garantiza es que ningún tile quede sin frase explicativa.
    const conAyuda = calculatorSource.match(/<ResultTile\b[\s\S]{0,520}?tip=(?:\{|"[A-ZÁÉÍÓÚ])/g) ?? [];
    expect(conAyuda.length).toBe(tiles.length);
    // La ficha vive en el módulo visual compartido: la otra calculadora pública consume la misma.
    expect(visualsSource).toMatch(/function ResultTile[\s\S]{0,1200}<Tooltip text=\{tip\}/);
  });

  it("vaciar los campos baja la etiqueta de ejemplo, y cargarla la sube", () => {
    // Medido en la página: antes el badge quedaba diciendo "ejemplo" sobre 19 campos vacíos.
    expect(calculatorSource).toMatch(/setRaw\(\{ \.\.\.BLANK_VALUES \}\);[\s\S]{0,40}setIsExample\(false\)/);
    expect(calculatorSource).toMatch(/setRaw\(\{ \.\.\.EXAMPLE_VALUES \}\);[\s\S]{0,40}setIsExample\(true\)/);
  });

  it("la ficha de resultados queda quieta, no sigue el desplazamiento", () => {
    expect(calculatorSource).not.toMatch(/\bsticky\b/);
  });

  it("la tarjeta del reparto cierra la explicación, después de las dos líneas", () => {
    const carne = calculatorSource.indexOf("<LineBlock line={model.meat} model={model} />");
    const tabla = calculatorSource.indexOf("Ver los números sin formato");
    const reparto = calculatorSource.indexOf("<SharedCostSplit model={model} />");
    const llamado = calculatorSource.indexOf('href="/planes"');
    expect([carne, tabla, reparto, llamado]).toEqual(
      [carne, tabla, reparto, llamado].slice().sort((a, b) => a - b),
    );
    expect(reparto).toBeGreaterThan(-1);
    expect(llamado).toBeGreaterThan(reparto);
  });

  it("el reparto explica el porcentaje comercializado que usó", () => {
    expect(visualsSource).toMatch(/comercializad/);
  });

  it("la hoja de la calculadora no habla en códigos internos", () => {
    expect(pageSource).not.toMatch(/FIN-\d/);
    expect(pageSource).toContain("Cómo se calcula cada línea");
    expect(pageSource).toMatch(/comercializad/);
  });

  it("la marca está en el título de la pestaña, no en el encabezado", () => {
    // Medido en la página: el <h1> y el name del JSON-LD repetían "· BioCorral" que el <title> ya aporta.
    expect(pageSource).toMatch(/title=\{heading\}/);
    const heading = pageSource.match(/const heading = "([^"]*)";/);
    expect(heading, "el encabezado sale de una sola cadena").not.toBeNull();
    expect(heading![1]).not.toMatch(/BioCorral/);
    expect(pageSource).toMatch(/heading\} · \$\{SITE_NAME\}/);
  });

  it("las cifras del resultado no se recortan con truncate", () => {
    expect(calculatorSource).not.toMatch(/<StatCard/);
    expect(calculatorSource).not.toMatch(/\btruncate\b/);
    expect(calculatorSource).toMatch(/tabular-nums/);
  });

  it("deja ver el aves-día con el que se repartió", () => {
    expect(calculatorSource).toMatch(/aves-día/);
    expect(visualsSource).toMatch(/aves-día/);
    expect(calculatorSource).toContain("Volver al porcentaje de aves-día");
  });

  it("el resumen del cálculo muestra las dos fuentes de alimento y el paso comercializado", () => {
    expect(calculatorSource).toMatch(/kg de concentrado[\s\S]{0,160}kg de la granja/);
    expect(calculatorSource).toMatch(/sale a la venta/);
  });

  it("los gráficos llevan los números fuera del color y su resumen accesible", () => {
    expect(visualsSource).toContain('role="group"');
    expect(visualsSource).toContain("aria-label=");
    expect(visualsSource).toContain("÷");
    expect(calculatorSource).toContain('role="status"');
  });

  it("no introduce colores locales ni terminología ajena al producto", () => {
    for (const file of ROUTE_FILES) {
      const source = read(file);
      expect(source, `paleta de Tailwind en ${file}`).not.toMatch(
        /\b(?:slate|gray|zinc|neutral|stone|red|orange|amber|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d/,
      );
      expect(source, `color hexadecimal en ${file}`).not.toMatch(/#[0-9a-fA-F]{6}\b/);
      expect(source, `«bandeja» no es la palabra del producto en ${file}`).not.toMatch(/bandeja/i);
    }
  });
});

describe("las tres zonas de la calculadora", () => {
  const ZONAS = ["Tus datos", "Resultados", "Cómo se calculó"] as const;

  const claseDe = (titulo: string): string => {
    const m = calculatorSource.match(
      new RegExp(`<Zone\\b[\\s\\S]{0,200}?title="${titulo}"[\\s\\S]{0,220}?className="([^"]*)"`),
    );
    expect(m, `la zona «${titulo}» no declara su lugar en la grilla`).not.toBeNull();
    return m![1];
  };

  it("cada zona tiene encabezado visible y no solo una etiqueta invisible", () => {
    for (const titulo of ZONAS) {
      expect(calculatorSource, `falta la zona «${titulo}»`).toContain(`title="${titulo}"`);
    }
    // aria-labelledby a un h2 real: el aria-label suelto no se ve en pantalla.
    expect(visualsSource).toMatch(/<section aria-labelledby=\{id\}/);
    expect(visualsSource).toMatch(/<h2 id=\{id\}/);
    expect(calculatorSource).not.toMatch(/function Zone/);
  });

  it("los pasos de cálculo van plegados por defecto y marcados como cálculo", () => {
    expect(visualsSource).toMatch(/<details[\s\S]{0,600}<summary/);
    expect(visualsSource).toMatch(/Cálculo · \{label\}/);
    expect(visualsSource, "plegado por defecto: la pantalla del galpón no se llena de fórmulas").not.toMatch(
      /<details[^>]*\sopen\b/,
    );
    expect(calculatorSource.match(/<GroupCalculation\b/g) ?? []).toHaveLength(5);
    expect(calculatorSource).not.toMatch(/<Derivation\b/);
  });

  it("la zona de datos no mezcla cifras derivadas", () => {
    const datos = calculatorSource.indexOf('title="Tus datos"');
    const resultados = calculatorSource.indexOf('title="Resultados"');
    expect(datos).toBeGreaterThan(-1);
    expect(resultados).toBeGreaterThan(datos);
    const zona = calculatorSource.slice(datos, resultados);
    expect(zona).not.toMatch(/<PoolComposition|<PriceVsBreakEven|<SharedCostSplit/);
  });

  it("en móvil manda el resultado y en escritorio cada zona ocupa su columna", () => {
    expect(claseDe("Resultados")).toMatch(/order-1/);
    expect(claseDe("Tus datos")).toMatch(/order-2/);
    expect(claseDe("Cómo se calculó")).toMatch(/order-3/);
    expect(claseDe("Tus datos")).toMatch(/lg:col-start-1/);
    expect(claseDe("Resultados")).toMatch(/lg:col-start-2/);
    expect(claseDe("Cómo se calculó")).toMatch(/lg:col-start-2/);
  });

  it("el llamado a registrar los datos cierra la página, después del desglose", () => {
    const reparto = calculatorSource.indexOf("<SharedCostSplit model={model} />");
    const llamado = calculatorSource.indexOf('href="/planes"');
    expect(reparto).toBeGreaterThan(-1);
    expect(llamado).toBeGreaterThan(reparto);
  });
});

describe("descubribilidad desde el índice de herramientas", () => {
  it("está listada en /recursos/herramientas", () => {
    expect(indexSource).toContain('href: "/recursos/herramientas/punto-de-equilibrio"');
    expect(indexSource).toContain('title: "Punto de equilibrio por unidad"');
  });

  it("la calculadora de raciones abierta también está listada", () => {
    expect(indexSource).toContain('href: "/recursos/herramientas/calculadora-de-raciones"');
    expect(indexSource).toContain('title: "Calculadora de raciones"');
  });

  it("el índice muestra cinco herramientas abiertas y un solo puntero al manual", () => {
    expect(indexSource, "las guías ya viven en /guia").not.toMatch(/href: "\/guia\//);
    expect(indexSource.match(/href="\/guia"/g) ?? []).toHaveLength(1);
    // Cinco tarjetas no caben limpias en cuatro columnas: a tres columnas la categoría y el resumen siguen en su línea.
    expect(indexSource).toMatch(/xl:grid-cols-3/);
    expect(cardsIn(indexSource)).toHaveLength(5);
  });

  it("el acceso abierto se dice una vez en la fila, no repetido en cada tarjeta", () => {
    expect(indexSource).not.toMatch(/badge/);
    expect(resourcesSource).not.toMatch(/badge/);
    expect(cardSource, "sin consumidor, el badge deja de ser parte del componente").not.toMatch(/badge/);
  });

  it("la categoría cabe en una línea y la descripción en cuatro", () => {
    for (const [file, source, tarjetas] of [
      ["/recursos/herramientas", indexSource, 5],
      ["/recursos", resourcesSource, 4],
    ] as const) {
      const cards = cardsIn(source);
      expect(cards, file).toHaveLength(tarjetas);
      for (const card of cards) {
        expect(card.category.length, `«${card.category}» en ${file}`).toBeLessThanOrEqual(MAX_CATEGORY_CHARS);
        expect(card.category, `«${card.category}» en ${file}`).not.toMatch(/·/);
        expect(card.summary.length, `«${card.title}» en ${file}`).toBeLessThanOrEqual(MAX_SUMMARY_CHARS);
      }
    }
  });

  it("el formulador no anuncia modelos P1–P7 en la categoría de la fila", () => {
    const formulador = cardsIn(indexSource).find((card) => card.title.startsWith("Diseño de Proyectos"));
    expect(formulador?.category).toBe("Diseño de proyectos");
  });

  it("cada tarjeta de la fila lleva una ilustración distinta", () => {
    for (const [file, source, tarjetas] of [
      ["/recursos/herramientas", indexSource, 5],
      ["/recursos", resourcesSource, 4],
    ] as const) {
      const images = imagesIn(source);
      expect(images, file).toHaveLength(tarjetas);
      expect(new Set(images).size, `ilustraciones repetidas en ${file}: ${images.join(", ")}`).toBe(tarjetas);
    }
  });

  it("el índice de recursos abre calculadoras y formulador por separado", () => {
    expect(resourcesSource).toContain('title: "Calculadoras abiertas"');
    expect(resourcesSource).toContain('title: "Formulador de proyectos rurales"');
    expect(resourcesSource).not.toMatch(/P1–P7/);
    expect(resourcesSource).toMatch(/xl:grid-cols-4/);
  });
});

describe("la calculadora se llama igual dentro y fuera de la cuenta", () => {
  it("la pantalla autenticada toma el nombre de la herramienta abierta", () => {
    // La página pública promete «la calculadora de la app, junto con los precios reales de tu inventario»; con la
    // etiqueta del menú en «Formulador de raciones», quien se registraba llegaba a una pantalla renombrada.
    expect(navSource).toContain('{ href: "/formulador", label: "Calculadora de raciones"');
    expect(appCalculadoraSource).toContain('title="Calculadora de raciones"');
    expect(appCalculadoraSource).not.toContain("Formulador de raciones");
  });

  it("quien escriba la palabra vieja en el buscador sigue llegando a la pantalla", () => {
    expect(navSource).toMatch(/"\/formulador": \["formulador", "calculadora"/);
  });
});

describe("la tabla de la mezcla cabe en un teléfono", () => {
  it("muestra los gramos sin desplazamiento horizontal a 320 px", () => {
    // Medido en el navegador: con "g por animal/día" y px-4 la tabla pedía 338 px dentro de 252 px de tarjeta,
    // así que la columna que se pesa en el galpón quedaba fuera de la pantalla sin señal de existir.
    // La tabla de cuatro columnas ya no existe: es una tarjeta por alimento, y lo que impide el desborde es que
    // el nombre se parta en cualquier carácter (`anywhere`, no `break-words`, que ignora palabras sin guiones)
    // mientras la columna del peso se niega a aplastarse (`shrink-0`).
    expect(racionSource + panelSource + listaSource).not.toContain("overflow-x-auto");
    expect(listaSource).toContain("[overflow-wrap:anywhere]");
    // La columna del peso negó la contracción con un ancho fijo encima (`w-[4.5rem]`), así que la clase se busca
    // suelta: exigir la cadena completa del `className` ataba la prueba a un detalle de tipografía.
    expect(listaSource).toContain("shrink-0 text-right");
  });

  it("el encabezado denso es opcional y no mueve las otras tablas", () => {
    expect(uiSource).toContain("densa = false");
    expect(uiSource).toContain('densa ? "px-2 sm:px-4" : "px-4"');
  });
});

describe("las ilustraciones de la fila", () => {
  it("usan arte que existe en public/", () => {
    const assets = [...imagesIn(indexSource), ...imagesIn(resourcesSource)];
    expect(assets.length).toBeGreaterThanOrEqual(6);
    for (const asset of assets) {
      expect(fs.existsSync(path.join(process.cwd(), "public", asset.slice(1))), asset).toBe(true);
    }
  });

  it("el punto de equilibrio se anuncia con la balanza, no con huevos de codorniz", () => {
    const equilibrio = indexSource.slice(
      indexSource.indexOf('href: "/recursos/herramientas/punto-de-equilibrio"'),
      indexSource.indexOf('href: "/recursos/herramientas/p1"'),
    );
    expect(equilibrio).toContain('image: "/media/acciones/aprender.webp"');
    expect(equilibrio).not.toContain("/media/bitacora/huevos.webp");
  });
});

describe("refuerzo visual: iconos de zona, estado con glifo y pasos de campo", () => {
  const rutaIlustracion = "public/images/herramientas/punto-de-equilibrio.svg";

  it("Zone recibe el componente de trazo y lo pinta como adorno", () => {
    // AppIcon resuelve por string y cae en Package: un nombre propio pintaría una caja.
    expect(visualsSource).toMatch(/icon\?: LucideIcon/);
    expect(visualsSource).toMatch(/aria-hidden="true"/);
  });

  it("las tres zonas llevan su icono desde la calculadora", () => {
    expect(calculatorSource).toMatch(/import \{[^}]*PenLine[^}]*\} from "lucide-react"/);
    expect(calculatorSource.match(/icon=\{[A-Z]\w*\}/g) ?? []).toHaveLength(3);
    for (const nombre of ["PenLine", "Calculator", "Sigma"]) {
      expect(calculatorSource, `falta el icono de zona ${nombre}`).toContain(nombre);
    }
  });

  it("ResultTile solo emite un juicio gráfico cuando le pasaron tono", () => {
    // Sin default: una ficha que no compara no puede fingir «falta el dato».
    expect(visualsSource).not.toMatch(/tone\s*=\s*"neutral"/);
    for (const glifo of ["TrendingUp", "TrendingDown", "Minus"]) {
      expect(visualsSource, `el estado ${glifo} no tiene glifo`).toContain(glifo);
    }
  });

  it("los pasos siguen siendo lista ordenada y ganan numeral editorial", () => {
    expect(pageSource).toMatch(/<ol\b[\s\S]{0,600}<li\b/);
    expect(pageSource).not.toMatch(/list-decimal/);
    expect(pageSource).toMatch(/font-display[^"]*text-(2xl|3xl)/);
    expect((pageSource.match(/^\s{4}name: "/gm) ?? []).length).toBe(5);
  });

  it("la cabecera ilustra con un activo propio, decorativo y sin hex en la ruta", () => {
    expect(pageSource).toMatch(/\/images\/herramientas\/punto-de-equilibrio\.svg/);
    expect(pageSource).toMatch(/alt=""/);
    const svg = read(rutaIlustracion);
    expect(svg).toMatch(/^<svg[\s\S]*role="img"/);
    expect(svg).toMatch(/aria-label="[^"]+"/);
    expect(svg).toMatch(/<pattern[\s\S]*grain/i);
  });
});
