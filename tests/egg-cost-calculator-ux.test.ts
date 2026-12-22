import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  BLANK_VALUES,
  EXAMPLE_VALUES,
  FIELDS,
  buildPeriodModel,
  type FieldGroup,
  type FieldKey,
  type RawValues,
} from "@/app/recursos/herramientas/punto-de-equilibrio/calculator-model";
import {
  EGG_FIELD_KEYS,
  EGG_GROUP_ORDER,
  soloHuevos,
} from "@/app/recursos/herramientas/costo-por-huevo/egg-fields";
import { calibreFila } from "@/app/recursos/herramientas/costo-por-huevo/egg-calibre";

const ROUTE_DIR = "src/app/recursos/herramientas/costo-por-huevo";
const SHARED_DIR = "src/app/recursos/herramientas/punto-de-equilibrio";
const read = (relative: string) => fs.readFileSync(path.join(process.cwd(), relative), "utf8");

const eggSource = read(`${ROUTE_DIR}/EggCostCalculator.tsx`);
const eggPageSource = read(`${ROUTE_DIR}/page.tsx`);
const sharedVisuals = read(`${SHARED_DIR}/CalculatorVisuals.tsx`);
const indexSource = read("src/app/recursos/herramientas/page.tsx");

const NO_MEAT: RawValues = {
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
  empaqueCarneUnidad: "",
  manoObra: "400000",
  galpon: "300000",
  ruta: "120000",
  depreciacion: "60000",
  avesCarne: "",
  pesoCanalAve: "",
  precioCubeta: "16000",
  precioKgCanal: "",
  repartoCarnePct: "",
};

const keys = (list: FieldKey[]) => list.slice().sort();

describe("la calculadora de costo por huevo es una vista del modelo compartido", () => {
  it("no escribe una segunda contabilidad: importa el motor del punto de equilibrio", () => {
    expect(eggSource).toContain("from \"../punto-de-equilibrio/calculator-model\"");
    expect(eggSource).toContain("buildPeriodModel");
    // Dos fórmulas de costo en la misma familia de herramientas es la fuente de la divergencia.
    expect(eggSource).not.toMatch(/costoPorHuevo\s*=|\/\s*read\("eggs"\)/);
  });

  it("muestra el costo por huevo con el mismo número que daría el punto de equilibrio sin carne", () => {
    const egg = buildPeriodModel(soloHuevos(NO_MEAT));
    expect(egg.meat.active).toBe(false);
    // Todo el gasto del galpón queda en el huevo: no hay a qué otra línea repartirlo.
    expect(egg.egg.poolCost).toBe(egg.totalExpenses);
    expect(egg.egg.units).toBe(4590);
    expect(egg.egg.costPerUnit).not.toBeNull();
  });

  it("soloHuevos apaga la carne sin tocar los datos del plantel", () => {
    const apagado = soloHuevos({ ...EXAMPLE_VALUES, avesCarne: "10", precioKgCanal: "10500" });
    expect(apagado.avesCarne).toBe("");
    expect(apagado.pesoCanalAve).toBe("");
    expect(apagado.precioKgCanal).toBe("");
    expect(apagado.empaqueCarneUnidad).toBe("");
    expect(apagado.repartoCarnePct).toBe("");
    expect(apagado.avesPonedoras).toBe(EXAMPLE_VALUES.avesPonedoras);
    expect(buildPeriodModel(apagado).meat.active).toBe(false);
  });

  it("el ejemplo arranca en cero aves de carne, para que la página no mienta", () => {
    const model = buildPeriodModel(soloHuevos(EXAMPLE_VALUES));
    expect(model.egg.breakdown.find((e) => e.key === "directExpenses")?.amount).toBe(
      model.expenses.empaqueHuevo,
    );
    expect(model.expenses.empaqueCarne).toBe(0);
    // Sin precio de carne, el ingreso es solo de huevos.
    expect(model.totalRevenue).toBe(model.egg.revenue);
  });
});

describe("los campos que se piden", () => {
  it("piden las dos fuentes de alimento, el porcentaje comercializado y el empaque por cubeta", () => {
    for (const key of [
      "avesPonedoras",
      "posturaPct",
      "dias",
      "comercializadoPct",
      "gramosCompradosPorAveDia",
      "precioKgConcentrado",
      "gramosPropiosPorAveDia",
      "precioKgPropio",
      "insumos",
      "empaqueHuevoUnidad",
      "manoObra",
      "galpon",
      "ruta",
      "depreciacion",
      "precioCubeta",
    ] as FieldKey[]) {
      expect(EGG_FIELD_KEYS, `falta ${key}`).toContain(key);
    }
  });

  it("no pide nada de carne, ni empaque de carne, ni reparto", () => {
    for (const key of ["avesCarne", "pesoCanalAve", "precioKgCanal", "empaqueCarneUnidad", "repartoCarnePct"] as FieldKey[]) {
      expect(EGG_FIELD_KEYS, `sobraba ${key}`).not.toContain(key);
    }
    expect(EGG_GROUP_ORDER).not.toContain("reparto" satisfies FieldGroup);
  });

  it("cada clave pedida existe en el catálogo compartido, con su etiqueta y su ayuda", () => {
    expect(keys(EGG_FIELD_KEYS)).toEqual(keys([...new Set(EGG_FIELD_KEYS)]));
    const known = new Set(FIELDS.map((field) => field.key));
    for (const key of EGG_FIELD_KEYS) expect(known, `clave huérfana ${key}`).toContain(key);
    for (const key of EGG_FIELD_KEYS) {
      const field = FIELDS.find((f) => f.key === key)!;
      expect(field.label.length).toBeGreaterThan(2);
      expect(field.help.length).toBeGreaterThan(20);
    }
  });

  it("no deja ningún campo del catálogo afuera sin decir por qué", () => {
    // La lista corta es deliberada: lo que sigue es carne y reparto, y está probado arriba.
    const omitidas = FIELDS.map((f) => f.key).filter((key) => !EGG_FIELD_KEYS.includes(key));
    expect(omitidas.sort()).toEqual(
      ["avesCarne", "empaqueCarneUnidad", "pesoCanalAve", "precioKgCanal", "repartoCarnePct"].sort(),
    );
  });
});

describe("la comparación de calibres", () => {
  it("no inventa un precio: si la persona no escribió ninguno, no hay fila", () => {
    expect(calibreFila("Cubeta AAA", "", 18_030)).toBeNull();
    expect(calibreFila("Cubeta AAA", "   ", 18_030)).toBeNull();
    // Un precio de cero no es un precio: es alguien que aún no escribe nada.
    expect(calibreFila("Cubeta AAA", "0", 18_030)).toBeNull();
  });

  it("mide ambos calibres contra el mismo costo por cubeta", () => {
    const cara = calibreFila("AAA", "16000", 18_030);
    const barata = calibreFila("B", "11000", 18_030);
    expect(cara).not.toBeNull();
    expect(barata).not.toBeNull();
    expect(cara!.margen).toBe(-2_030);
    expect(barata!.margen).toBe(-7_030);
    expect(cara!.costo).toBe(barata!.costo);
    expect(cara!.cubre).toBe(false);
    expect(cara!.coberturaPct).toBe(88.74);
    expect(barata!.coberturaPct).toBe(61.01);
  });

  it("un precio por encima del costo sale con margen positivo", () => {
    const fila = calibreFila("AAA", "20000", 18_030)!;
    expect(fila.margen).toBe(1_970);
    expect(fila.cubre).toBe(true);
    expect(fila.coberturaPct).toBe(110.93);
  });

  it("sin unidades que dividir, la fila muestra el precio pero no finge un margen", () => {
    const fila = calibreFila("AAA", "16000", null)!;
    expect(fila.precio).toBe(16000);
    expect(fila.margen).toBeNull();
    expect(fila.coberturaPct).toBeNull();
    expect(fila.cubre).toBeNull();
  });

  it("el costo por debajo de cero no abre una división imposible", () => {
    const fila = calibreFila("AAA", "16000", 0)!;
    expect(fila.margen).toBe(16000);
    expect(fila.coberturaPct).toBeNull();
  });

  it("la página nombra el calibre menor como algo opcional", () => {
    expect(eggSource).toMatch(/Calibre B/);
    expect(eggSource).toMatch(/\(opcional\)/);
    expect(eggSource).toContain("calibreFila");
    // Una sola llamada para los dos calibres: un segundo calibre no puede calcularse distinto.
    expect(eggSource.match(/calibreFila\(/g)?.length).toBe(1);
    expect(eggSource).not.toMatch(/precio\s*-\s*costPerTrade/);
  });
});

describe("cómo se presenta el resultado", () => {
  it("cada ficha de resultado trae su explicación", () => {
    const tiles = eggSource.match(/<ResultTile\b/g) ?? [];
    expect(tiles.length).toBeGreaterThanOrEqual(4);
    const conAyuda = eggSource.match(/<ResultTile\b[\s\S]{0,520}?tip=(?:\{|"[A-ZÁÉÍÓÚ])/g) ?? [];
    expect(conAyuda.length).toBe(tiles.length);
  });

  it("reutiliza la ficha del punto de equilibrio en vez de duplicarla", () => {
    expect(eggSource).toContain("ResultTile");
    expect(eggSource).not.toMatch(/function ResultTile/);
    expect(sharedVisuals).toMatch(/function ResultTile[\s\S]{0,1400}<Tooltip text=\{tip\}/);
  });

  it("los márgenes llevan el signo antes de la moneda", () => {
    expect(eggSource).toContain("formatSignedCop");
    expect(eggSource).toContain("formatSignedPct");
    // Intl con style:"currency" cambia entre Node y el navegador y rompe la hidratación.
    expect(eggSource).not.toMatch(/style:\s*"currency"/);
    expect(eggSource).not.toMatch(/new Intl\.NumberFormat/);
  });

  it("no introduce colores que no sean del sistema", () => {
    expect(eggSource).not.toMatch(/text-white/);
    expect(eggSource).not.toMatch(/#[0-9a-fA-F]{3,6}\b/);
    expect(eggSource).toContain("var(--iw-semantic-");
  });

  it("declara que nada sale del navegador y no llama a ningún servicio", () => {
    expect(eggSource).toMatch(/navegador/);
    expect(eggSource).not.toMatch(/\bfetch\(|axios|XMLHttpRequest/);
  });

  it("mantiene el evento de analítica con el nombre que ya se midió", () => {
    expect(eggSource).toContain('"egg_cost_calculated"');
  });

  it("advierte que sin carne todo el gasto del galpón carga en el huevo", () => {
    expect(eggSource).toMatch(/punto-de-equilibrio/);
    expect(eggSource).toMatch(/carga.*(huevo|el huevo)|todo el gasto/);
  });
});

describe("la página que la envuelve", () => {
  it("promete lo que la calculadora realmente hace", () => {
    expect(eggPageSource).toContain("buildPageMetadata");
    expect(eggPageSource).toMatch(/export const metadata/);
    expect(eggPageSource).toMatch(/comercializad|venta|queda en la casa/);
    expect(eggPageSource).toMatch(/concentrado|comprado/);
  });

  it("no expone claves internas de la contabilidad de la app", () => {
    expect(eggPageSource).not.toMatch(/FIN-\d/);
    expect(eggSource).not.toMatch(/FIN-\d/);
  });

  it("conserva la ruta canónica y el migajón de tres niveles", () => {
    expect(eggPageSource).toContain('const path = "/recursos/herramientas/costo-por-huevo"');
    expect(eggPageSource).toMatch(/breadcrumbs=\{\[\s*\{ name: "Recursos"/);
  });

  it("declara los pasos en datos estructurados, como la otra calculadora", () => {
    expect(eggPageSource).toContain("extraJsonLdNodes");
    expect(eggPageSource).toContain('"HowTo"');
  });

  it("el índice de herramientas sigue apuntando a esta ruta", () => {
    expect(indexSource).toContain('href: "/recursos/herramientas/costo-por-huevo"');
  });
});

describe("regresión sobre el átomo compartido", () => {
  it("el punto de equilibrio conserva las fichas sin duplicar su marcado", () => {
    const breakEven = read(`${SHARED_DIR}/BreakEvenCalculator.tsx`);
    expect(breakEven).not.toMatch(/function ResultTile|function GroupCalculation|function Zone/);
    expect(breakEven).toMatch(/import\s*\{[^}]*ResultTile[^}]*\}\s*from\s*"\.\/CalculatorVisuals"/);
  });

  it("las fichas en blanco siguen sin dejar campos inventados", () => {
    const vacio = buildPeriodModel(soloHuevos(BLANK_VALUES));
    expect(vacio.hasAnything).toBe(false);
    expect(vacio.egg.costPerUnit).toBeNull();
    expect(vacio.totalExpenses).toBe(0);
  });
});

describe("las tres zonas, igual que en el punto de equilibrio", () => {
  const ZONAS = ["Tus datos", "Resultados", "Cómo se calculó"] as const;

  const claseDe = (titulo: string): string => {
    const m = eggSource.match(
      new RegExp(`<Zone\\b[\\s\\S]{0,200}?title="${titulo}"[\\s\\S]{0,220}?className="([^"]*)"`),
    );
    expect(m, `la zona «${titulo}» no declara su lugar en la grilla`).not.toBeNull();
    return m![1];
  };

  it("las dos calculadoras rotulan con el mismo átomo", () => {
    for (const titulo of ZONAS) {
      expect(eggSource, `falta la zona «${titulo}»`).toContain(`title="${titulo}"`);
    }
    expect(eggSource).not.toMatch(/function Zone|function GroupCalculation/);
    expect(sharedVisuals).toMatch(/export function Zone\b/);
    expect(sharedVisuals).toMatch(/export function GroupCalculation\b/);
  });

  it("los pasos van plegados y la zona de datos no muestra desgloses", () => {
    expect(eggSource.match(/<GroupCalculation\b/g) ?? []).toHaveLength(4);
    expect(eggSource).not.toMatch(/<Derivation\b/);
    const datos = eggSource.indexOf('title="Tus datos"');
    const resultados = eggSource.indexOf('title="Resultados"');
    expect(datos).toBeGreaterThan(-1);
    expect(resultados).toBeGreaterThan(datos);
    const zona = eggSource.slice(datos, resultados);
    expect(zona).not.toMatch(/<PoolComposition|<PriceVsBreakEven/);
  });

  it("el resultado abre la página en móvil y el desglose queda en la columna de al lado", () => {
    expect(claseDe("Resultados")).toMatch(/order-1/);
    expect(claseDe("Tus datos")).toMatch(/order-2/);
    expect(claseDe("Cómo se calculó")).toMatch(/order-3/);
    expect(claseDe("Tus datos")).toMatch(/lg:col-start-1/);
    expect(claseDe("Resultados")).toMatch(/lg:col-start-2/);
  });
});

describe("refuerzo visual en costo por huevo", () => {
  it("las tres zonas usan los mismos iconos que el punto de equilibrio", () => {
    expect(eggSource).toMatch(/import \{[^}]*PenLine[^}]*\} from "lucide-react"/);
    expect(eggSource.match(/icon=\{[A-Z]\w*\}/g) ?? []).toHaveLength(3);
    for (const nombre of ["PenLine", "Calculator", "Sigma"]) {
      expect(eggSource, `falta el icono de zona ${nombre}`).toContain(nombre);
    }
  });

  it("mismo raíl de pasos y misma clase de ilustración que la página hermana", () => {
    expect(eggPageSource).toMatch(/<ol\b[\s\S]{0,600}<li\b/);
    expect(eggPageSource).not.toMatch(/list-decimal/);
    expect(eggPageSource).toMatch(/\/images\/herramientas\/costo-por-huevo\.svg/);
    expect(fs.existsSync(path.join(process.cwd(), "public/images/herramientas/costo-por-huevo.svg"))).toBe(true);
  });

  it("el glifo de estado no se duplicó en la vista de huevo", () => {
    expect(eggSource).not.toMatch(/function ResultTile|TrendingUp|TrendingDown/);
    expect(sharedVisuals).toMatch(/TrendingUp/);
  });
});
