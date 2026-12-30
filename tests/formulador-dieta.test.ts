// tests/formulador-dieta.test.ts
/**
 * Contrato de `GET /api/formulador/dieta` y del desempate de etapa (`resolverEtapa`).
 *
 * Lo que se prueba acá es lo que la pantalla necesita poder afirmar: que la ruta rechaza lo que no significa
 * nada, que los precios de compra solo viajan a quien lee finanzas, que los precios salen de la bodega de la
 * granja y no de una tabla fija, y que la etapa confirmada por la granja manda sobre la referencia del libro.
 * Las cifras del embudo de curación (126 → 22 → …) viven en `tests/diet-calculator.test.ts`; aquí se verifican
 * relaciones, para que curar una fila no rompa este contrato.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import crypto from "node:crypto";
import { NextRequest } from "next/server";
import { db, pool } from "@/db";
import { runPendingMigrations } from "@/db/migrate-prod";
import { farms, feedInventory } from "@/db/schema";
import { runWithFarmContext } from "@/db/tenant-context";
import { GET as dietaGET } from "@/app/api/formulador/dieta/route";
import { resolverEtapa, type ResultadoCalculadora } from "@/lib/feeding/diet-calculator";
import type { DuenoDeNumero, FichaCampo } from "@/lib/feeding/ficha-perfil";
import { NUTRITION_STAGES } from "@/lib/configuration/nutrition-master";
import { purgeTestFarm } from "./helpers";

const mockedSessionUser = vi.hoisted(() => ({
  current: null as null | {
    id: string; username: string; name: string; role: string; farmId: string; homeFarmId: string;
  },
}));

// `withApiHandler` toma la sesión de `getSessionUser` y ejecuta el handler bajo `runWithFarmContext`
// (src/lib/api-handler.ts:393), así que una ruta de API solo se prueba cambiando esta sesión simulada.
vi.mock("@/lib/auth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/auth")>();
  return { ...actual, getSessionUser: vi.fn(async () => mockedSessionUser.current) };
});

const granja = crypto.randomUUID();
const ETAPA = NUTRITION_STAGES.find((s) => s.stageKey === "gallina_postura")!;
const QUERY_BASE = "especie=gallina&etapa=gallina_postura&sinReferencia=1";
const DUENOS = new Set<string>(["ficha", "catalogo", "publicado"]);

function sesion(role: string) {
  mockedSessionUser.current = {
    id: "00000000-0000-0000-0000-000000000099", username: `prueba-${role}`, name: "Usuario de prueba",
    role, farmId: granja, homeFarmId: granja,
  };
}

async function consultar(query: string): Promise<Response> {
  return dietaGET(new NextRequest(`http://localhost/api/formulador/dieta?${query}`));
}

/** 200 garantizado: los casos de error se comprueban contra `consultar` directamente. */
async function calcular(query: string): Promise<ResultadoCalculadora> {
  const res = await consultar(query);
  expect(res.status, await res.clone().text()).toBe(200);
  return await res.json() as ResultadoCalculadora;
}

beforeAll(async () => {
  await runPendingMigrations(pool);
  await db.insert(farms).values({ id: granja, slug: `formulador-${granja.slice(0, 8)}`, name: "Granja Formulador Test" });
  sesion("propietario");
}, 180_000);

afterAll(async () => {
  mockedSessionUser.current = null;
  await purgeTestFarm(granja).catch(() => undefined);
});

describe("GET /api/formulador/dieta", () => {
  /**
   * El ancla también corre del lado de la cuenta: si la pantalla autenticada siguiera repartiendo los gramos
   * de la tabla sobre una mezcla con forraje, el formulador y el gancho público darían raciones distintas de un
   * mismo motor. Aquí no hay `sinReferencia` que valga: se compara la ración contra su propia referencia seca.
   */
  it("con alimento de finca, la app reporta el peso corregido y su materia seca", async () => {
    const seca = await calcular(`${QUERY_BASE}&gramos=130&precio=2800&fresco=0`);
    const conFinca = await calcular(`${QUERY_BASE}&gramos=130&precio=2800&fresco=20&finca=400`);

    expect(seca.formulacion.perfil!.frescoPctTalCual).toBe(0);
    expect(seca.consumoDiarioGTalCual).toBe(130);
    expect(seca.consumoDeclaradoGTalCual).toBe(130);
    expect(seca.materiaSecaDiaG).toBeCloseTo(130 * seca.formulacion.perfil!.materiaSecaPct / 100, 3);

    // El forraje entra y se marca, pero el techo de la etapa ya no se satura: las filas que lo llenaban eran la
    // presentación deshidratada de alimentos que ahora tienen una sola línea en el plato (regla 4), y la fresca
    // que gana pesa en agua, no en materia seca. Lo que se exige es que haya forraje propio y que no pase del
    // techo pedido, no que lo toque.
    expect(conFinca.formulacion.perfil!.frescoPctTalCual).toBeGreaterThan(0);
    expect(conFinca.formulacion.perfil!.frescoPctTalCual).toBeLessThanOrEqual(20 + 1e-6);
    expect(conFinca.consumoDeclaradoGTalCual).toBe(130);
    // Se fija el orden de magnitud, no el gramo: el número exacto se mueve con cada curación del maestro
    // (con `drizzle/0072` la compensación subió, porque las filas que rodean al forraje ya no son libres).
    expect(conFinca.consumoDiarioGTalCual).toBeGreaterThan(conFinca.consumoDeclaradoGTalCual);
    expect(conFinca.consumoDiarioGTalCual).toBeLessThan(175);

    const gramos = (conFinca.formulacion.gramosPorAnimal ?? []).reduce((s, g) => s + g.gramosTalCual, 0);
    expect(gramos).toBeCloseTo(conFinca.consumoDiarioGTalCual, 3);
    expect(conFinca.materiaSecaDiaG).toBeCloseTo(
      conFinca.consumoDiarioGTalCual * conFinca.formulacion.perfil!.materiaSecaPct / 100, 3);
    // El agua es lo que crece: la materia seca del día es casi la misma, no más comida. Medido 30-dic con
    // `drizzle/0079`: 2,58 % de diferencia entre la ración seca (`fresco=0`) y la compensada (`fresco=20`). El
    // re-anclaje es energético (`diet-calculator.ts:784-792`) y el plato con forraje es menos denso en energía por
    // kilo de MS, así que llevar la misma energía cuesta algo más de materia seca; el techo de 3 % es justo lo que
    // afirma que la diferencia es agua y no ración.
    expect(conFinca.materiaSecaDiaG! / seca.materiaSecaDiaG!).toBeGreaterThan(0.98);
    expect(conFinca.materiaSecaDiaG! / seca.materiaSecaDiaG!).toBeLessThan(1.03);

    expect(conFinca.ingesta!.texto).toContain(`${conFinca.consumoDiarioGTalCual} g/día`);
    const supuestos = conFinca.formulacion.supuestos.join(" ");
    expect(supuestos).toContain(`${conFinca.consumoDiarioGTalCual} g`);
    // Las dos lecturas del peso tienen que coincidir: la ventana y el texto no pueden calcularse aparte.
    expect(conFinca.ingesta!.dentro).toBe(conFinca.consumoDiarioGTalCual <= ETAPA.dailyIntakeMaxG);
    if (!conFinca.ingesta!.dentro) {
      // Con `finca=400` en CI la mezcla pide 148 g contra una ventana de 105–145: la salida honesta es nombrar el
      // comedero y mandar a bajar el porcentaje. Es condicional porque la cifra exacta se mueve con la curación.
      expect(supuestos).toContain("comedero");
      expect(supuestos).toContain(String(ETAPA.dailyIntakeMaxG));
    }
  });

  it("formula con los datos de la granja y dice de dónde salió cada número", async () => {
    // `fresco=0` porque acá se fija el gramo: el techo se hereda de la etapa (20 % en postura,
    // `diet-calculator.ts:747`), así que la identidad «peso servido = peso declarado» solo significa sobre una
    // mezcla seca. Hoy esta granja saca 0 % de fresco igual sin la bandera (no tiene forraje priced), pero la
    // premisa va escrita para que la prueba no dependa de cuánto forraje cure el catálogo mañana.
    const body = await calcular(`${QUERY_BASE}&gramos=130&precio=2800&fresco=0`);

    expect(body.especie).toBe("gallina");
    expect(body.etapa).toEqual({ stageKey: "gallina_postura", stageLabel: ETAPA.stageLabel, source: ETAPA.source });
    expect(body.consumoDiarioGTalCual).toBe(130);
    // Nada se pierde entre el maestro y la pantalla: toda fila es candidata o está nombrada con su motivo.
    expect(body.descartes.length + body.filasFormulables).toBe(body.filasCandidatas);
    expect(body.filasFormulables).toBeGreaterThan(1);
    for (const d of body.descartes) expect(d.motivo.trim().length, `${d.ig} sin motivo`).toBeGreaterThan(3);

    expect(body.formulacion.estado, `motivo: ${body.formulacion.motivo ?? "—"}`).toBe("optimada");
    const perfil = body.formulacion.perfil!;
    // Los rangos se leen de la etapa, no de constantes del test: cambiar la etapa no vuelve a validar el motor.
    expect(perfil.proteinaDmPct).toBeGreaterThanOrEqual(ETAPA.proteinDmMinPct! - 1e-6);
    expect(perfil.proteinaDmPct).toBeLessThanOrEqual(ETAPA.proteinDmMaxPct! + 1e-6);
    expect(perfil.energiaKcalKgDm).toBeGreaterThanOrEqual(ETAPA.energyKcalKgDmMin! - 1e-6);
    expect(perfil.calcioDmPct).toBeGreaterThanOrEqual(ETAPA.calciumDmMinPct! - 1e-6);
    expect(body.formulacion.restricciones.length).toBeGreaterThan(0);
    // La suma de lo que hay que echar es exactamente la ración pedida.
    const gramos = (body.formulacion.gramosPorAnimal ?? []).reduce((s, g) => s + g.gramosTalCual, 0);
    expect(gramos).toBeCloseTo(130, 3);
    // 130 g confrontados con la ventana de la etapa: la ruta reporta el chequeo, no lo calla.
    expect(body.ingesta!.texto).toContain("130 g/día");

    // `sinReferencia=1` corta la lectura de lotes: la mezcla sale y la conversión se niega con su motivo.
    expect(body.conversion.carne).toBeNull();
    expect(body.conversion.huevo!.estimada).toBeNull();
    expect(body.conversion.huevo!.motivo!.length).toBeGreaterThan(10);

    // LA CONTRATACIÓN DE LA PROCEDENCIA: `procedencia` se arma como `Map` en el motor y viaja como objeto plano,
    // porque `NextResponse.json` se traga un `Map` en `{}` silenciosamente. Si alguien lo devuelve sin
    // `Object.fromEntries`, la pantalla muestra la mezcla sin dueños y nadie se entera: por eso se mide acá, en
    // la respuesta real de la ruta, y no solo en la función pura.
    const procedencia = body.origenes.procedencia;
    expect(Object.keys(procedencia).length).toBe(body.formulacion.lineas.length);
    for (const l of body.formulacion.lineas) {
      const p = procedencia[l.ig];
      expect(p, `la fila servida ${l.ig} no tiene quién responda por sus números`).toBeDefined();
      expect(p.nombre.trim().length, `${l.ig} sin nombre`).toBeGreaterThan(1);
      // Los cuatro nutrientes que abrieron la puerta al LP tienen dueño declarado: un hueco no entra a la mezcla.
      for (const campo of ["dryMatterPct", "crudeProteinDmPct", "energyKcalKgDm", "calciumDmPct"] as const) {
        expect(DUENOS.has(String(p.campos[campo])), `${l.ig} dueño de ${campo} = ${p.campos[campo]}`).toBe(true);
      }
      // Ningún número digitado por el productor sale citado con un documento ajeno.
      for (const [campo, dueno] of Object.entries(p.campos) as [FichaCampo, DuenoDeNumero][]) {
        if (dueno === "ficha") expect(p.citas[campo], `${l.ig} cita robada en ${campo}`).toBeUndefined();
      }
    }
  });

  it("el precio declarado como supuesto queda escrito en la respuesta", async () => {
    const body = await calcular(`${QUERY_BASE}&precio=2800`);
    expect(body.filasConPrecioIndicado).toBeGreaterThan(0);
    expect(body.formulacion.supuestos.join(" ")).toContain("2.800");
    expect(body.formulacion.supuestos.join(" ")).toContain("no una cifra de compra");
  });

  it("los precios de compra no viajan a un rol que no lee finanzas, pero la mezcla sí", async () => {
    sesion("operario");
    const res = await consultar(`${QUERY_BASE}&precio=2800`);
    expect(res.status).toBe(200);
    const texto = await res.text();
    const body = JSON.parse(texto) as ResultadoCalculadora;

    // El redactor (`FINANCE_ONLY_FIELDS` en src/lib/api-handler.ts) borra la clave: no llega en cero ni tachada.
    // `precioKgTalCual` por fila es el precio de compra que usó el motor —lo que la pantalla de mezcla necesita en
    // la app y un operario sin finanzas no tiene por qué leer.
    for (const clave of ["costoKgTalCual", "costoKgMateriaSeca", "costoPorKilogramoMateriaSeca", "precioKgTalCual"]) {
      expect(texto, clave).not.toContain(clave);
    }
    expect("costoKgTalCual" in body.formulacion.perfil!).toBe(false);
    expect("costoPorKilogramoMateriaSeca" in body.formulacion.lineas[0]).toBe(false);
    expect("precioKgTalCual" in body.formulacion.lineas[0]).toBe(false);
    expect("costoKiloProducto" in body.conversion.huevo!).toBe(false);

    // Lo que el operario sí necesita para echar la mezcla sigue intacto.
    expect(body.formulacion.estado).toBe("optimada");
    expect(body.formulacion.lineas[0].participacionTalCualPct).toBeGreaterThan(0);
    expect(body.formulacion.perfil!.energiaKcalKgDm).toBeGreaterThan(0);
    expect(body.ingesta!.texto.length).toBeGreaterThan(10);

    // Mismo query y rol distinto: la diferencia la hace el permiso, no la consulta.
    sesion("propietario");
    const conCostos = await calcular(`${QUERY_BASE}&precio=2800`);
    expect("costoKgTalCual" in conCostos.formulacion.perfil!).toBe(true);
    expect(typeof conCostos.formulacion.perfil!.costoKgTalCual).toBe("number");
    expect("costoPorKilogramoMateriaSeca" in conCostos.formulacion.lineas[0]).toBe(true);
    // Con permiso de finanzas la fila muestra con qué precio se tarificó, que es lo que hace editable el precio
    // por alimento sin tener que adivinar de dónde salió el número.
    expect(typeof conCostos.formulacion.lineas[0].precioKgTalCual).toBe("number");
    // Sin lectura de lotes la clave existe y vale `null`: «no medido» no es lo mismo que «sin permiso».
    expect("costoKiloProducto" in conCostos.conversion.huevo!).toBe(true);
    expect(conCostos.conversion.huevo!.costoKiloProducto).toBeNull();
  });

  it("los precios salen de la bodega de la granja", async () => {
    sesion("propietario");
    const antes = await calcular(QUERY_BASE);
    // Una granja de prueba sin bodega no puede formular: ninguna candidata tiene precio. El LP descarta por
    // precio las que llegaron hasta él, y las reglas de plato (`pool-raciones.ts`) ya apartaron las otras antes
    // de resolver —medido 89 + 16 = 105—. La afirmación que importa es que TODA candidata está nombrada.
    expect(antes.filasConPrecioDeBodega).toBe(0);
    expect(antes.formulacion.excluidas).toHaveLength(antes.filasFormulables);
    const apartadasPorRegla = antes.formulacion.excluidas.filter((e) => e.regla !== undefined);
    expect(apartadasPorRegla.length).toBeGreaterThan(0);
    expect(antes.formulacion.excluidas.filter((e) => e.regla === undefined)
      .every((e) => e.motivo.includes("precio"))).toBe(true);
    expect(antes.formulacion.estado).toBe("sin_candidatos");
    expect(antes.formulacion.motivo).toContain("precio");
    // Se toma una candidata que descartó el solver, no una que apartó una regla de plato: lo que se prueba acá
    // es que el saco le puso precio, y una fila ya retirada por presentación o por etapa no sirve para afirmarlo.
    const elegida = antes.formulacion.excluidas.find((e) => e.regla === undefined)!.ig;

    await runWithFarmContext(granja, async () => {
      const [bodega] = await db.insert(feedInventory).values({
        name: `Bodega formulador ${elegida}`, category: "Concentrado", feedType: "Otro", unit: "kg",
        currentStock: "40", costPerUnit: "3700", standardCatalogId: elegida,
      }).returning({ id: feedInventory.id, farmId: feedInventory.farmId });
      // Así llega un saco hoy a la bodega: la alta guarda lo que la granja digitó (ningún número, en este caso) y
      // el maestro pone el resto al leer la fila.
    });

    const despues = await calcular(QUERY_BASE);
    expect(despues.filasConPrecioDeBodega).toBe(1);
    // El mismo embudo que en la calculadora de la app: con el saco puesto, la fila sembrada sigue sin entrar al
    // plato (le topa otra restricción de etapa), así que lo que se puede afirmar es el cierre —toda candidata
    // está en el plato o nombrada como excluida— y que las reglas de plato apartaron antes de resolver.
    expect(despues.formulacion.excluidas)
      .toHaveLength(despues.filasFormulables - despues.formulacion.lineas.length);
    expect(despues.formulacion.excluidas.filter((e) => e.regla !== undefined).length).toBeGreaterThan(0);
    // Lo que este contrato afirma es que el precio de la bodega destrabó la fila sembrada —no que la fila entre
    // a la mezcla por encima de cualquier otra restricción: si la etapa le topa una métrica que el catálogo no
    // publicó, la fila sigue excluida, y lo que se exige es que la exclusión esté nombrada y no sea de precio.
    const sembrada = despues.formulacion.excluidas.filter((e) => e.ig === elegida);
    expect(sembrada.some((e) => e.motivo.includes("precio")), "tiene precio de bodega y sigue excluida por precio")
      .toBe(false);
    for (const e of sembrada) expect(e.motivo.trim().length, `${e.ig} excluida sin motivo`).toBeGreaterThan(3);
  });

  it.each([
    { caso: "falta la especie", query: "etapa=gallina_postura" },
    { caso: "especie inexistente", query: "especie=dinosaurio" },
    { caso: "etapa que la especie no tiene", query: "especie=gallina&etapa=pollo_engorde" },
    { caso: "gramos no numéricos", query: "especie=gallina&gramos=un-poco" },
    { caso: "gramos fuera de rango", query: "especie=gallina&gramos=9000" },
    { caso: "tope de fresco imposible", query: "especie=gallina&fresco=140" },
    { caso: "precio sin valor", query: "especie=gallina&precio=0" },
    { caso: "fecha mal formada", query: "especie=gallina&fecha=26-12-2026" },
  ])("rechaza con 400: $caso", async ({ query }) => {
    sesion("propietario");
    const res = await consultar(query);
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBeTruthy();
  });

  it("exige sesión y no abre la calculadora al rol de solo consulta", async () => {
    mockedSessionUser.current = null;
    expect((await consultar(`${QUERY_BASE}&precio=2800`)).status).toBe(401);

    // `directivo` queda fuera por dos puertas: `canReadApi` reserva el rol a los agregados de análisis y
    // `getApiPermission` pide `inventory:read`. La página usa el mismo predicado (`canAccessAppRoute`).
    sesion("directivo");
    expect((await consultar(`${QUERY_BASE}&precio=2800`)).status).toBe(403);
  });
});

describe("despensa y opciones del lado de la cuenta", () => {
  it("con disponibles el pool queda abierto y el dueño ve qué no entró y con qué motivo", async () => {
    sesion("propietario");
    const body = await calcular(`${QUERY_BASE}&precio=2800&disponibles=IG-013,IG-045,IG-025,IG-018`);
    // Marcar no restringe el pool: el catálogo completo termina la mezcla y todo el maestro cae en
    // formulables o en descartes (sin la tercera cesta de «fuera de tu lista»).
    expect(body.filasFormulables).toBeGreaterThan(4);
    expect(body.filasCandidatas).toBe(body.filasFormulables + body.descartes.length);
    expect(body).not.toHaveProperty("fueraDeTuLista");
    expect(body).not.toHaveProperty("brechas");
    expect(Array.isArray(body.noEntraron)).toBe(true);
    expect(Array.isArray(body.sugerencias)).toBe(true);
    // IG-045 no tiene nutrientes curados: si el maestro la deja fuera se dice por qué; si no, está en la mezcla.
    if (body.descartes.some((d) => d.ig === "IG-045")) {
      const n = body.noEntraron.find((x) => x.ig === "IG-045");
      expect(n, "marcada y descartada: el dueño debe ver el motivo, no solo el auditorio").toBeDefined();
      expect((n!.motivo ?? "")).toContain("maestro");
    } else {
      expect(body.formulacion.lineas.some((l) => l.ig === "IG-045"), "curada y marcada: debe entrar").toBe(true);
    }
  });

  /**
   * Los dos controles de fila del rediseño, del lado de la cuenta: el precio que el productor escribe para UN
   * alimento y el botón de quitarlo del plato. Viajan por la misma query que la ruta pública y entran al motor por
   * los mismos argumentos, así que lo que se prueba acá es que la ruta de la app no se quede atrás —que es justo
   * como `excluidos` quedó inerte durante un sprint en la pantalla pública.
   */
  it("precios=IG-###:$ tasó esa fila y excluidos la saca del plato", async () => {
    sesion("propietario");
    const antes = await calcular(`${QUERY_BASE}&precio=2800`);
    expect(antes.formulacion.lineas.length, "sin mezcla no hay fila que revaluar").toBeGreaterThan(1);
    // Se escoge una fila tasada al promedio: sobre una con precio de saco el declarado pierde por contrato
    // (probado en `tests/diet-calculator.test.ts`) y acá lo que se prueba es que la ruta lo haga llegar al motor.
    const objetivo = antes.formulacion.lineas.find((l) => l.precioKgTalCual === 2800)?.ig;
    expect(objetivo, "todas las filas servidas traen precio de bodega: no hay dónde probar el precio declarado")
      .toBeTruthy();

    const conPrecio = await calcular(`${QUERY_BASE}&precio=2800&precios=${objetivo}:1900`);
    expect(conPrecio.formulacion.lineas.find((l) => l.ig === objetivo)?.precioKgTalCual).toBe(1900);

    const sinFila = await calcular(`${QUERY_BASE}&precio=2800&excluidos=${objetivo}`);
    expect(sinFila.formulacion.lineas.some((l) => l.ig === objetivo)).toBe(false);
    expect(sinFila.descartes.some((d) => d.ig === objetivo && d.motivo.includes("excluida"))).toBe(true);
  });

  it("las variantes llegan con opciones=1 y el operario no ve precios en ellas", async () => {
    sesion("operario");
    const res = await consultar(`${QUERY_BASE}&precio=2800&disponibles=IG-013,IG-045&opciones=1`);
    expect(res.status).toBe(200);
    const texto = await res.text();
    const body = JSON.parse(texto) as ResultadoCalculadora & { opciones: Array<{ resultado?: unknown }> };
    expect(body.opciones.length).toBeGreaterThan(0);
    // Las claves de costo de cualquier variante quedan rojadas con el mismo redactor de siempre.
    for (const clave of ["costoKgTalCual", "costoKgMateriaSeca", "costoPorKilogramoMateriaSeca", "precioKgTalCual"]) {
      expect(texto, clave).not.toContain(clave);
    }
    sesion("propietario");
  });

  it("sin el flag de opciones la mezcla principal viaja sin la capa de variantes", async () => {
    sesion("propietario");
    const body = await calcular(`${QUERY_BASE}&precio=2800`);
    expect((body as { opciones?: unknown[] }).opciones).toEqual([]);
  });
});

describe("la etapa que usa la calculadora", () => {
  it("toma la referencia del libro cuando la granja no confirmó nada", () => {
    const etapa = resolverEtapa("gallina", "gallina_postura", {});
    expect(etapa?.source).not.toBe("Configuración de la granja");
    expect(etapa?.dailyIntakeMinG).toBe(ETAPA.dailyIntakeMinG);
  });

  it("cede a la configuración de la granja solo si está toda confirmada", () => {
    const campos = [
      "dailyIntakeMinG", "dailyIntakeMaxG", "proteinDmMinPct", "proteinDmMaxPct", "energyKcalKgDmMin",
      "energyKcalKgDmMax", "calciumDmMinPct", "calciumDmMaxPct", "availablePhosphorusDmMinPct",
      "fiberDmMinPct", "fiberDmMaxPct", "freshShareMaxPct",
    ] as const;
    const confirmados: Record<string, string> = {};
    for (const campo of campos) {
      const valor = ETAPA[campo];
      if (valor !== undefined) confirmados[`nutrition.gallina_postura.${campo}`] = String(Number(valor) + 1);
    }
    const etapa = resolverEtapa("gallina", "gallina_postura", confirmados);
    expect(etapa?.source).toBe("Configuración de la granja");
    expect(etapa?.dailyIntakeMinG).toBe(ETAPA.dailyIntakeMinG! + 1);

    // Media confirmación no mezcla el piso de la granja con el techo del libro: sigue la referencia.
    delete confirmados["nutrition.gallina_postura.calciumDmMinPct"];
    const parcial = resolverEtapa("gallina", "gallina_postura", confirmados);
    expect(parcial?.source).not.toBe("Configuración de la granja");
    expect(parcial?.calciumDmMinPct).toBe(ETAPA.calciumDmMinPct);
  });

  it("dice null si la etapa no existe para la especie, en vez de caer en la primera disponible", () => {
    expect(resolverEtapa("gallina", "pollo_engorde", {})).toBeNull();
    expect(resolverEtapa("gallina", undefined, {})?.species).toBe("gallina");
  });
});
