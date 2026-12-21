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
  buildPeriodModel,
  caretForDigits,
  collapseDeletion,
  digitsBeforeCaret,
  formatCop,
  formatNumber,
  formatQty,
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
const indexSource = read("src/app/recursos/herramientas/page.tsx");
const resourcesSource = read("src/app/recursos/page.tsx");
const cardSource = read("src/components/ResourceVisualCard.tsx");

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
  it("los dieciséis campos tienen ayuda larga que no repite su etiqueta", () => {
    expect(FIELDS.map((field) => field.key).sort()).toEqual(Object.keys(BLANK_VALUES).sort());
    expect(Object.keys(BLANK_VALUES).sort()).toEqual(Object.keys(EXAMPLE_VALUES).sort());
    for (const field of FIELDS) {
      const overlap = contentWords(field.label).filter((word) => contentWords(field.help).includes(word));
      expect(overlap, `La ayuda de «${field.key}» repite ${overlap.join(", ")}`).toEqual([]);
      expect(field.help.length, `La ayuda de «${field.key}» quedó muy corta`).toBeGreaterThanOrEqual(60);
    }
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
    expect(porAves).toEqual(["insumos", "empaque"]);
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
    expect(FIELDS.filter((f) => f.kind === "cop").length).toBe(9);
    expect(FIELDS.filter((f) => f.kind === "qty").length).toBe(7);
  });
});

describe("las cantidades salen del plantel, no de un total escrito", () => {
  const model = example();

  it("huevos del período: aves × postura × días, y su cubeta de 30", () => {
    expect(model.flock.huevosDia).toBe(170);
    expect(model.flock.huevos).toBe(5100);
    expect(model.flock.cubetas).toBe(170);
    expect(EGGS_PER_CUBETA).toBe(30);
  });

  it("el alimento come de todas las aves del galpón, incluidas las de carne", () => {
    expect(model.flock.avesComiendo).toBe(210);
    expect(model.flock.kgAlimento).toBe(705.6);
    expect(model.flock.costoAlimento).toBe(1_305_360);
    expect(model.expenses.alimento).toBe(1_305_360);
  });

  it("la carne es aves × peso en canal, y esa multiplicación se muestra", () => {
    expect(model.flock.kgCanal).toBe(18);
    expect(calculatorSource).toMatch(/avesCarne[\s\S]{0,220}pesoCanalAve/);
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
    expect(model.meat.poolCost).toBe(107_831.14);
    expect(model.egg.poolCost).toBe(2_247_528.86);
    expect(model.totalExpenses).toBe(2_355_360);
    expect(model.egg.costPerUnit).toBe(440.69);
    expect(model.egg.costPerTrade).toBe(13_220.7);
    expect(model.meat.costPerUnit).toBe(5990.62);
  });

  it("las dos cubetas suman exactamente el total del período", () => {
    for (const changes of [{}, { repartoCarnePct: "20" }, { avesCarne: "0" }, { avesPonedoras: "0" }]) {
      const model = example(changes);
      expect(
        model.egg.poolCost + model.meat.poolCost,
        `se pierde gasto con ${JSON.stringify(changes)}`,
      ).toBeCloseTo(model.totalExpenses, 2);
    }
  });

  it("el empaque es el único gasto que no se reparte: siempre queda entero en el huevo", () => {
    expect(example({ repartoCarnePct: "100" }).egg.poolCost).toBe(90_000);
    expect(example().egg.breakdown.find((e) => e.key === "directExpenses")?.amount).toBe(90_000);
    expect(example().meat.breakdown.find((e) => e.key === "directExpenses")?.amount ?? 0).toBe(0);
    expect(BREAKDOWN_LABELS.directExpenses).toMatch(/huevo/i);
    expect(BREAKDOWN_LABELS.proratedSharedCost).toMatch(/Generales del período/i);
  });

  it("subir la parte de la carne abarata el huevo: el subsidio cruzado se ve", () => {
    const auto = example();
    const escrito = example({ repartoCarnePct: "20" });
    expect(escrito.meat.poolCost).toBe(453_072);
    expect(escrito.egg.poolCost).toBe(1_902_288);
    expect(escrito.meat.costPerUnit).toBe(25_170.67);
    expect(escrito.egg.costPerUnit).toBe(373);
    expect(costo(escrito.meat.costPerUnit)).toBeGreaterThan(costo(auto.meat.costPerUnit));
    expect(costo(escrito.egg.costPerUnit)).toBeLessThan(costo(auto.egg.costPerUnit));
    expect(escrito.flock.repartoEscrito).toBe(true);
  });

  it("una línea que no produjo no puede cargar gasto: el peso pasa a la otra", () => {
    const sinCarne = example({ avesCarne: "0", repartoCarnePct: "30" });
    expect(sinCarne.meat.active).toBe(false);
    expect(sinCarne.meat.poolCost).toBe(0);
    expect(sinCarne.egg.poolCost).toBe(2_293_200);
    expect(sinCarne.flock.repartoPct).toBe(0);

    const sinHuevos = example({ avesPonedoras: "0" });
    expect(sinHuevos.egg.active).toBe(false);
    expect(sinHuevos.egg.costPerUnit).toBeNull();
    expect(sinHuevos.meat.poolCost).toBe(1_022_160);
    expect(sinHuevos.flock.repartoPct).toBe(100);
  });

  it("un galpón solo de postura sigue dando equilibrio por huevo", () => {
    const model = example({ avesCarne: "0", pesoCanalAve: "", precioKgCanal: "" });
    expect(model.meat.active).toBe(false);
    expect(model.egg.costPerUnit).toBe(449.65);
    // Quitar la línea de carne baja el gasto total pero sube el equilibrio del huevo:
    // el alimento de esas aves se paga con huevo si no hay otra línea que lo cargue.
    expect(model.totalExpenses).toBeLessThan(example().totalExpenses);
    expect(costo(model.egg.costPerUnit)).toBeGreaterThan(costo(example().egg.costPerUnit));
    expect(model.linesWithoutPrice).toEqual([]);
    expect(model.totalRevenue).toBe(2_295_000);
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
    expect(model.egg.costPerUnit).toBe(440.69);
    expect(model.meat.costPerUnit).toBe(5990.62);
    expect(model.egg.hasPrice).toBe(false);
    expect(model.egg.marginPerTrade).toBeNull();
    expect(model.meat.marginPerTrade).toBeNull();
    expect(model.totalRevenue).toBeNull();
    expect(model.result).toBeNull();
    expect(model.coveragePct).toBeNull();
    expect(model.linesWithoutPrice).toEqual(["huevos", "carne"]);
  });

  it("el costo no cambia por mucho precio que se escriba", () => {
    expect(example({ precioCubeta: "" }).egg.costPerUnit).toBe(example({ precioCubeta: "99000" }).egg.costPerUnit);
  });

  it("el ingreso del período suma las dos líneas en la misma vista", () => {
    const model = example();
    expect(model.egg.revenue).toBe(2_295_000);
    expect(model.meat.revenue).toBe(135_000);
    expect(model.totalRevenue).toBe(2_430_000);
    expect(model.result).toBe(74_640);
    expect(model.coveragePct).toBe(103.17);
    expect(calculatorSource).toMatch(/LineBlock line=\{model\.egg\}/);
    expect(calculatorSource).toMatch(/LineBlock line=\{model\.meat\}/);
  });

  it("si falta un precio, el ingreso queda incompleto y se nombra la línea que falta", () => {
    const model = example({ precioKgCanal: "" });
    expect(model.totalRevenue).toBe(2_295_000);
    expect(model.linesWithoutPrice).toEqual(["carne"]);
    expect(visualsSource).toMatch(/incompleto/);
  });

  it("un precio por debajo del equilibrio se marca, no se esconde", () => {
    const bajo = example({ precioCubeta: "10000" });
    expect(bajo.egg.marginPerTrade).toBe(-3220.7);
    expect(bajo.egg.belowBreakEven).toBe(true);
    expect(bajo.meat.belowBreakEven).toBe(false);
    expect(bajo.result).toBe(-520_360);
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
      directExpenses: 90_000,
      accruedFeedCost: 1_243_224.86,
      accruedSupplyCost: 76_192,
      proratedSharedCost: 400_008,
      imputedOwnerLabor: 380_960,
      depreciationCost: 57_144,
      usefulUnits: model.flock.huevos,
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
  it("presenta egresos, ingresos, la resta y el cubrimiento", () => {
    const uiSource = `${calculatorSource}\n${visualsSource}`;
    for (const label of [
      "Egresos del período",
      "Ingresos del período",
      "Ingresos menos egresos",
      "Gastos cubiertos",
      "Punto de equilibrio por huevo",
      "Equilibrio por kilo de canal",
    ]) {
      expect(uiSource, label).toContain(label);
    }
    expect(calculatorSource).toMatch(/no es la utilidad del negocio/);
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

describe("descubribilidad desde el índice de herramientas", () => {
  it("está listada en /recursos/herramientas", () => {
    expect(indexSource).toContain('href: "/recursos/herramientas/punto-de-equilibrio"');
    expect(indexSource).toContain('title: "Punto de equilibrio por unidad"');
  });

  it("el índice muestra cuatro herramientas abiertas y un solo puntero al manual", () => {
    expect(indexSource, "las guías ya viven en /guia").not.toMatch(/href: "\/guia\//);
    expect(indexSource.match(/href="\/guia"/g) ?? []).toHaveLength(1);
    expect(indexSource).toMatch(/xl:grid-cols-4/);
    expect(cardsIn(indexSource)).toHaveLength(4);
  });

  it("el acceso abierto se dice una vez en la fila, no repetido en cada tarjeta", () => {
    expect(indexSource).not.toMatch(/badge/);
    expect(resourcesSource).not.toMatch(/badge/);
    expect(cardSource, "sin consumidor, el badge deja de ser parte del componente").not.toMatch(/badge/);
  });

  it("la categoría cabe en una línea y la descripción en cuatro", () => {
    for (const [file, source] of [
      ["/recursos/herramientas", indexSource],
      ["/recursos", resourcesSource],
    ] as const) {
      const cards = cardsIn(source);
      expect(cards, file).toHaveLength(4);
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
    for (const [file, source] of [
      ["/recursos/herramientas", indexSource],
      ["/recursos", resourcesSource],
    ] as const) {
      const images = imagesIn(source);
      expect(images, file).toHaveLength(4);
      expect(new Set(images).size, `ilustraciones repetidas en ${file}: ${images.join(", ")}`).toBe(4);
    }
  });

  it("el índice de recursos abre calculadoras y formulador por separado", () => {
    expect(resourcesSource).toContain('title: "Calculadoras abiertas"');
    expect(resourcesSource).toContain('title: "Formulador de proyectos rurales"');
    expect(resourcesSource).not.toMatch(/P1–P7/);
    expect(resourcesSource).toMatch(/xl:grid-cols-4/);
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
