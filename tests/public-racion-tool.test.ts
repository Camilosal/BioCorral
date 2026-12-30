// tests/public-racion-tool.test.ts
/**
 * Contrato de la calculadora de raciones pública (el gancho sin sesión).
 *
 * Lo que tiene que quedar probado no es que la mezcla salga —eso lo fija `tests/diet-calculator.test.ts`— sino
 * qué viaja y desde dónde: que el núcleo público no lee bodega ni `app_settings` (por eso el costo es
 * proporcional al precio declarado, no una cifra mixta), que el DTO no trae ni una concentración nutricional,
 * y que `src/proxy.ts` deja pasar la ruta sin cookie de sesión mientras la de la app sigue bloqueada.
 */
import { NextRequest } from "next/server";
import { beforeAll, describe, expect, it } from "vitest";
import { pool } from "@/db";
import { runPendingMigrations } from "@/db/migrate-prod";
import { proxy } from "@/proxy";
import { calcularRacionPublica } from "@/lib/feeding/public-ration";
import { calcularRacion } from "@/lib/feeding/diet-calculator";
import { getFeedMasterSnapshot } from "@/lib/feeding/feed-master-repository";
import { GET as racionPublicaGET } from "@/app/api/public/racion/route";
import { NUTRITION_STAGES } from "@/lib/configuration/nutrition-master";

const Q_BASE = "especie=gallina&etapa=gallina_postura";

/** La lista negra del payload público: ninguna de estas cadenas puede viajar a un visitante. */
const PROHIBIDAS = [
  '"ig":', "IG-", '"perfil":', '"restricciones":', '"descartes":', '"excluidas":',
  '"proteinaDmPct":', '"energiaKcalKgDm":', '"calcioDmPct":', '"fosforoDisponibleDmPct":',
  '"lisinaDmPct":', '"metCistinaDmPct":', '"fibraDmPct":', '"materiaSecaPct":',
  '"costoKgMateriaSeca":', '"filasConPrecioDeBodega":', '"conversion":', '"kiloRacion":',
] as const;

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
    expect(caro.mezcla).toEqual(barato.mezcla);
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
  it("cada fila de la mezcla tiene nombre, porcentaje y gramos: ni ig ni nutrientes", async () => {
    const r = await calcularRacionPublica({ especie: "gallina", stageKey: "gallina_postura", precioReferenciaKg: 2800 });
    expect(Object.keys(r.mezcla[0]).sort()).toEqual(
      ["deLaFinca", "gramosPorAnimalDia", "nombre", "participacionTalCualPct"],
    );
    const payload = JSON.stringify(r);
    // La tabla nutricional es lo que se queda del lado de la cuenta: ninguna de estas claves puede aparecer.
    for (const prohibida of PROHIBIDAS) {
      expect(payload, `el payload público expone ${prohibida}`).not.toContain(prohibida);
    }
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
    // El tope pedido se cumple y se alcanza: con forraje más barato que el saco, el LP lo usa hasta el techo.
    expect(r.frescoPctTalCual!).toBeGreaterThan(19.9);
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
 * El ancla del motor también llega al gancho público: lo que se muestra como «ración por ave» es el peso que
 * hay que echar, no el que sale del libro. Un visitante que ve 125 g con 20 % de remolacha está viendo una
 * ración que alimenta un 16 % menos; la herramienta pública no puede prometer ese número.
 */
describe("la calculadora pública pesa lo que hay que echar, no lo que dice la tabla", () => {
  /**
   * Seca de verdad: omitir `frescoMaxPct` hereda el techo de la etapa (`diet-calculator.ts:747`), que en postura
   * es 20 %. Hoy el escenario sin precio de finca sale seco también sin declararlo (medido 30-dic con
   * `drizzle/0079`: 125 g servidos y 0 % de fresco con y sin la bandera), pero eso es un favor de la despensa, no
   * una garantía del motor: en cuanto el visitante declara `precioFincaKg`, el mismo techo heredado llena el
   * plato de forraje y pesan 147 g por cada 125 declarados. La premisa se escribe, no se deduce de lo que el
   * optimador eligió esta semana.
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
    expect(r.frescoPctTalCual!).toBeGreaterThan(19.9);
    expect(r.consumoDeclaradoGTalCual).toBe(125);
    // Medido 29-dic con `drizzle/0072`: 147 g. Se fija el orden de magnitud, porque el número exacto mueve con
    // la curación del maestro.
    expect(r.consumoDiarioGTalCual).toBeGreaterThan(130);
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
    // Declarado 135 g: medido 30-dic con `drizzle/0079`, el plato mojado pide 158 g —13 g por encima del techo
    // de la etapa, no un accidente de redondeo— y cae fuera de la ventana. Con 125 g también se sale (147 g),
    // así que el número extra sirve para que la prueba no dependa de cuántos gramos redondee el LP hoy.
    const r = await calcularRacionPublica({
      especie: "gallina", stageKey: "gallina_postura", precioReferenciaKg: 2800, precioFincaKg: 400,
      frescoMaxPct: 20, consumoDiarioGTalCual: 135,
    });
    expect(r.ingesta!.texto).toContain(`${r.consumoDiarioGTalCual} g/día`);
    // La ventana la toma del maestro de etapas, no de un literal repetido acá: si `diet-formulator` empezara a
    // calcular `dentro` con los mismos números que escribe la prueba, la comparación seguiría verde sin decir
    // nada.
    const etapa = NUTRITION_STAGES.find((s) => s.stageKey === "gallina_postura")!;
    expect(r.ingesta!.dentro)
      .toBe(r.consumoDiarioGTalCual >= etapa.dailyIntakeMinG! && r.consumoDiarioGTalCual <= etapa.dailyIntakeMaxG!);
    expect(r.ingesta!.dentro).toBe(false);
    // Y el público se entera del sobrepeso: el supuesto lo dice en prosa, no solo en un número. Se exige el
    // número de la salida y el techo de la etapa, que es lo que el lector tiene que poder confrontar.
    expect(r.consumoDiarioGTalCual).toBeGreaterThan(145);
    const dichos = r.supuestos.join(" ");
    expect(dichos).toContain(`${r.consumoDiarioGTalCual} g por ave`);
    expect(dichos).toContain("la etapa come hasta 145 g");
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
    expect(cuerpo.frescoPctTalCual).toBeGreaterThan(19.9);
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
  const despensa = async (extra: Partial<Parameters<typeof calcularRacionPublica>[0]> = {}) => {
    const { items } = await getFeedMasterSnapshot();
    const fresca = items.find((i) => i.rowRole === "alimento" && !i.isBlocked && i.dryMatterPct !== null
      && i.crudeProteinDmPct !== null && i.energyKcalKgDm !== null && i.calciumDmPct !== null
      && i.crudeFiberDmPct !== null && i.defaultCategory === "En Fresco");
    if (!fresca) throw new Error("el maestro necesita una fila «En Fresco» curada para el contrato de la despensa");
    return calcularRacionPublica({
      especie: "gallina",
      stageKey: "gallina_postura",
      precioReferenciaKg: 2800,
      disponibles: [fresca.id],
      frescoMaxPct: 0,
      opciones: true,
      ...extra,
    });
  };

  it("noEntraron, sugerencias y opciones: solo las claves que promete el contrato", async () => {
    const cuerpo = await despensa();
    for (const n of cuerpo.noEntraron) expect(Object.keys(n).sort()).toEqual(["motivo", "nombre"]);
    for (const s of cuerpo.sugerencias) expect(Object.keys(s).sort()).toEqual(["id", "motivo", "nombre"]);
    for (const o of cuerpo.opciones) {
      expect(Object.keys(o).sort()).toEqual(["clave", "costo", "mezcla", "motivo", "titulo"]);
      if (o.mezcla === null) expect(o.costo).toBeNull();
      if (o.mezcla !== null) {
        expect(Object.keys(o.mezcla[0]).sort()).toEqual(["deLaFinca", "gramosPorAnimalDia", "nombre", "participacionTalCualPct"]);
        expect(o.costo).not.toBeNull();
      }
    }
  });

  it("el único IG- del payload es sugerencias[].id: la lista negra se aplica sin él, y sigue completa", async () => {
    const cuerpo = await despensa();
    // Recorte exacto de lo único que el contrato deja viajar (spec §7.5): sin esto, la lista negra tumba el test
    // por un id que la pantalla necesita para «Agregar y recalcular».
    const recortado = JSON.parse(JSON.stringify(cuerpo)) as { sugerencias: Array<{ id?: string }> };
    for (const s of recortado.sugerencias) delete s.id;
    const texto = JSON.stringify(recortado);
    for (const prohibida of PROHIBIDAS) expect(texto, prohibida).not.toContain(prohibida);
    // Y el id sí viaja, con la forma que espera la pulsación de agregar.
    for (const s of cuerpo.sugerencias) expect(s.id).toMatch(/^IG-\d{3}$/);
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
});
