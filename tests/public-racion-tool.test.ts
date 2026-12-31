// tests/public-racion-tool.test.ts
/**
 * Contrato de la calculadora de raciones pública (el gancho sin sesión).
 *
 * Lo que tiene que quedar probado no es que la mezcla salga —eso lo fija `tests/diet-calculator.test.ts`— sino
 * qué viaja y desde dónde: que el núcleo público no lee bodega ni `app_settings` (por eso el costo es
 * proporcional al precio declarado, no una cifra mixta), que el DTO no trae la tabla nutricional por alimento ni
 * las ventanas que exige la etapa, y que `src/proxy.ts` deja pasar la ruta sin cookie de sesión mientras la de la
 * app sigue bloqueada.
 */
import { NextRequest } from "next/server";
import { beforeAll, describe, expect, it } from "vitest";
import { pool } from "@/db";
import { runPendingMigrations } from "@/db/migrate-prod";
import { proxy } from "@/proxy";
import { calcularRacionPublica } from "@/lib/feeding/public-ration";
import { calcularRacion } from "@/lib/feeding/diet-calculator";
import { getFeedMasterSnapshot } from "@/lib/feeding/feed-master-repository";
import { MAXIMO_ALIMENTOS_POR_MEZCLA } from "@/lib/feeding/pool-raciones";
import { GET as racionPublicaGET } from "@/app/api/public/racion/route";
import { NUTRITION_STAGES } from "@/lib/configuration/nutrition-master";

const Q_BASE = "especie=gallina&etapa=gallina_postura";

/**
 * La lista negra del payload público: ninguna de estas cadenas puede viajar a un visitante.
 *
 * `perfil` se salió de la lista el 2026-12-30 por decisión de producto: lo que sale ahora es el perfil AGREGADO de
 * la mezcla del visitante, en claves de lectura (`proteinaPct`, `secosPct`), no las concentraciones por alimento ni
 * los rangos de la etapa. Las claves de columna siguen prohibidas —si alguien inyecta el objeto del motor entero,
 * este pin lo prende— y `restricciones`/`brechas` son lo que sigue comprando una cuenta.
 */
const PROHIBIDAS = [
  '"ig":', "IG-", '"restricciones":', '"descartes":', '"excluidas":',
  '"proteinaDmPct":', '"energiaKcalKgDm":', '"calcioDmPct":', '"fosforoDisponibleDmPct":',
  '"lisinaDmPct":', '"metCistinaDmPct":', '"fibraDmPct":', '"materiaSecaPct":',
  '"costoKgMateriaSeca":', '"filasConPrecioDeBodega":', '"conversion":', '"kiloRacion":',
] as const;

/**
 * La forma de una fila de mezcla —la misma para la mezcla principal y para cada variante, porque las proyecta la
 * misma función—. Las cuatro claves del puente (`frescoKgPorKgTalCual`, `nombreFresco`, `requiereProceso`,
 * `camposEstimados`) son lo que le permite a la pantalla decir «esto corresponde a 230 g verdes» y «este número
 * es un préstamo de la hermana de familia» sin volver a preguntar al motor. Ninguna lleva una concentración:
 * el factor compara materia seca contra materia seca de una familia que ya es pública, y `camposEstimados`
 * nombra el campo, no el valor.
 */
const CLAVES_FILA = [
  "camposEstimados", "deLaFinca", "frescoKgPorKgTalCual", "gramosPorAnimalDia", "id", "nombre", "nombreFresco",
  "participacionTalCualPct", "precioKgAplicado", "requiereProceso",
] as const;

/**
 * El payload como texto, sin las ids que el contrato sí publica (`mezcla[].id`, `noEntraron[].id`,
 * `sugerencias[].id` y las de las variantes). Se exceptúan por una razón medida: `/api/public/alimentos` ya entrega esos códigos al picker, así
 * que la fila de la mezcla no divulga nada nuevo y la pantalla los necesita para «Quitar» y para devolver un
 * quitado desde «Mis alimentos». La lista negra se aplica sobre el resto del cuerpo, que es donde vive lo que
 * pertenece a la cuenta.
 */
const sinIds = (cuerpo: unknown): string => JSON.stringify(cuerpo, (clave, v) => (clave === "id" ? undefined : v));

/** Fila «En Fresco» curada: sirve para armar el candado (obligada dentro con el fresco topado en 0). */
async function idFresca(): Promise<string> {
  const { items } = await getFeedMasterSnapshot();
  const fresca = items.find((i) => i.rowRole === "alimento" && !i.isBlocked && i.dryMatterPct !== null
    && i.crudeProteinDmPct !== null && i.energyKcalKgDm !== null && i.calciumDmPct !== null
    && i.crudeFiberDmPct !== null && i.defaultCategory === "En Fresco");
  if (!fresca) throw new Error("el maestro necesita una fila «En Fresco» curada para el contrato de la despensa");
  return fresca.id;
}

beforeAll(async () => {
  await runPendingMigrations(pool);
}, 180_000);

async function consultar(query: string): Promise<Response> {
  return racionPublicaGET(new NextRequest(`http://localhost/api/public/racion?${query}`));
}

describe("el núcleo público formula sin tocar la granja", () => {
  it("llega a «optimada» con el maestro curado y el precio del visitante", async () => {
    const r = await calcularRacionPublica({ especie: "gallina", stageKey: "gallina_postura", precioReferenciaKg: 2800 });
    expect(r.estado, `motivo: ${r.motivo ?? "—"}`).toBe("optimada");
    expect(r.mezcla.length).toBeGreaterThan(1);
    expect(r.mezcla.reduce((s, l) => s + l.participacionTalCualPct, 0)).toBeCloseTo(100, 4);
    expect(r.mezcla.reduce((s, l) => s + l.gramosPorAnimalDia, 0)).toBeCloseTo(r.consumoDiarioGTalCual, 3);
    expect(r.costo!.kilo).toBeGreaterThan(0);
    expect(r.costo!.animalDia).toBeGreaterThan(0);
    // Las dos cifras salen del mismo precio por kilo: el kilo contra la ración diaria expresada en gramos.
    expect(r.costo!.kilo / r.costo!.animalDia).toBeCloseTo(1000 / r.consumoDiarioGTalCual, 6);
  });

  it("el costo escala exactamente con el precio declarado: ninguna mezcla salió de una bodega", async () => {
    // Con `feed_inventory` en el camino, dos filas de CI tienen precio real y la razón ya no sería 2.
    const barato = await calcularRacionPublica({ especie: "gallina", stageKey: "gallina_postura", precioReferenciaKg: 1000 });
    const caro = await calcularRacionPublica({ especie: "gallina", stageKey: "gallina_postura", precioReferenciaKg: 2000 });
    // La columna de precio aplicado escala con lo declarado y sí cambia, así que se compara el plato sin ella: lo
    // que este contrato afirma es que el dinero no movió ni una gramo de participación.
    const plato = (m: typeof caro.mezcla) => m.map(({ precioKgAplicado: _omitido, ...l }) => l);
    expect(plato(caro.mezcla)).toEqual(plato(barato.mezcla));
    expect(caro.mezcla[0].precioKgAplicado / barato.mezcla[0].precioKgAplicado).toBeCloseTo(2, 9);
    expect(caro.costo!.kilo / barato.costo!.kilo).toBeCloseTo(2, 9);
    expect(caro.costo!.animalDia / barato.costo!.animalDia).toBeCloseTo(2, 9);
  });

  it("declara el supuesto del precio único, para que la mezcla no se lea como precio de tu región", async () => {
    const r = await calcularRacionPublica({ especie: "gallina", stageKey: "gallina_postura", precioReferenciaKg: 2800 });
    const supuestos = r.supuestos.join(" ");
    expect(supuestos).toContain("precio único");
    expect(supuestos).toContain("2.800");
    expect(supuestos).toContain("no una cifra de compra");
  });

  it("con `fuentes` inyectadas la bodega no participa y la etapa sigue siendo la del libro", async () => {
    const inyectada = await calcularRacion({
      especie: "gallina", stageKey: "gallina_postura", sinReferencia: true, precioReferenciaKg: 2800,
      fuentes: { valoresConfirmados: {}, despensa: [] },
    });
    // En CI dos filas candidatas sí tienen precio de bodega; si la inyección no llegara, este número sería 2.
    expect(inyectada.filasConPrecioDeBodega).toBe(0);
    expect(inyectada.etapa?.source).not.toBe("Configuración de la granja");
    const leida = await calcularRacion({ especie: "gallina", stageKey: "gallina_postura", sinReferencia: true });
    expect(leida.filasConPrecioDeBodega).toBeGreaterThan(0);
  });
});

describe("qué viaja en el resultado público", () => {
  it("cada fila tiene id, nombre, porcentaje, gramos, precio y su puente en fresco: ni ig ni nutrientes", async () => {
    const r = await calcularRacionPublica({ especie: "gallina", stageKey: "gallina_postura", precioReferenciaKg: 2800 });
    expect(Object.keys(r.mezcla[0]).sort()).toEqual([...CLAVES_FILA]);
    // La id viaja con la forma que esperan los controles de fila; `ig` —la clave interna del motor— sigue sin viajar.
    for (const l of r.mezcla) expect(l.id).toMatch(/^IG-\d{3}$/);
    const payload = sinIds(r);
    // La tabla nutricional es lo que se queda del lado de la cuenta: ninguna de estas claves puede aparecer.
    for (const prohibida of PROHIBIDAS) {
      expect(payload, `el payload público expone ${prohibida}`).not.toContain(prohibida);
    }
  });

  /**
   * El precio por fila es la única cifra del motor que el público ve componente por componente, así que tiene que
   * ser exactamente la que usó la optimización. Sin bodega inyectada no hay de dónde saquear un precio ajeno: las
   * tres fuentes posibles son las que el visitante declaró, y eso es lo que este pin convierte en garantía.
   */
  it("el precio publicado por fila es el que usó el motor, y sin despensa solo puede ser el del visitante", async () => {
    const r = await calcularRacionPublica({
      especie: "gallina", stageKey: "gallina_postura", precioReferenciaKg: 2800, precioFincaKg: 400, frescoMaxPct: 20,
    });
    expect(r.mezcla.length).toBeGreaterThan(1);
    for (const l of r.mezcla) expect(l.precioKgAplicado, l.nombre).toBe(l.deLaFinca ? 400 : 2800);
  });

  it("solo afirma un costo si la mezcla existe", async () => {
    const r = await calcularRacionPublica({ especie: "gallina", stageKey: "gallina_postura", precioReferenciaKg: 2800 });
    // Invariante del mapeo: `costo` se deriva de `perfil`, así que ausencia de mezcla nunca puede dejar un precio.
    expect(r.costo === null).toBe(r.estado !== "optimada");
    expect(["optimada", "infeasible", "sin_candidatos"]).toContain(r.estado);
  });

  /**
   * Lo que el gancho público necesita poder decir: cuánto de la mezcla sale de la finca. No es un nutriente, es
   * una decisión de manejo, y es la razón por la que un productor deja de leer una calculadora de sacos. Se fija
   * contra las mismas filas que viaja en la mezcla —no contra un número paralelo— para que no pueda desalinearse.
   */
  it("dice cuánta participación de la mezcla es de la finca, sumando lo que marca por fila", async () => {
    const r = await calcularRacionPublica({ especie: "gallina", stageKey: "gallina_postura", precioReferenciaKg: 2800 });
    expect(r.estado).toBe("optimada");
    expect(typeof r.frescoPctTalCual).toBe("number");
    const porFilas = r.mezcla.reduce((s, l) => s + (l.deLaFinca ? l.participacionTalCualPct : 0), 0);
    expect(Math.abs(r.frescoPctTalCual! - porFilas), "el total no cuadra con las filas marcadas").toBeLessThan(0.05);
    // Al menos una fila marcada si el total afirma algo, y ninguna marcada si el total es 0.
    expect(r.mezcla.some((l) => l.deLaFinca)).toBe((r.frescoPctTalCual ?? 0) > 0);
  });

  it("obedece el tope de fresco que pidió el visitante y lo devuelve en la respuesta", async () => {
    const r = await calcularRacionPublica({
      especie: "gallina", stageKey: "gallina_postura", precioReferenciaKg: 2800, frescoMaxPct: 5,
    });
    expect(r.frescoMaxPct).toBe(5);
    // El tope es una restricción del LP: si se cumple, se puede afirmar; si no hay mezcla, no se finge un 0 %.
    expect(r.frescoPctTalCual === null ? r.estado !== "optimada" : r.frescoPctTalCual <= 5 + 1e-6).toBe(true);
  });

  it("sin tope declarado no inventa uno: la participación libre sigue siendo un número", async () => {
    const r = await calcularRacionPublica({ especie: "gallina", stageKey: "gallina_postura", precioReferenciaKg: 2800 });
    expect(r.frescoMaxPct).toBeNull();
    expect(r.frescoPctTalCual).not.toBeNull();
    expect(r.frescoPctTalCual!).toBeGreaterThanOrEqual(0);
    expect(r.frescoPctTalCual!).toBeLessThanOrEqual(100);
  });
});

/**
 * Lo que la tanda de energía compró para el gancho público: que el forraje curado pueda entrar en la mezcla.
 *
 * Con un solo precio por kilo la participación de la finca sale 0 % y es matemáticamente correcto —un kilo de
 * hoja al 20 % de MS cuesta cinco veces más por kilo de materia seca que un concentrado, y el LP minimiza por
 * MS—, pero un visitante que lee «0 % de tu finca» cierra la pestaña. El input `finca` es lo que falta para que
 * la herramienta sirva: declara cuánto vale producir lo que uno cría, y ahí las filas curadas se usan.
 */
describe("declarar lo que uno cría cambia la mezcla", () => {
  it("con precio de finca el forraje entra y se marca fila por fila", async () => {
    const r = await calcularRacionPublica({
      especie: "gallina", stageKey: "gallina_postura", precioReferenciaKg: 2800, precioFincaKg: 400, frescoMaxPct: 20,
    });
    expect(r.estado, `motivo: ${r.motivo ?? "—"}`).toBe("optimada");
    expect(r.precioFincaKg).toBe(400);
    expect(r.mezcla.some((l) => l.deLaFinca)).toBe(true);
    // El tope pedido se respeta; lo que ya NO se afirma es que se toque. Las filas que llenaban el 20 % eran la
    // presentación deshidratada de alimentos que hoy tienen una sola línea en el plato (regla de presentación,
    // `pool-raciones.ts`), y contra el precio de finca la versión verde de esa misma materia seca cuesta más por
    // kilo seco de lo que rinde: el LP se detiene antes del techo y la pantalla muestra la conversión en fresco.
    expect(r.frescoPctTalCual!).toBeGreaterThan(0);
    expect(r.frescoPctTalCual!).toBeLessThanOrEqual(20 + 1e-6);
    const porFilas = r.mezcla.reduce((s, l) => s + (l.deLaFinca ? l.participacionTalCualPct : 0), 0);
    expect(Math.abs(r.frescoPctTalCual! - porFilas)).toBeLessThan(0.05);
  });

  it("sin precio de finca la participación sigue siendo honesta, no inflada", async () => {
    const r = await calcularRacionPublica({ especie: "gallina", stageKey: "gallina_postura", precioReferenciaKg: 2800 });
    expect(r.precioFincaKg).toBeNull();
    // El DTO no puede afirmar deLaFinca en una fila y 0 % en el total: las dos lecturas salen del mismo criterio.
    const marcadas = r.mezcla.filter((l) => l.deLaFinca).length;
    expect(marcadas === 0).toBe((r.frescoPctTalCual ?? 0) === 0);
  });

  it("valorar barato lo propio no puede encarecer la mezcla: es un mínimo, no un capricho", async () => {
    const unico = await calcularRacionPublica({ especie: "gallina", stageKey: "gallina_postura", precioReferenciaKg: 2800 });
    const finca = await calcularRacionPublica({
      especie: "gallina", stageKey: "gallina_postura", precioReferenciaKg: 2800, precioFincaKg: 400,
    });
    // Agregué una opción más barata al espacio factible: el óptimo nuevo no puede costar más que el viejo.
    expect(finca.costo!.kilo).toBeLessThan(unico.costo!.kilo);
  });

  it("el supuesto dice los dos precios y por qué el forraje entra o sale", async () => {
    const r = await calcularRacionPublica({
      especie: "gallina", stageKey: "gallina_postura", precioReferenciaKg: 2800, precioFincaKg: 400,
    });
    const supuestos = r.supuestos.join(" ");
    expect(supuestos).toContain("2.800");
    expect(supuestos).toContain("400");
    expect(supuestos).toContain("materia seca");
    expect(supuestos).toContain("no una cifra de compra");
  });
});

/**
 * La tercera tarjeta de la pantalla: cuánta plata se queda produciendo y cuánta hay que llevar al pueblo. No se
 * arma sumando números en el navegador —eso duplicaría la tarificación del motor, que ya decide el precio por
 * fila, el de finca y el de referencia—: sale de la parte del costo por kilo de materia seca que aporta cada
 * origen, de modo que las dos mitades cuadran con `costo.animalDia` por construcción y no por redondeo.
 */
describe("el costo dividido entre lo propio y lo comprado", () => {
  it("las dos mitades suman exactamente lo que cuesta el ave al día", async () => {
    const r = await calcularRacionPublica({
      especie: "gallina", stageKey: "gallina_postura", precioReferenciaKg: 2800, precioFincaKg: 400, frescoMaxPct: 20,
    });
    expect(r.estado, `motivo: ${r.motivo ?? "—"}`).toBe("optimada");
    expect(Object.keys(r.costoPorOrigen!).sort()).toEqual(["compradoDia", "fincaDia"]);
    expect(r.costoPorOrigen!.fincaDia).toBeGreaterThan(0);
    expect(r.costoPorOrigen!.compradoDia).toBeGreaterThan(0);
    // Cuadran con el total redondeado a pesos —no con el total exacto—: es el número que la tarjeta imprime, y
    // la mitad comprada se deriva como `total − lo tuyo` justamente para que la suma no se descuadre al mostrarla.
    expect(r.costoPorOrigen!.fincaDia + r.costoPorOrigen!.compradoDia).toBe(Math.round(r.costo!.animalDia));
  });

  /**
   * La tarjeta del lote y del mes multiplica la cuota del motor, no un cociente reconstruido de las mitades
   * redondeadas: dividir `fincaDia / animalDia` acumula el redondeo y el mes deja de cuadrar con la tarjeta de
   * al lado. Esta es la cifra que consume `resumenRebano`. La cuota mide ORIGEN (criado acá, seco o fresco).
   */
  it("la cuota del costo de finca viene del motor y concuerda con el reparto del día", async () => {
    const r = await calcularRacionPublica({
      especie: "gallina", stageKey: "gallina_postura", precioReferenciaKg: 2800, precioFincaKg: 400, frescoMaxPct: 20,
    });
    expect(typeof r.cuotaFincaCosto).toBe("number");
    expect(r.cuotaFincaCosto!).toBeGreaterThan(0);
    expect(r.cuotaFincaCosto!).toBeLessThan(1);
    // El día repartido a pesos es la misma cuota aplicada al costo: si difieren, las dos tarjetas mintieran juntas.
    expect(Math.round(r.costo!.animalDia * r.cuotaFincaCosto!)).toBe(r.costoPorOrigen!.fincaDia);
  });

  it("sin forraje en el plato, el 100 % del costo es de compra y la clave no se omite", async () => {
    const r = await calcularRacionPublica({
      especie: "gallina", stageKey: "gallina_postura", precioReferenciaKg: 2800, frescoMaxPct: 0,
    });
    expect(r.mezcla.some((l) => l.deLaFinca)).toBe(false);
    expect(r.costoPorOrigen!.fincaDia).toBe(0);
    expect(r.costoPorOrigen!.compradoDia).toBe(Math.round(r.costo!.animalDia));
  });

  /**
   * Lo que la tarjeta tiene que decir con honestidad: el forraje es ligero y barato por kilo de materia seca, así
   * que pesa mucho en la mezcla y poco en la plata. Si el día de mañana el porcentaje de costo superara al de
   * peso con `finca` más barato que la referencia, algo se tarificó al revés.
   */
  it("la mitad de peso no es la mitad de la plata: el forraje pesa más de lo que cuesta", async () => {
    const r = await calcularRacionPublica({
      especie: "gallina", stageKey: "gallina_postura", precioReferenciaKg: 2800, precioFincaKg: 400, frescoMaxPct: 20,
    });
    expect(r.frescoPctTalCual!).toBeGreaterThan(0);
    expect(r.costoPorOrigen!.fincaDia / r.costo!.animalDia).toBeLessThan(r.frescoPctTalCual! / 100);
  });

  it("sin mezcla no se afirma un origen: la clave va en null, no en dos ceros", async () => {
    const r = await calcularRacionPublica({
      especie: "gallina", stageKey: "gallina_postura", precioReferenciaKg: 2800, frescoMaxPct: 0,
      disponibles: [await idFresca()],
    });
    expect(r.estado).not.toBe("optimada");
    expect(r.costo).toBeNull();
    expect(r.costoPorOrigen).toBeNull();
    expect(r.cuotaFincaCosto).toBeNull();
  });
});

/**
 * El precio por alimento es lo que separa una calculadora de mercado de una simulación de la propia granja: el
 * maíz del pueblo y el de la tienda de la esquina no cuestan igual, y el optimador decide con esa diferencia. Se
 * fija el efecto, no el mecanismo: la fila sale con el precio escrito, la mezcla se mueve o se encarece, y el
 * bloque de supuestos deja de afirmar el precio único que ya no usó.
 */
describe("el precio escrito por alimento entra al optimizador", () => {
  const sinPrecios = () => calcularRacionPublica({
    especie: "gallina", stageKey: "gallina_postura", precioReferenciaKg: 2800,
  });

  it("la fila declarada se publica con su precio y el resto conserva el promedio", async () => {
    const objetivo = (await sinPrecios()).mezcla[0].id;
    const r = await calcularRacionPublica({
      especie: "gallina", stageKey: "gallina_postura", precioReferenciaKg: 2800,
      precioKgPorId: new Map([[objetivo, 1900]]),
    });
    expect(r.mezcla.find((l) => l.id === objetivo)?.precioKgAplicado, `${objetivo} no quedó a $1.900`).toBe(1900);
    for (const l of r.mezcla) {
      if (l.id !== objetivo) expect(l.precioKgAplicado, `${l.nombre} no quedó al promedio`).toBe(2800);
    }
  });

  it("los supuestos dejan de afirmar un precio único y dicen cuáles eran tuyos", async () => {
    const objetivo = (await sinPrecios()).mezcla[0].id;
    const r = await calcularRacionPublica({
      especie: "gallina", stageKey: "gallina_postura", precioReferenciaKg: 2800,
      precioKgPorId: new Map([[objetivo, 1900]]),
    });
    const dichos = r.supuestos.join(" ");
    expect(dichos, "la pantalla sigue afirmando un precio único").not.toContain("precio único");
    expect(dichos).toContain("1.900");
    expect(dichos).toContain("2.800");
  });

  /**
   * Con un solo promedio, el kilo de cualquier mezcla cuesta ese promedio: comparar costos entre dos corridas no
   * prueba que el precio por fila haya entrado al LP. Lo que sí prueba es el plato —un forraje tasado barato
   * entra, y al entrar abarata el kilo porque el motor minimise por materia seca—.
   */
  it("abaratar un forraje que hoy no entra lo mete en el plato y abarata la mezcla", async () => {
    const fresca = await idFresca();
    const unico = await sinPrecios();
    expect(unico.mezcla.some((l) => l.id === fresca), "el forraje ya entraba al promedio: el caso no prueba nada")
      .toBe(false);
    const r = await calcularRacionPublica({
      especie: "gallina", stageKey: "gallina_postura", precioReferenciaKg: 2800, frescoMaxPct: 20,
      precioKgPorId: new Map([[fresca, 300]]),
    });
    const servida = r.mezcla.find((l) => l.id === fresca);
    expect(servida, "tasado a $300/kg el forraje sigue fuera de la mezcla").toBeDefined();
    expect(servida!.precioKgAplicado).toBe(300);
    expect(r.costo!.kilo).toBeLessThan(unico.costo!.kilo);
  });

  it("quitar un alimento lo saca del plato y el resto sigue cerrando", async () => {
    const unico = await sinPrecios();
    const objetivo = unico.mezcla[0].id;
    const sin = await calcularRacionPublica({
      especie: "gallina", stageKey: "gallina_postura", precioReferenciaKg: 2800, excluidos: [objetivo],
    });
    expect(sin.mezcla.some((l) => l.id === objetivo)).toBe(false);
    expect(sin.estado, `motivo: ${sin.motivo ?? "—"}`).toBe("optimada");
    // Sacar una opción del espacio factible nunca abarata el óptimo. Se compara con margen porque el simplex
    // acumula ruido de 1e-12 en el objetivo y, con un solo promedio, un sustituto cuesta exactamente lo mismo.
    expect(sin.costo!.kilo).toBeGreaterThanOrEqual(unico.costo!.kilo - 1e-6);
    // El hueco se llena con lo que estaba fuera: medido, al sacar «Soya entera tostada» entran trigo, arroz
    // partido, torta de girasol, salvado de trigo y lombriz roja fresca. Con el techo de 10 filas la cuenta ya no
    // se conserva —sacar una fila barata permite reponerla con dos más baratas aún (30-dic: 9 → 10)—, así que lo
    // afirmable es que el plato sigue cerrado, que entró algo nuevo y que respeta el techo.
    expect(sin.mezcla.length).toBeLessThanOrEqual(MAXIMO_ALIMENTOS_POR_MEZCLA);
    expect(sin.mezcla.filter((l) => !unico.mezcla.some((u) => u.id === l.id)).length).toBeGreaterThan(0);
  });
});

/**
 * El ancla del motor también llega al gancho público: lo que se muestra como «ración por ave» es el peso que
 * hay que echar, no el que sale del libro. Un visitante que ve 125 g con 20 % de remolacha está viendo una
 * ración que alimenta un 16 % menos; la herramienta pública no puede prometer ese número.
 */
describe("la calculadora pública pesa lo que hay que echar, no lo que dice la tabla", () => {
  /**
   * Seca de verdad: omitir `frescoMaxPct` hereda el techo de la etapa (`diet-calculator.ts`), que en postura es
   * 20 %. El escenario sin precio de finca sale seco también sin declararlo (medido 30-dic con `drizzle/0082`:
   * 125 g servidos y 0 % de fresco con y sin la bandera), pero eso es un favor de la despensa, no una garantía
   * del motor: en cuanto el visitante declara `precioFincaKg` el mismo techo heredado deja entrar forraje y la
   * ración servida pesa más que la declarada (127 g por 125 declarados). La premisa se escribe, no se deduce de
   * lo que el optimador eligió esta semana.
   */
  const seca = () => calcularRacionPublica({
    especie: "gallina", stageKey: "gallina_postura", precioReferenciaKg: 2800, frescoMaxPct: 0,
  });
  const conAgua = () => calcularRacionPublica({
    especie: "gallina", stageKey: "gallina_postura", precioReferenciaKg: 2800, precioFincaKg: 400, frescoMaxPct: 20,
  });

  it("sin forraje en la mezcla, lo declarado y lo que se echa son el mismo número", async () => {
    const r = await seca();
    expect(r.frescoPctTalCual).toBe(0);
    expect(r.consumoDiarioGTalCual).toBe(r.consumoDeclaradoGTalCual);
    expect(r.mezcla.reduce((s, l) => s + l.gramosPorAnimalDia, 0)).toBeCloseTo(r.consumoDiarioGTalCual, 3);
  });

  it("con forraje, la ración publicada pesa más y la tabla reparte ese peso", async () => {
    const r = await conAgua();
    expect(r.frescoPctTalCual!).toBeGreaterThan(0);
    expect(r.consumoDeclaradoGTalCual).toBe(125);
    // Medido 30-dic con `drizzle/0082` y una sola presentación por alimento: 127 g. El agua que entra ya no es la
    // del plato lleno hasta el techo, así que se fija la invariante (pesa más que lo declarado) y el orden de
    // magnitud, no el gramo.
    expect(r.consumoDiarioGTalCual).toBeGreaterThan(r.consumoDeclaradoGTalCual);
    expect(r.consumoDiarioGTalCual).toBeLessThan(175);
    expect(r.mezcla.reduce((s, l) => s + l.gramosPorAnimalDia, 0)).toBeCloseTo(r.consumoDiarioGTalCual, 3);
  });

  /**
   * El desglose seco/húmedo es lo que le dice al productor cuántos kilos tiene que cortar de verdad. Viaja la
   * materia seca de la ración completa, no por fila: el cociente por fila revelaría el %MS de cada ingrediente,
   * que es exactamente la columna que pertenece a la cuenta.
   */
  it("dice cuántos de los gramos servidos son materia seca, sin delatar el %MS de cada fila", async () => {
    const r = await conAgua();
    expect(r.materiaSecaDiaG!).toBeGreaterThan(0);
    expect(r.materiaSecaDiaG!).toBeLessThan(r.consumoDiarioGTalCual);
    // Coherencia con el perfil: los gramos secos por fila suman el total declarado como seco.
    const secoPorFilas = r.mezcla.reduce((s, l) => s + l.gramosPorAnimalDia, 0);
    expect(secoPorFilas).toBeCloseTo(r.consumoDiarioGTalCual, 3);

    const sinAgua = await seca();
    // El agua entra del forraje, no de la compensación: la ración seca conserva casi la misma materia seca.
    // Medido 30-dic con `drizzle/0079` y la ración seca forzadamente sin fresco: 117,65 g contra 114,70 g, 2,66 %.
    // El re-anclaje es energético (`diet-calculator.ts:784-792`), y el plato con forraje es menos denso en energía
    // por kilo de MS que el seco, así que llevar la misma energía cuesta algo más de materia seca. El margen de
    // 3 % sigue siendo el que afirma la garantía: lo que crece es agua.
    expect(r.materiaSecaDiaG! / sinAgua.materiaSecaDiaG!).toBeGreaterThan(0.98);
    expect(r.materiaSecaDiaG! / sinAgua.materiaSecaDiaG!).toBeLessThan(1.03);
  });

  it("la ventana de la etapa se confronta con los gramos que hay que echar", async () => {
    // La ventana la toma del maestro de etapas, no de un literal repetido acá: si `diet-formulator` empezara a
    // calcular `dentro` con los mismos números que escribe la prueba, la comparación seguiría verde sin decir
    // nada. Declarar exactamente el techo de la etapa es lo que fuerza el caso: el plato mojado siempre pasa de
    // ese techo porque el forraje añade agua sin añadir apetito. Medido 30-dic: 145 g declarados sirven 147 g.
    const etapa = NUTRITION_STAGES.find((s) => s.stageKey === "gallina_postura")!;
    const techo = etapa.dailyIntakeMaxG!;
    const r = await calcularRacionPublica({
      especie: "gallina", stageKey: "gallina_postura", precioReferenciaKg: 2800, precioFincaKg: 400,
      frescoMaxPct: 20, consumoDiarioGTalCual: techo,
    });
    expect(r.ingesta!.texto).toContain(`${r.consumoDiarioGTalCual} g/día`);
    expect(r.ingesta!.dentro)
      .toBe(r.consumoDiarioGTalCual >= etapa.dailyIntakeMinG! && r.consumoDiarioGTalCual <= techo);
    expect(r.ingesta!.dentro).toBe(false);
    // Y el público se entera del sobrepeso: el supuesto lo dice en prosa, no solo en un número. Se exige el
    // número de la salida y el techo de la etapa, que es lo que el lector tiene que poder confrontar.
    expect(r.consumoDiarioGTalCual).toBeGreaterThan(techo);
    const dichos = r.supuestos.join(" ");
    expect(dichos).toContain(`${r.consumoDiarioGTalCual} g por ave`);
    expect(dichos).toContain(`la etapa come hasta ${techo} g`);
  });
});

describe("GET /api/public/racion", () => {
  it("responde sin cookie de sesión y sin guardar nada", async () => {
    const res = await consultar(`${Q_BASE}&gramos=125&precio=2800`);
    expect(res.status, await res.clone().text()).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const cuerpo = await res.json();
    expect(cuerpo.costo.kilo).toBeGreaterThan(0);
    expect(cuerpo.mezcla.length).toBeGreaterThan(1);
  });

  it("rechaza una especie que no es formulable", async () => {
    const res = await consultar("especie=iguana&precio=2800");
    expect(res.status).toBe(400);
    expect((await res.json()).error).toContain("iguana");
  });

  it("nombre las etapas válidas cuando la etapa no existe para la especie", async () => {
    const res = await consultar("especie=gallina&etapa=pollo_engorde&precio=2800");
    expect(res.status).toBe(400);
    expect((await res.json()).error).toContain("gallina_postura");
  });

  it("rechaza un precio de finca en cero y explica que cero significa «sin dato»", async () => {
    const res = await consultar(`${Q_BASE}&precio=2800&finca=0`);
    expect(res.status).toBe(400);
    const cuerpo = await res.json();
    expect(cuerpo.error).toContain("sin precio registrado");
  });

  it("acepta el precio de finca por query y lo devuelve en la respuesta", async () => {
    const res = await consultar(`${Q_BASE}&gramos=125&precio=2800&finca=400&fresco=20`);
    expect(res.status, await res.clone().text()).toBe(200);
    const cuerpo = await res.json();
    expect(cuerpo.precioFincaKg).toBe(400);
    expect(cuerpo.frescoMaxPct).toBe(20);
    // El techo de 20 % es una garantía, no una meta: con una sola presentación por alimento el LP ya no llena
    // el cupo de fresco, así que se comprueba que entra algo y que respeta el tope declarado.
    expect(cuerpo.frescoPctTalCual).toBeGreaterThan(0);
    expect(cuerpo.frescoPctTalCual).toBeLessThanOrEqual(20);
  });

  it("exige el precio declarado: sin él no hay costo que afirmar", async () => {
    const res = await consultar(Q_BASE);
    expect(res.status).toBe(400);
    expect((await res.json()).error).toContain("precio");
  });

  it("rechaza un precio fuera de rango y unos gramos que no son número", async () => {
    expect((await consultar(`${Q_BASE}&precio=9999999`)).status).toBe(400);
    expect((await consultar(`${Q_BASE}&precio=2800&gramos=abc`)).status).toBe(400);
  });
});

describe("el proxy deja pasar la calculadora pública", () => {
  it("sin sesión: la ruta pública continúa y la de la app responde 401", async () => {
    const publica = await proxy(new NextRequest("http://localhost/api/public/racion?especie=gallina&precio=2800"));
    expect(publica.headers.get("x-middleware-next")).toBe("1");

    const privada = await proxy(new NextRequest("http://localhost/api/formulador/dieta?especie=gallina"));
    expect(privada.status).toBe(401);
  });
});

/**
 * La despensa viaja recortada al público. El contrato se fija sobre el DTO de `calcularRacionPublica`; el paso
 * de `disponibles`/`estacionales`/`opciones` por la query y la validación de ids contra el maestro son el
 * contrato de la ruta, probado aparte («la ruta pública lee la despensa desde la query»).
 */
describe("la despensa viaja recortada al público", () => {
  /**
   * Un candado imposible: una fila «En Fresco» obligada dentro con el fresco topado en cero. Así el payload
   * trae bloqueo, motivo y remedios (con su id), que es lo que este contrato recorta para el visitante.
   */
  const despensa = async (extra: Partial<Parameters<typeof calcularRacionPublica>[0]> = {}) => calcularRacionPublica({
    especie: "gallina",
    stageKey: "gallina_postura",
    precioReferenciaKg: 2800,
    disponibles: [await idFresca()],
    frescoMaxPct: 0,
    opciones: true,
    ...extra,
  });

  it("noEntraron, sugerencias y opciones: solo las claves que promete el contrato", async () => {
    const cuerpo = await despensa();
    // `noEntraron` trae `id` desde el 2026-12-30: el botón «Quitar de mi lista» se aplica sobre la fila que el
    // motor nombró. Sin la longitud afirmada, el bucle no prueba nada cuando el candado no deja filas.
    expect(cuerpo.noEntraron.length, "sin filas no hay contrato de claves que probar").toBeGreaterThan(0);
    for (const n of cuerpo.noEntraron) expect(Object.keys(n).sort()).toEqual(["id", "motivo", "nombre"]);
    for (const s of cuerpo.sugerencias) expect(Object.keys(s).sort()).toEqual(["id", "motivo", "nombre"]);
    for (const o of cuerpo.opciones) {
      // `id` y `aplicar` viajaron el 2026-12-31 con «Usar esta mezcla»: `id` separa los planes B (todos comparten
      // `clave` y la fila quitada), y `aplicar` son las tres listas con las que el motor calculó la tarjeta, que es
      // lo que el formulario escribe al aplicarla. Son ids de alimento, que ya viajan en `mezcla` y `sugerencias`.
      expect(Object.keys(o).sort()).toEqual(["aplicar", "clave", "costo", "id", "mezcla", "motivo", "titulo"]);
      expect(Object.keys(o.aplicar).sort()).toEqual(["disponibles", "estacionales", "excluidos"]);
      expect(o.aplicar.disponibles === null || Array.isArray(o.aplicar.disponibles), "`null` = maestro abierto")
        .toBe(true);
      expect(Array.isArray(o.aplicar.estacionales)).toBe(true);
      expect(Array.isArray(o.aplicar.excluidos)).toBe(true);
      if (o.mezcla === null) expect(o.costo).toBeNull();
      if (o.mezcla !== null) {
        expect(Object.keys(o.mezcla[0]).sort()).toEqual([...CLAVES_FILA]);
        expect(o.costo).not.toBeNull();
      }
    }
    // La variante se recorta con la MISMA forma que la mezcla principal: si alguna clave viajara distinta, el
    // panel de opciones pintaría un hueco en vez de una fila.
    const conMezcla = cuerpo.opciones.filter((o) => o.mezcla !== null);
    expect(conMezcla.length, "ninguna variante armó mezcla: no se está probando la proyección").toBeGreaterThan(0);
  });

  it("las únicas IG- del payload son las ids: la lista negra se aplica sobre el resto, y sigue completa", async () => {
    const cuerpo = await despensa();
    // Recorte exacto de lo único que el contrato deja viajar (spec §7.5): sin esto, la lista negra tumba el test
    // por unos ids que la pantalla necesita para «Agregar y recalcular» y «Quitar de la mezcla».
    const texto = sinIds(cuerpo);
    for (const prohibida of PROHIBIDAS) expect(texto, prohibida).not.toContain(prohibida);
    // Y las ids sí viajan, con la forma que espera la pulsación.
    for (const s of cuerpo.sugerencias) expect(s.id).toMatch(/^IG-\d{3}$/);
    for (const n of cuerpo.noEntraron) expect(n.id).toMatch(/^IG-\d{3}$/);
    for (const l of cuerpo.mezcla) expect(l.id).toMatch(/^IG-\d{3}$/);
  });

  it("el motivo de no-cierre con despensa nombra la salida de un toque, sin cifras ni nombres", async () => {
    const cuerpo = await despensa();
    expect(cuerpo.estado).not.toBe("optimada");
    expect(cuerpo.motivo).toBeTruthy();
    // Sin cifras ni nombres de productos: los nombres solo viajan en noEntraron[].nombre / sugerencias[].nombre.
    expect(cuerpo.motivo).not.toMatch(/\d/);
    expect(cuerpo.motivo).toContain("marcaste");
    expect(cuerpo.motivo).toContain("a veces");
    const remedio = cuerpo.sugerencias.find((s) => s.motivo.includes("a veces"));
    expect(remedio, "la salida de un toque debe nombrarse en las sugerencias").toBeDefined();
    expect(cuerpo.motivo).not.toContain(remedio!.nombre);
  });

  it("fueraDeTuLista y brechas no viajan: son cifras de la cuenta", async () => {
    const texto = JSON.stringify(await despensa());
    expect(texto).not.toContain("fueraDeTuLista");
    expect(texto).not.toContain('"brechas"');
    expect(texto).not.toContain("rangoEtapa");
    expect(texto).not.toContain("alcanzable");
  });
});

describe("la ruta pública lee la despensa desde la query", () => {
  /**
   * Una despensa que cierra de verdad: las filas de la mezcla que el motor arma sin restricción, con las MISMAS
   * fuentes vacías que usa el visitante. Los ids fijos no sirven —IG-045 es papa cocida, sin calcio— y la resta
   * tampoco: marcar TODAS las filas del óptimo no cierra porque el piso de inclusión de «Todos entran» exige un
   * 5 % al carbonato de calcio, que la mezcla libre usa al 0,43 %, y el calcio revienta su techo (medido
   * 29-dic, `tests/diet-options.test.ts` documenta el mismo efecto). Se quitan las filas que el motor prueba
   * como culpables y se comprueba después que sin ellas la mezcla cierra, que es lo que la ruta pública necesita
   * para devolver las variantes plan B.
   */
  async function despensaQueCierra(): Promise<string> {
    const fuentes = { valoresConfirmados: {}, despensa: [] as const };
    const marcar = (ids: string[]) => calcularRacion({
      especie: "gallina", stageKey: "gallina_postura", precioReferenciaKg: 2800,
      sinReferencia: true, fuentes, disponibles: ids,
    });
    const libre = await calcularRacion({
      especie: "gallina", stageKey: "gallina_postura", precioReferenciaKg: 2800, sinReferencia: true, fuentes,
    });
    expect(libre.formulacion.estado, `motivo: ${libre.formulacion.motivo ?? "—"}`).toBe("optimada");
    const todas = libre.formulacion.lineas.map((l) => l.ig);
    const culpables = new Set((await marcar(todas)).sugerencias.map((s) => s.ig));
    const ids = todas.filter((id) => !culpables.has(id));
    const cierre = await marcar(ids);
    expect(cierre.formulacion.estado, `los culpables del motor no explican el bloqueo: ${cierre.formulacion.motivo ?? "—"}`)
      .toBe("optimada");
    return ids.join(",");
  }

  it("400 con un id que no es del maestro y 200 con una lista válida", async () => {
    const res = await consultar("especie=gallina&etapa=gallina_postura&precio=2800&disponibles=IG-999");
    expect(res.status).toBe(400);
    expect((await res.json()).error).toContain("IG-999");

    const ok = await consultar("especie=gallina&etapa=gallina_postura&precio=2800&disponibles=IG-013,IG-045");
    expect(ok.status).toBe(200);
    const cuerpo = await ok.json();
    expect(Array.isArray(cuerpo.noEntraron)).toBe(true);
    expect(Array.isArray(cuerpo.sugerencias)).toBe(true);
  });

  it("opciones=1 trae las variantes y sin el flag no se calculan", async () => {
    const ids = await despensaQueCierra();
    const con = await consultar(`especie=gallina&etapa=gallina_postura&precio=2800&disponibles=${ids}&opciones=1`);
    expect(((await con.json()).opciones ?? []).length).toBeGreaterThanOrEqual(2);
    const sin = await consultar(`especie=gallina&etapa=gallina_postura&precio=2800&disponibles=${ids}`);
    expect((await sin.json()).opciones).toEqual([]);
  });

  /**
   * El estado de arranque de la calculadora: catálogo abierto, sin `disponibles`. Si ahí `opciones` viene vacío,
   * el botón «Ver mezclas alternativas» no hace nada visible y la mejora de «quedarse con una alternativa» muere
   * justo donde llega todo el mundo.
   */
  it("con el catálogo abierto también hay alternativas, una por fila de la mezcla", async () => {
    const res = await consultar("especie=gallina&etapa=gallina_postura&precio=2800&opciones=1");
    expect(res.status).toBe(200);
    const cuerpo = await res.json();
    expect(cuerpo.estado).toBe("optimada");
    const filas = (cuerpo.mezcla ?? []).map((m: { id: string }) => m.id);
    expect(filas.length).toBeGreaterThan(1);
    expect((cuerpo.opciones ?? []).length).toBe(filas.length);
    for (const o of cuerpo.opciones) {
      expect(o.aplicar.disponibles).toBeNull();
      expect(o.id).toBe(`plan_b:${o.aplicar.excluidos[o.aplicar.excluidos.length - 1]}`);
    }
  });

  /**
   * Los dos parámetros nuevos viajan por query porque la pantalla los arma a partir de lo que el productor digita
   * fila por fila. Se prueba la ruta y no solo el núcleo: un `precios` mal formado que llegara al motor no cambiaría
   * nada en silencio, y la pantalla afirmaría un costo calculado con un precio que nadie aplicó.
   */
  it("precios=IG-###:$ llega a la fila y excluidos la saca", async () => {
    const objetivo = (await calcularRacionPublica({
      especie: "gallina", stageKey: "gallina_postura", precioReferenciaKg: 2800,
    })).mezcla[0].id;

    const conPrecio = await consultar(`${Q_BASE}&precio=2800&precios=${objetivo}:1900`);
    expect(conPrecio.status, await conPrecio.clone().text()).toBe(200);
    const filas = (await conPrecio.json()).mezcla as Array<{ id: string; precioKgAplicado: number }>;
    expect(filas.find((l) => l.id === objetivo)?.precioKgAplicado).toBe(1900);

    const excluida = await consultar(`${Q_BASE}&precio=2800&excluidos=${objetivo}`);
    expect(excluida.status, await excluida.clone().text()).toBe(200);
    const sinFila = (await excluida.json()).mezcla as Array<{ id: string }>;
    expect(sinFila.some((l) => l.id === objetivo)).toBe(false);
  });

  it("rechaza un precio sin su valor y una exclusión que no es un código", async () => {
    const sinValor = await consultar(`${Q_BASE}&precio=2800&precios=IG-013`);
    expect(sinValor.status).toBe(400);
    expect((await sinValor.json()).error).toContain("IG-013");

    expect((await consultar(`${Q_BASE}&precio=2800&excluidos=maiz`)).status).toBe(400);
    expect((await consultar(`${Q_BASE}&precio=2800&precios=IG-999:1900`)).status).toBe(400);
  });
});
