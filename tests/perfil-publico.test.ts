// tests/perfil-publico.test.ts
/**
 * El perfil de la mezcla también en el gancho público (decisión de producto, 2026-12-30).
 *
 * Lo que se publica es lo que SALIÓ de la mezcla del visitante —«tu mezcla quedó en 19,50 % de proteína»—, no lo
 * que vale cada alimento ni la ventana que la etapa exige: eso es lo que pertenece a la cuenta y sigue vetado.
 * Por eso este archivo prueba dos cosas que se tocan: que las cifras agregadas viajan (con claves de lectura, no
 * de columna) y que el diagnóstico sigue sin viajar. Un pin sin la segunda mitad sería un contrato a medias.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { calcularRacionPublica } from "@/lib/feeding/public-ration";
import { getFeedMasterSnapshot } from "@/lib/feeding/feed-master-repository";

const panelSource = readFileSync("src/app/recursos/herramientas/calculadora-de-raciones/PanelResultado.tsx", "utf8");
const racionSource = readFileSync("src/app/recursos/herramientas/calculadora-de-raciones/RacionCalculator.tsx", "utf8");
const appSource = readFileSync("src/app/(app)/formulador/_components/FormuladorRacionClient.tsx", "utf8");
const perfilSource = readFileSync("src/components/racion/PerfilMezcla.tsx", "utf8");

/** Las ocho cifras agregadas del motor, dichas en claves de lectura: ninguna es un nombre de columna. */
const CLAVES_PERFIL = [
  "calcioPct", "energiaKcalKg", "fibraPct", "fosforoDisponiblePct",
  "lisinaPct", "metCistinaPct", "proteinaPct", "secosPct",
];

describe("el perfil de la mezcla llega al visitante", () => {
  it("viaja con las ocho cifras cuando la mezcla cerró", async () => {
    const r = await calcularRacionPublica({ especie: "gallina", stageKey: "gallina_postura", precioReferenciaKg: 2800 });
    expect(r.estado, `motivo: ${r.motivo ?? "—"}`).toBe("optimada");
    expect(Object.keys(r.perfil ?? {}).sort()).toEqual(CLAVES_PERFIL);
    // Proteína y energía son las dos cifras que el productor usa para decidir si el plato se sostiene: tienen que
    // venir en rango creíble, no nulas ni ceros. El resto puede ser `null` cuando el maestro no tiene el dato.
    expect(r.perfil!.proteinaPct).toBeGreaterThan(10);
    expect(r.perfil!.energiaKcalKg).toBeGreaterThan(1500);
    expect(r.perfil!.secosPct).toBeGreaterThan(50);
  });

  /**
   * Sin solución no hay perfil que afirmar: `perfil` nulo es la misma promesa que `costo` nulo, y si alguna vez
   * el motor devolviera un perfil sobre una mezcla que no cerró, la tarjeta imprimiría cifras de una respuesta que
   * no existe.
   */
  it("sin mezcla no hay perfil, y el viaje del perfil es idéntico al del costo", async () => {
    const { items } = await getFeedMasterSnapshot();
    // Fila «En Fresco» curada (los mismos cinco campos que exige `tests/public-racion-tool.test.ts`): con una sola
    // fila de forraje y el tope de fresco en cero no queda nada que pueda entrar al plato.
    const fresca = items.find((i) => i.rowRole === "alimento" && !i.isBlocked && i.dryMatterPct !== null
      && i.crudeProteinDmPct !== null && i.energyKcalKgDm !== null && i.calciumDmPct !== null
      && i.crudeFiberDmPct !== null && i.defaultCategory === "En Fresco");
    expect(fresca, "el maestro necesita una fila «En Fresco» curada para forzar el no cierre").toBeTruthy();
    const r = await calcularRacionPublica({
      especie: "gallina",
      stageKey: "gallina_postura",
      precioReferenciaKg: 2800,
      disponibles: [fresca!.id],
      frescoMaxPct: 0,
    });
    expect(r.estado).not.toBe("optimada");
    expect(r.perfil).toBeNull();
    expect(r.costo).toBeNull();
  });

  /**
   * El agua de la que habla la tarjeta de origen ya viajaba (`frescoPctTalCual` arriba, `materiaSecaDiaG` para el
   * «g/ave/día»): duplicarlas dentro de `perfil` serían dos fuentes para la misma afirmación.
   */
  it("lo que ya viaja suelto no se repite dentro del perfil", async () => {
    const r = await calcularRacionPublica({ especie: "gallina", stageKey: "gallina_postura", precioReferenciaKg: 2800 });
    expect(Object.keys(r.perfil ?? {})).not.toContain("frescoPctTalCual");
    expect(Object.keys(r.perfil ?? {})).not.toContain("costoKgTalCual");
  });

  /** Lo que se queda del lado de la cuenta: las ventanas de la etapa y el desglose por nutriente exigido. */
  it("la comparación contra la etapa sigue sin viajar ni aparecer en la pública", async () => {
    const r = await calcularRacionPublica({ especie: "gallina", stageKey: "gallina_postura", precioReferenciaKg: 2800 });
    const texto = JSON.stringify(r);
    for (const prohibida of ['"restricciones"', '"brechas"', '"min"', '"max"', '"costoKgMateriaSeca"']) {
      expect(texto, prohibida).not.toContain(prohibida);
    }
    expect(racionSource + panelSource).not.toContain("Comparación contra la etapa");
  });
});

describe("la espina comparte también el perfil", () => {
  it("las dos pantallas usan el mismo componente y ninguna conserva uno propio", () => {
    expect(perfilSource).toContain("export function PerfilMezcla");
    // Dos densidades: la franja de chips de la pública y la grilla que la cuenta ya tenía.
    expect(perfilSource).toContain('"chips"');
    expect(perfilSource).toContain('"grilla"');
    expect(panelSource).toContain("<PerfilMezcla");
    expect(appSource).toContain("<PerfilMezcla");
    // La copia local del formulador se fue: si volviera, las dos pantallas volverían a divergir.
    expect(appSource).not.toContain("function PerfilRacion");
  });

  it("la pública no esconde el perfil tras un disclosure y no habla en nombre del maestro", () => {
    // La columna del resultado se lee de arriba abajo: el perfil es una fila de chips, no un `<details>` más.
    expect(panelSource).not.toMatch(/<details|<summary/);
    // Y no se arma su propio formateador: las cifras salen de `numeros-es-co` como en el resto de la espina.
    expect(perfilSource).toContain('from "@/lib/numeros-es-co"');
    expect(perfilSource).not.toContain("Intl.NumberFormat");
  });
});
