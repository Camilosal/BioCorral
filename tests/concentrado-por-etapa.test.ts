/**
 * Reglas de plato que el LP no expresa: un solo balanceado por etapa, una sola presentación por alimento,
 * huecos estimados desde la hermana de familia y mezcla cerrada a diez renglones.
 *
 * Dos bloques. Las reglas puras (`pool-raciones.ts`, `formularDieta` con filas fabricadas) se prueban sin BD
 * para que un cambio de curaduría no borre la prueba de la regla. El bloque con `el_gallinero_test` es el que
 * cierra el círculo: que lo sembrado en `drizzle/0081`/`drizzle/0082` existe, cabe en el techo de fibra de su
 * etapa, y produce en la calculadora real el plato que el productor pidió.
 */
import { beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { sql } from "drizzle-orm";
import { controlDb } from "@/db/control";
import { pool } from "@/db";
import { runPendingMigrations } from "@/db/migrate-prod";
import { getFeedMasterSnapshot, invalidateFeedMasterCache } from "@/lib/feeding/feed-master-repository";
import {
  imputarHuecosDeFamilia,
  unaPresentacionPorFamilia,
  unConcentradoPorEtapa,
  puenteDePrecioFamiliar,
  MAXIMO_ALIMENTOS_POR_MEZCLA,
} from "@/lib/feeding/pool-raciones";
import { formularDieta, type IngredienteFormulable, type RangoEtapa } from "@/lib/feeding/diet-formulator";
import { calcularRacion } from "@/lib/feeding/diet-calculator";

const fila = (p: Partial<IngredienteFormulable> & Pick<IngredienteFormulable, "ig" | "nombre">): IngredienteFormulable => ({
  categoria: "En Fresco",
  materiaSecaPct: 40,
  proteinaDmPct: 15,
  energiaKcalKgDm: 3000,
  calcioDmPct: 1,
  fosforoDisponibleDmPct: null,
  fibraDmPct: null,
  lisinaDmPct: null,
  metCistinaDmPct: null,
  precioKgTalCual: 2000,
  ...p,
});

/** Etapa holgada: lo que se prueba acá es la composición del pool, no que la ración cierre. */
const RANGOS: RangoEtapa = {
  proteinaDmPctMin: 12, energiaKcalKgDmMin: 2500, calcioDmPctMin: 0.5, calcioDmPctMax: 5,
};

describe("estimar el hueco que la hermana de familia sí publica", () => {
  // El caso que reportó el productor: IG-010 «Tenebrio fresco» no publica fibra, IG-011 «…deshidratado» 5,1.
  // Con la etapa topando fibra, la regla de hueco de `diet-formulator.ts` sacaba la fresca y dejaba la seca.
  const gusano = [
    fila({ ig: "IG-010", nombre: "Gusano de harina Tenebrio fresco", familia: "gusano de harina·larva",
      estado: "fresco", categoria: "En Fresco", materiaSecaPct: 41.1, fibraDmPct: null }),
    fila({ ig: "IG-011", nombre: "Gusano de harina Tenebrio deshidratado", familia: "gusano de harina·larva",
      estado: "deshidratado", categoria: "Preparados", materiaSecaPct: 94.6, fibraDmPct: 5.1 }),
  ];

  it("rellena la fibra de la fresca con el número de la seca y anota de dónde vino", () => {
    const { ingredientes, imputaciones } = imputarHuecosDeFamilia(gusano);
    const fresca = ingredientes.find((f) => f.ig === "IG-010")!;

    expect(fresca.fibraDmPct).toBe(5.1);
    expect(imputaciones).toEqual([
      { ig: "IG-010", nombre: "Gusano de harina Tenebrio fresco", campo: "fibra", valor: 5.1,
        desde: "Gusano de harina Tenebrio deshidratado" },
    ]);
    expect(fresca.valoresDeFuente?.[0]?.campo).toBe("fibra (estimada)");
    expect(fresca.valoresDeFuente?.[0]?.fuente).toContain("no es análisis de esta presentación");
  });

  it("no toca la materia seca: es justamente lo que separa dos presentaciones", () => {
    const { ingredientes } = imputarHuecosDeFamilia(gusano);
    expect(ingredientes.find((f) => f.ig === "IG-010")!.materiaSecaPct).toBe(41.1);
    expect(ingredientes.find((f) => f.ig === "IG-011")!.materiaSecaPct).toBe(94.6);
  });

  it("con hermana sin el dato, no inventa", () => {
    const solitaria = [fila({ ig: "IG-900", nombre: "Alimento sin familia", familia: "sin familia·", fibraDmPct: null })];
    const { ingredientes, imputaciones } = imputarHuecosDeFamilia(solitaria);
    expect(imputaciones).toEqual([]);
    expect(ingredientes[0]!.fibraDmPct).toBeNull();
  });

  it("elige la hermana de humedad más parecida, no un promedio", () => {
    const { imputaciones } = imputarHuecosDeFamilia([
      fila({ ig: "A", nombre: "Hoja fresca", familia: "morera·hoja", estado: "fresco", materiaSecaPct: 30, fibraDmPct: null }),
      fila({ ig: "B", nombre: "Hoja seca del suelo", familia: "morera·hoja", estado: "seco", materiaSecaPct: 88, fibraDmPct: 16 }),
      fila({ ig: "C", nombre: "Hoja deshidratada al sol", familia: "morera·hoja", estado: "deshidratado", materiaSecaPct: 34, fibraDmPct: 12 }),
    ]);
    expect(imputaciones.find((i) => i.ig === "A")).toMatchObject({ valor: 12, desde: "Hoja deshidratada al sol" });
  });
});

describe("una sola presentación por alimento", () => {
  const fresca = fila({ ig: "IG-054", nombre: "Moringa hojas frescas", familia: "moringa·hoja",
    estado: "fresco", categoria: "En Fresco", materiaSecaPct: 26.2, precioKgTalCual: 3000 });
  const seca = fila({ ig: "IG-055", nombre: "Moringa hojas deshidratadas", familia: "moringa·hoja",
    estado: "deshidratado", categoria: "Preparados", materiaSecaPct: 91.2, precioKgTalCual: 1500 });

  it("gana la fresca aunque la deshidratada cueste la mitad", () => {
    const { ingredientes, retiradas, conversiones } = unaPresentacionPorFamilia([seca, fresca]);
    expect(ingredientes.map((f) => f.ig)).toEqual(["IG-054"]);
    expect(retiradas[0]).toMatchObject({ ig: "IG-055" });
    expect(retiradas[0]!.motivo).toContain("deshidratar es proceso, costo y tiempo");
    // La ganadora ya es la verde: un kilo tal cual es un kilo de la presentación más verde.
    expect(conversiones[0]).toMatchObject({ ig: "IG-054", frescoKgPorKgTalCual: 1, requiereProceso: false });
    expect(conversiones[0]!.apartada?.ig).toBe("IG-055");
  });

  it("si el saco deshidratado está en la bodega, ese gana y la pantalla dice cuánto fresco sería", () => {
    const { ingredientes, conversiones } = unaPresentacionPorFamilia([
      { ...seca, deLaFinca: true }, { ...fresca, deLaFinca: false },
    ]);
    expect(ingredientes.map((f) => f.ig)).toEqual(["IG-055"]);
    // 91,2 % MS ÷ 26,2 % MS = 3,48 kg verdes por cada kilo seco de la misma hoja.
    expect(conversiones[0]).toMatchObject({ frescoKgPorKgTalCual: 3.48, requiereProceso: true });
  });

  it("raíz y hoja del mismo tubérculo siguen siendo dos alimentos", () => {
    const { ingredientes, retiradas } = unaPresentacionPorFamilia([
      fila({ ig: "IG-039", nombre: "Batata raíz fresca", familia: "batata·tubérculo", estado: "fresco",
        categoria: "En Fresco", materiaSecaPct: 30, fibraDmPct: 3.8 }),
      fila({ ig: "IG-040", nombre: "Batata raíz deshidratada", familia: "batata·tubérculo", estado: "deshidratado",
        categoria: "Preparados", materiaSecaPct: 88, fibraDmPct: 2.8 }),
      fila({ ig: "IG-061", nombre: "Hojas de batata frescas", familia: "batata·hoja", estado: "fresco",
        categoria: "En Fresco", materiaSecaPct: 13, fibraDmPct: 21.1 }),
    ]);
    expect(ingredientes.map((f) => f.ig).sort()).toEqual(["IG-039", "IG-061"]);
    expect(retiradas.map((r) => r.ig)).toEqual(["IG-040"]);
  });

  it("dos sacos del mismo producto no son dos renglones de la mezcla", () => {
    // `prepararCandidatos` documenta el caso: IG-004 con dos bolsas en Granja Iwagé. Entra la barata.
    const { ingredientes, retiradas } = unaPresentacionPorFamilia([
      fila({ ig: "saco-a", nombre: "Pollitas Iniciación", familia: "concentrado de iniciación·",
        categoria: "Concentrado", estado: null, materiaSecaPct: 88, precioKgTalCual: 3200, deLaFinca: true }),
      fila({ ig: "saco-b", nombre: "Pollo Inicio", familia: "concentrado de iniciación·",
        categoria: "Concentrado", estado: null, materiaSecaPct: 88, precioKgTalCual: 3100, deLaFinca: true }),
    ]);
    expect(ingredientes.map((f) => f.ig)).toEqual(["saco-b"]);
    expect(retiradas[0]!.motivo).toContain("un plato no repite el ingrediente en dos presentaciones");
  });
});

/**
 * El catálogo no publica precios, así que toda fila sin bodega se tasa al promedio que declaró el productor. Sin
 * este puente, «Tenebrio fresco» y «Tenebrio deshidratado» llegan al optimador costando lo mismo por kilo tal
 * cual —medido en `el_gallinero_test` con `precio=2800`: IG-010 y IG-011 a $2.800— y el plato que gana la fresca
 * cobra el kilo del producto seco, que es justamente el costo que el productor afirma no tener.
 */
describe("el kilo fresco no se tasa como deshidratado", () => {
  const seco = fila({ ig: "IG-011", nombre: "Gusano de harina Tenebrio deshidratado",
    familia: "gusano de harina·larva", estado: "deshidratado", categoria: "Preparados",
    materiaSecaPct: 94.6, precioKgTalCual: 1900 });
  const fresca = fila({ ig: "IG-010", nombre: "Gusano de harina Tenebrio fresco",
    familia: "gusano de harina·larva", estado: "fresco", categoria: "En Fresco",
    materiaSecaPct: 41.1, precioKgTalCual: 2800 });
  const precioDe = (fs: IngredienteFormulable[], ig: string): number =>
    fs.find((f) => f.ig === ig)!.precioKgTalCual;

  it("la fresca se tasó a la mitad del seco que escribió el productor", () => {
    const { ingredientes, puentes, supuestos } = puenteDePrecioFamiliar([fresca, seco], {
      afirmados: new Set(["IG-011"]),
    });
    expect(precioDe(ingredientes, "IG-010")).toBe(950);
    // El número afirmado no se toca en ninguna dirección: la regla re-tasa supuestos, no la realidad de la finca.
    expect(precioDe(ingredientes, "IG-011")).toBe(1900);
    expect(puentes).toEqual([
      { ig: "IG-010", nombre: fresca.nombre, de: 2800, a: 950, desde: seco.nombre, fresco: true },
    ]);
    expect(supuestos.join(" ")).toContain("al menos la mitad de barato");
  });

  it("con las dos presentaciones al mismo promedio, la fresca igual se corrige y la seca no se infla", () => {
    // Sin un precio de la finca no hay nada que subir: mover el seco hacia arriba con el mismo promedio que se
    // quiere corregir sería inventar un costo. El techo de la fresca sí se aplica, porque baja un supuesto.
    const { ingredientes, puentes } = puenteDePrecioFamiliar(
      [{ ...fresca }, { ...seco, precioKgTalCual: 2800 }], { afirmados: new Set() },
    );
    expect(precioDe(ingredientes, "IG-010")).toBe(1400);
    expect(precioDe(ingredientes, "IG-011")).toBe(2800);
    expect(puentes.map((p) => p.ig)).toEqual(["IG-010"]);
  });

  it("la fila que el productor tasó no se mueve, aunque contradiga la regla: la nota dice cuál revisar", () => {
    // Error de digitación que el campo nuevo invita: el precio del costal seco escrito en la fila del gusano verde.
    const { ingredientes, puentes, supuestos } = puenteDePrecioFamiliar(
      [{ ...fresca, precioKgTalCual: 1800 }, { ...seco, precioKgTalCual: 1900 }],
      { afirmados: new Set(["IG-010", "IG-011"]) },
    );
    expect(precioDe(ingredientes, "IG-010")).toBe(1800);
    expect(puentes).toEqual([]);
    expect(supuestos.join(" ")).toContain("Mandan tus números");
  });

  it("el seco se eleva al doble del fresco solo si ese fresco es un número de la finca", () => {
    const morera = fila({ ig: "IG-056", nombre: "Morera blanca hojas frescas", familia: "morera·hoja",
      estado: "fresco", categoria: "En Fresco", materiaSecaPct: 30.2, precioKgTalCual: 1200 });
    const harina = fila({ ig: "IG-900", nombre: "Harina de morera", familia: "morera·hoja",
      estado: "deshidratado", categoria: "Preparados", materiaSecaPct: 90, precioKgTalCual: 1500 });

    const conFresco = puenteDePrecioFamiliar([morera, harina], { afirmados: new Set(["IG-056"]) });
    expect(precioDe(conFresco.ingredientes, "IG-900")).toBe(2400);
    expect(conFresco.puentes[0]).toMatchObject({ ig: "IG-900", fresco: false });
    // Nadie escribió el precio del fresco: no hay ancla para inflar la harina, así que la única fila que se mueve
    // es la verde, que baja. Subir un costo desde un promedio sería inventarle un gasto a la finca.
    const sinAncla = puenteDePrecioFamiliar([morera, harina], { afirmados: new Set() });
    expect(precioDe(sinAncla.ingredientes, "IG-900")).toBe(1500);
    expect(sinAncla.puentes.map((p) => [p.ig, p.a])).toEqual([["IG-056", 750]]);
  });

  it("un estado que no quitó agua no dispara la regla: secar y moler no son el mismo trabajo", () => {
    // «Maíz amarillo seco en grano» (IG-015) llega con estado `seco`, pero su par de familia no es fresco: entre
    // dos presentaciones que no se distinguen por quitar agua no hay proceso que cobrar.
    const grano = fila({ ig: "IG-015", nombre: "Maíz amarillo seco en grano", familia: "maíz·grano",
      estado: "seco", categoria: "Preparados", materiaSecaPct: 86.3, precioKgTalCual: 2800 });
    const molido = fila({ ig: "IG-901", nombre: "Maíz amarillo molido", familia: "maíz·grano",
      estado: "molido", categoria: "Preparados", materiaSecaPct: 87, precioKgTalCual: 2800 });
    const { ingredientes, puentes } = puenteDePrecioFamiliar([grano, molido], { afirmados: new Set() });
    expect(ingredientes.map((f) => f.precioKgTalCual)).toEqual([2800, 2800]);
    expect(puentes).toEqual([]);
  });

  it("una fila sin precio no se rescata: el puente tasa, no declara que la finca tiene dinero para eso", () => {
    const { ingredientes, puentes } = puenteDePrecioFamiliar(
      [{ ...fresca, precioKgTalCual: 0 }, seco], { afirmados: new Set(["IG-011"]) },
    );
    expect(precioDe(ingredientes, "IG-010")).toBe(0);
    expect(puentes).toEqual([]);
  });
});

describe("un solo alimento balanceado por etapa", () => {
  const postura = fila({ ig: "IG-001", nombre: "Concentrado comercial de ponedoras", categoria: "Concentrado",
    etapasCubiertas: ["gallina_postura"], materiaSecaPct: 88, precioKgTalCual: 2900,
    fibraDmPct: 6 });
  const cria = fila({ ig: "IG-004", nombre: "Concentrado comercial de iniciación", categoria: "Concentrado",
    etapasCubiertas: ["gallina_cria", "pollo_inicio", "pato_cria"], materiaSecaPct: 88, precioKgTalCual: 2500,
    fibraDmPct: 4.5 });

  it("la bolsa declarada para la etapa le gana a la más barata de otra etapa", () => {
    const { ingredientes, retiradas, supuestos, ganadora } = unConcentradoPorEtapa([postura, cria],
      { etapa: "gallina_postura" });
    expect(ingredientes.map((f) => f.ig)).toEqual(["IG-001"]);
    // `ganadora` es la fila que el LP tiene que garantizar dentro del plato: sin ella la regla solo quitaba
    // rivales y el balanceado podía quedarse fuera por precio, que es la queja del productor.
    expect(ganadora).toBe("IG-001");
    expect(retiradas[0]!.ig).toBe("IG-004");
    // El precio no decide: IG-004 es $2.500 e IG-001 $2.900, y pierde IG-004 igual.
    expect(retiradas[0]!.motivo).toContain("balanceado de otra etapa");
    expect(retiradas[0]!.motivo).toContain("cámbiala y la mezcla se recalcula");
    expect(supuestos[0]).toContain("Un solo alimento balanceado por plato");
    expect(supuestos[0]).toContain("el declarado para esta etapa en stage_keys_json");
  });

  it("la marca del productor manda sobre la etiqueta de etapa", () => {
    const { ingredientes, retiradas, ganadora, supuestos } = unConcentradoPorEtapa([postura, cria],
      { etapa: "gallina_postura", forzados: new Set(["IG-004"]) });
    expect(ingredientes.map((f) => f.ig)).toEqual(["IG-004"]);
    expect(retiradas[0]!.ig).toBe("IG-001");
    expect(ganadora).toBe("IG-004");
    expect(supuestos[0]).toContain("el que marcaste en «Alimentos que sí uso»");
  });

  it("sin bolsa declarada para la etapa, el balanceado universal entra igual", () => {
    const universal = fila({ ig: "IG-126", nombre: "Concentrado mixto", categoria: "Concentrado",
      etapasCubiertas: null, materiaSecaPct: 88, precioKgTalCual: 2600 });
    const soloUniversal = unConcentradoPorEtapa([universal, postura], { etapa: "cuy_cria" });
    // `etapa` cuya única bolsa declarada no está en el pool: la universal no se castiga.
    expect(soloUniversal.ingredientes.map((f) => f.ig)).toEqual(["IG-126"]);
    expect(soloUniversal.retiradas[0]!.ig).toBe("IG-001");
    expect(soloUniversal.ganadora).toBe("IG-126");
    expect(soloUniversal.supuestos[0]).toContain("la bolsa universal de la lista");
  });

  it("dos bolsas declaradas para la misma etapa resuelven por costo por kilo seco", () => {
    // Las dos se declaran para `cuy_cria`: la etiqueta ya no decide, decide el $/kg de materia seca.
    const alterna = fila({ ig: "IG-124", nombre: "Concentrado peletizado conejo", categoria: "Concentrado",
      etapasCubiertas: ["cuy_cria"], materiaSecaPct: 88, precioKgTalCual: 2400 });
    const mismaEtapa = fila({ ...postura, etapasCubiertas: ["cuy_cria"] });
    const { ingredientes, retiradas, ganadora } = unConcentradoPorEtapa([mismaEtapa, alterna], { etapa: "cuy_cria" });
    expect(ingredientes.map((f) => f.ig)).toEqual(["IG-124"]);
    expect(ganadora).toBe("IG-124");
    expect(retiradas[0]!.motivo).toContain("un plato lleva un solo alimento balanceado");
  });

  it("una sola bolsa en el pool también se juzga por su etapa: si es de otra, no entra", () => {
    // Corre la regla aunque no haya con qué competir: lo que se decide es si ESE costal le toca a estos animales.
    const { ingredientes, retiradas, ganadora } = unConcentradoPorEtapa([cria], { etapa: "gallina_postura" });
    expect(ingredientes).toEqual([]);
    expect(retiradas.map((r) => r.ig)).toEqual(["IG-004"]);
    expect(ganadora).toBeNull();
  });

  it("sin bolsa de la etapa y sin universal, no elige a ciegas: saca todas y lo dice", () => {
    const levante = fila({ ig: "IG-003", nombre: "Concentrado de desarrollo", categoria: "Concentrado",
      etapasCubiertas: ["gallina_levante"], materiaSecaPct: 88, precioKgTalCual: 2700 });
    const { ingredientes, retiradas, supuestos, ganadora } = unConcentradoPorEtapa([postura, levante],
      { etapa: "cuy_cria" });
    expect(ingredientes).toEqual([]);
    expect(ganadora).toBeNull();
    expect(retiradas.map((r) => r.ig).sort()).toEqual(["IG-001", "IG-003"]);
    expect(retiradas.every((r) => r.motivo.includes("ninguna bolsa de la lista sirve"))).toBe(true);
    expect(supuestos[0]).toContain("el plato se arma sin concentrado");
  });

  it("sin etapa no hay regla: el solver crudo recibe la lista intacta", () => {
    const sinEtapa = unConcentradoPorEtapa([postura, cria], { etapa: null });
    expect(sinEtapa.ingredientes).toHaveLength(2);
    expect(sinEtapa.retiradas).toEqual([]);
    // Sin `stageKey` no hay nada que garantizar: elegir sería adivinar a qué fase le toca cada bolsa.
    expect(sinEtapa.ganadora).toBeNull();
  });
});

describe("mezcla cerrada a diez alimentos", () => {
  /** Doce filas de familias distintas, todas aptas: solo la logística las separa. */
  const docena = Array.from({ length: 12 }, (_, i) => fila({
    ig: `IG-1${String(i).padStart(2, "0")}`,
    nombre: `Alimento ${i + 1}`,
    familia: `alimento ${i}·`,
    // Precios escalonados: el LP reparte y deja participaciones distintas, que es lo que ordena la poda.
    precioKgTalCual: 1000 + i * 100,
    calcioDmPct: 1 + i * 0.1,
    proteinaDmPct: 14 + i,
  }));

  it("un plato que ya cabe no se toca: la regla es un techo, no una cuota", () => {
    const r = formularDieta({ ingredientes: docena, rangos: RANGOS });
    expect(r.estado).toBe("optimada");
    expect(r.lineas.length).toBeLessThanOrEqual(MAXIMO_ALIMENTOS_POR_MEZCLA);
    // Sin renglones de sobra no hay poda que anunciar; afirmar «cerrada a 10» sería inventar un sacrificio.
    expect(r.excluidas.some((e) => e.motivo.includes("la mezcla se cerró a"))).toBe(false);
    expect(r.supuestos.some((s) => s.includes("Mezcla cerrada a"))).toBe(false);
  });

  it("lo que el productor marcó no se poda nunca", () => {
    // Once filas marcadas: el piso de inclusión (5 % del tal cual) las deja a todas en el plato, y ninguna es
    // descartable por logística porque la marca es un dato que él digitó, no un capricho del motor.
    const once = docena.slice(0, 11);
    const r = formularDieta({ ingredientes: once, rangos: RANGOS, forzados: new Set(once.map((f) => f.ig)) });
    expect(r.estado).toBe("optimada");
    expect(r.lineas).toHaveLength(11);
    expect(r.excluidas.some((e) => e.motivo.includes("la mezcla se cerró a"))).toBe(false);
    expect(r.supuestos.some((s) => s.includes("marcaste como obligados"))).toBe(true);
  });

  it("no saca una fila que la etapa necesita: si al quitarla no cierra, se queda", () => {
    // Ninguna de las dos cierra sola: A (calcio 0,6) se queda bajo el piso de calcio y B (proteína 10) bajo el
    // de proteína. Con tope de 1 el bucle prueba a quitar cada una, ninguna pasa, y las dos se quedan.
    const a = fila({ ig: "A", nombre: "Grano rico", familia: "grano rico·", calcioDmPct: 0.6, proteinaDmPct: 20 });
    const b = fila({ ig: "B", nombre: "Mineral rico", familia: "mineral rico·", calcioDmPct: 2, proteinaDmPct: 10 });
    const r = formularDieta({
      ingredientes: [a, b], maximoAlimentos: 1,
      rangos: { ...RANGOS, calcioDmPctMin: 1, proteinaDmPctMin: 15 },
    });

    expect(r.estado).toBe("optimada");
    expect(r.lineas.map((l) => l.ig).sort()).toEqual(["A", "B"]);
    expect(r.supuestos.some((s) => s.includes("por encima del tope de 1 alimento"))).toBe(true);
    // Y no vende un cierre que no ocurrió.
    expect(r.supuestos.some((s) => s.includes("Mezcla cerrada a"))).toBe(false);
  });

  it("con tope desactivado vuelve a ser el LP de antes", () => {
    const r = formularDieta({ ingredientes: docena, rangos: RANGOS, maximoAlimentos: 0 });
    expect(r.excluidas.some((e) => e.motivo.includes("se cerró a"))).toBe(false);
  });
});

describe("las reglas llegan al plato real de la calculadora", () => {
  beforeAll(async () => {
    await runPendingMigrations(pool);
    invalidateFeedMasterCache();
  });

  it("drizzle/0082 sembró claves de etapa que existen y cubre a los doce balanceados", async () => {
    const etapas = JSON.parse(fs.readFileSync(
      path.resolve(process.cwd(), "src/lib/configuration/stage-nutrition-references.json"), "utf8")) as
      Array<{ stageKey: string; fiberDmMaxPct: number | null }>;
    const validas = new Set(etapas.map((e) => e.stageKey));
    const techo = new Map(etapas.map((e) => [e.stageKey, e.fiberDmMaxPct]));

    const { rows } = await controlDb.execute(sql.raw(`
      select id, crude_fiber_dm_pct::text as fibra,
             coalesce((select array_agg(k) from jsonb_array_elements_text(stage_keys_json) as k), '{}') as etapas
        from feed_master_items where default_category = 'Concentrado'`)) as unknown as {
      rows: Array<{ id: string; fibra: string | null; etapas: string[] }>;
    };

    // `array_agg` en vez del `jsonb_array_elements_text` pelado en la lista de proyección: la función de conjunto
    // hace desaparecer el renglón cuando la etiqueta está vacía, y un balanceado sin sembrar —el defecto que esta
    // prueba viene a cazar— contaría como uno de menos sin nombrarse.
    expect(rows.map((r) => r.id)).toHaveLength(12);
    expect(rows.filter((r) => r.etapas.length === 0).map((r) => r.id)).toEqual([]);
    // Fibra publicada en las doce: la etapa le pone techo, y `prepararCandidatos` (`diet-formulator.ts:504`) saca
    // del LP toda fila sin un nutriente topado —antes de que el piso de inclusión pueda aplicarse. Una bolsa sin
    // fibra es un plato sin balanceado aunque la regla la haya elegido, así que se comprueba aparte del techo.
    expect(rows.filter((r) => r.fibra === null).map((r) => r.id)).toEqual([]);
    const claves = rows.flatMap((r) => r.etapas.map((etapa) => ({ id: r.id, etapa, fibra: Number(r.fibra) })));
    expect(claves.filter((c) => !validas.has(c.etapa)).map((c) => `${c.id}→${c.etapa}`)).toEqual([]);
    // Ningún balanceado puede quedar fuera de su etapa por el techo de fibra (`drizzle/0081`).
    expect(claves.filter((c) => c.fibra > (techo.get(c.etapa) ?? Infinity)).map((c) => c.id)).toEqual([]);
  });

  for (const [especie, stageKey] of [["gallina", "gallina_postura"], ["pollo", "pollo_engorde"]] as const) {
    it(`${especie} en ${stageKey}: un solo balanceado en el plato, y solo el de la etapa`, async () => {
      const r = await calcularRacion({
        especie, stageKey, precioReferenciaKg: 2800, sinReferencia: true, fuentes: { despensa: [] },
      });
      const maestro = (await getFeedMasterSnapshot()).items;
      const linea = (ig: string) => maestro.find((m) => m.id === ig);
      const familias = r.formulacion.lineas.map((l) => `${linea(l.ig)?.baseLabel ?? l.nombre}·${linea(l.ig)?.fraction ?? ""}`);

      expect(r.formulacion.estado).toBe("optimada");
      expect(r.formulacion.lineas.length).toBeLessThanOrEqual(MAXIMO_ALIMENTOS_POR_MEZCLA);
      expect(new Set(familias).size).toBe(familias.length);
      // Regla categórica del productor: el plato lleva UN balanceado —ni cero, ni dos— y es el que le toca a la
      // etapa (o el universal si ninguna se declaró), con una participación real. Se fuerza dentro del LP, así
      // que ya no depende de que gane por precio: los granos de la finca siguen pudiendo acompañarlo, pero no
      // desplazarlo.
      const entrada = r.formulacion.lineas.filter((l) => linea(l.ig)?.defaultCategory === "Concentrado");
      expect(entrada.map((l) => l.ig)).toHaveLength(1);
      const bolsas = maestro.filter((m) => m.defaultCategory === "Concentrado");
      const bolsa = linea(entrada[0]!.ig)!;
      const clavesDe = (f: typeof bolsa): readonly string[] => f.stageKeys ?? [];
      // `stageKeys` vacía = bolsa universal: es el escalón que la regla usa cuando la etapa no tiene declarada
      // ninguna en el maestro, y entrar es mejor que dejar al animal sin balanceado por una etiqueta sin curar.
      expect(clavesDe(bolsa).length === 0 || clavesDe(bolsa).includes(stageKey),
        `${bolsa.id} no le toca a ${stageKey}`).toBe(true);
      expect(entrada[0]!.fraccionMateriaSecaPct).toBeGreaterThan(0);
      // Y ninguna bolsa de OTRA etapa se cuela: si está declarada para otra fase, no está en el plato.
      expect(bolsas.filter((m) => clavesDe(m).length > 0 && !clavesDe(m).includes(stageKey)
        && r.formulacion.lineas.some((l) => l.ig === m.id)).map((m) => m.id)).toEqual([]);
      // Las bolsas descartadas quedan nombradas con la regla que las sacó, no en silencio.
      const apartadas = r.formulacion.excluidas.filter((e) => e.regla === "etapa");
      expect(apartadas.length).toBeGreaterThan(0);
      expect(apartadas.filter((e) => (linea(e.ig)?.stageKeys ?? []).includes(stageKey)).map((e) => e.ig)).toEqual([]);
    });
  }

  it("el tope poda de verdad el plato de postura y nombra lo que sacó", async () => {
    // Medido: el plato de postura cierra en 9 renglones y el último (0,04 % de la materia seca) es reemplazable.
    const r = await calcularRacion({
      especie: "gallina", stageKey: "gallina_postura", precioReferenciaKg: 2800, sinReferencia: true,
      fuentes: { despensa: [] }, maximoAlimentos: 8,
    });
    expect(r.formulacion.lineas.length).toBeLessThanOrEqual(8);
    const podada = r.formulacion.excluidas.filter((e) => e.motivo.includes("la mezcla se cerró a 8"));
    expect(podada.length).toBeGreaterThan(0);
    // Lo podado sale del plato pero sigue declarado: «no entró» debe poder nombrarlo.
    expect(r.formulacion.lineas.every((l) => !podada.some((p) => p.ig === l.ig))).toBe(true);
  });

  it("un tope imposible no se vende como cierre", async () => {
    const r = await calcularRacion({
      especie: "gallina", stageKey: "gallina_postura", precioReferenciaKg: 2800, sinReferencia: true,
      fuentes: { despensa: [] }, maximoAlimentos: 1,
    });
    expect(r.formulacion.estado).toBe("optimada");
    expect(r.formulacion.lineas.length).toBeGreaterThan(1);
    expect(r.formulacion.supuestos.some((s) => s.includes("Mezcla cerrada a"))).toBe(false);
    expect(r.formulacion.supuestos.some((s) => s.includes("por encima del tope"))).toBe(true);
  });

  it("el Tenebrio fresco vuelve a poder entrar: su fibra estimada viaja con la nota", async () => {
    const r = await calcularRacion({
      especie: "gallina", stageKey: "gallina_postura", precioReferenciaKg: 2800, sinReferencia: true,
      fuentes: { despensa: [] }, disponibles: ["IG-010"],
    });
    const estimados = r.formulacion.estimados ?? [];

    expect(estimados.length).toBeGreaterThan(0);
    expect(estimados.some((e) => e.ig === "IG-010" && e.campo === "fibra")).toBe(true);
    // Marcada por el productor: si sigue sin entrar, la regla de hueco topado volvió a ganar.
    expect(r.formulacion.lineas.map((l) => l.ig)).toContain("IG-010");
  });
});
