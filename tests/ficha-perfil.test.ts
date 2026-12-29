/**
 * Contrato del resolutor ficha → maestro (`src/lib/feeding/ficha-perfil.ts`), 28-dic-2026.
 *
 * Por qué existe: el formulador leía nutrientes SOLO de `feed_master_items` y precio de `feed_inventory`, de
 * modo que los números del saco del productor —que están cargados en su ficha desde hace semanas— nunca
 * llegaban a la mezcla. Medido en la BD local: 27 candidatas y `infeasible` con el catálogo, 36 candidatas y
 * mezcla `optimada` al consumir las fichas.
 *
 * El defecto que este archivo tiene que impedir no es la duplicación (esa es de esquema y se resuelve aparte),
 * es la ESCALA de la proteína. `feed_inventory.crude_protein_pct` está documentada «en base fresca» y los datos
 * reales vienen mezclados: la batata (1,65 con %MS 30) está en fresco y reproduce exacto el 5,5 del maestro; el
 * maíz (8,80) y los concentrados (17,50) están en MS; y las larvas BSF (37,69 con %MS 91,7) están en fresco.
 * Adivinar mal cambia la mezcla y el costo un 44 % ($1.274 → $1.837 por kilo de MS). Así que la escala no es un
 * detalle de implementación: es un dato declarado, con una regla por defecto explícita y verificada abajo.
 */
import { describe, expect, it } from "vitest";
import {
  CAMPOS_DE_FICHA, escalaPorDefecto, fusionarPerfil,
  type PerfilFicha, type PerfilNumerico,
} from "@/lib/feeding/ficha-perfil";

function ficha(parte: Partial<PerfilFicha> = {}): PerfilFicha {
  return {
    ig: "IG-001", nombre: "Concentrado Postura (20+ sem)",
    dryMatterPct: 89, crudeProteinPct: 17.5, energyKcalKgDm: 3050, calciumDmPct: 3.5,
    availablePhosphorusDmPct: 0.7, crudeFiberDmPct: 5, lysineDigDmPct: 0.78, metCysDigDmPct: 0.62,
    ...parte,
  };
}

function maestro(parte: Partial<PerfilNumerico> = {}): PerfilNumerico {
  return {
    dryMatterPct: 90, crudeProteinDmPct: 16.67, energyKcalKgDm: 3056, calciumDmPct: 3.61,
    availablePhosphorusDmPct: 0.28, crudeFiberDmPct: null, lysineDigDmPct: 0.75, metCysDigDmPct: 0.6,
    ...parte,
  };
}

describe("la escala de la proteína es una regla declarada", () => {
  /**
   * Los cuatro casos son mediciones de `feed_inventory` en la BD local, no ejemplos inventados: 89 de
   * concentrado, 91,7 de larvas, 30 de batata, 26 de alfalfa. Las dos filas secas están digitadas en base MS y
   * las dos húmedas en base fresca; el umbral 80 es lo que separa los dos grupos sin tocar un solo valor.
   */
  it("asume base MS en alimento seco y base fresca en forraje o raíz", () => {
    expect(escalaPorDefecto(89)).toBe("ms");       // concentrados e IG-001..IG-126
    expect(escalaPorDefecto(91.7)).toBe("ms");     // IG-007 larvas BSF
    expect(escalaPorDefecto(80)).toBe("ms");       // frontera de la regla
    expect(escalaPorDefecto(30)).toBe("fresco");   // IG-039 batata
    expect(escalaPorDefecto(26)).toBe("fresco");   // IG-058 forraje oreado
  });

  it("no asume una conversión cuando la ficha no tiene %MS: sin divisor no hay escala", () => {
    expect(escalaPorDefecto(null)).toBe("ms");
  });
});

describe("fusionarPerfil", () => {
  it("la ficha manda: el número del saco eclipsa al catálogo y queda marcado como ficha", () => {
    const { perfil, origen } = fusionarPerfil(maestro(), ficha());
    expect(perfil.crudeProteinDmPct).toBe(17.5);
    expect(perfil.energyKcalKgDm).toBe(3050);
    expect(origen.crudeProteinDmPct).toBe("ficha");
    expect(origen.energyKcalKgDm).toBe("ficha");
  });

  /**
   * El caso que justifica el módulo: una ficha en base fresca tiene que entrar al LP en la misma escala que el
   * resto de la dieta, o el optimador compara proteína de saco con requerimiento de materia seca. Reproducido
   * contra IG-039: 1,65 % en fresco ÷ 0,30 = 5,50, que es exactamente el valor curado del maestro.
   */
  it("convierte a materia seca con el %MS de la propia ficha, nunca con el del maestro", () => {
    const { perfil } = fusionarPerfil(
      maestro({ crudeProteinDmPct: 5.5, dryMatterPct: 19.9 }),
      ficha({ dryMatterPct: 30, crudeProteinPct: 1.65 }),
    );
    expect(perfil.dryMatterPct).toBe(30);
    expect(perfil.crudeProteinDmPct).toBe(5.5);
  });

  it("deja el %MS en tal cual: es el divisor de todo lo demás, no un nutriente más", () => {
    const { perfil, origen } = fusionarPerfil(maestro(), ficha({ dryMatterPct: 88.5 }));
    expect(perfil.dryMatterPct).toBe(88.5);
    expect(origen.dryMatterPct).toBe("ficha");
  });

  /**
   * Un hueco de la ficha no borra lo que el catálogo ya afirma: si el productor no digitó fósforo, la mezcla
   * sigue usando el valor curado y la pantalla dice de dónde salió cada número.
   */
  it("un dato que la ficha no tiene conserva el del maestro y se marca como maestro", () => {
    const { perfil, origen } = fusionarPerfil(maestro(), ficha({ availablePhosphorusDmPct: null }));
    expect(perfil.availablePhosphorusDmPct).toBe(0.28);
    expect(origen.availablePhosphorusDmPct).toBe("maestro");
  });

  /**
   * Cero es un dato, no un hueco: la caliza (IG-115) declara proteína 0,00 con %MS 99 y energía 0. Descartar
   * los ceros convertiría un mineral en «sin dato» y el LP lo trataría como desconocido.
   */
  it("trata el cero como valor afirmado y solo el null como ausencia", () => {
    const { perfil, origen } = fusionarPerfil(
      maestro({ crudeProteinDmPct: 12, energyKcalKgDm: 2000 }),
      ficha({ dryMatterPct: 99, crudeProteinPct: 0, energyKcalKgDm: 0 }),
    );
    expect(perfil.crudeProteinDmPct).toBe(0);
    expect(perfil.energyKcalKgDm).toBe(0);
    expect(origen.crudeProteinDmPct).toBe("ficha");
  });

  it("nunca escribe un cero donde el origen dice que no hay número", () => {
    // El defecto clásico del ensamblador: `?? 0` en un nutriente. Convierte un hueco en una afirmación de
    // «cero proteína» y el LP optimiza sobre una mentira en vez de excluir la fila.
    const { perfil } = fusionarPerfil(maestro({ crudeFiberDmPct: null }), ficha({ crudeFiberDmPct: null }));
    expect(perfil.crudeFiberDmPct).toBeNull();
  });

  it("rechaza un número ilegible en vez de colarlo como NaN", () => {
    // `decimal` llega como string y una ficha editada a mano puede traer texto: NaN viaja silencioso por el
    // LP hasta producir una mezcla sin sentido.
    const { perfil, origen } = fusionarPerfil(maestro(), { ...ficha(), crudeProteinPct: Number("abc") });
    expect(perfil.crudeProteinDmPct).toBe(16.67);
    expect(origen.crudeProteinDmPct).toBe("maestro");
  });

  it("redondea con la regla canónica del catálogo", () => {
    const { perfil } = fusionarPerfil(maestro(), ficha({ dryMatterPct: 30, crudeProteinPct: 1.645 }));
    expect(perfil.crudeProteinDmPct).toBe(5.48); // 1,645 ÷ 0,30 = 5,4833 → round2
  });

  it("cubre los ocho nutrientes que la ficha guarda y ninguno más", () => {
    expect([...CAMPOS_DE_FICHA].sort()).toEqual([
      "availablePhosphorusDmPct", "calciumDmPct", "crudeFiberDmPct", "crudeProteinDmPct",
      "dryMatterPct", "energyKcalKgDm", "lysineDigDmPct", "metCysDigDmPct",
    ]);
    const { origen } = fusionarPerfil(maestro(), ficha());
    expect(Object.keys(origen).sort()).toEqual([...CAMPOS_DE_FICHA].sort());
  });

  it("declara la escala usada, porque el costo de adivinar mal es del 44 %", () => {
    expect(fusionarPerfil(maestro(), ficha()).escala).toBe("ms");
    expect(fusionarPerfil(maestro(), ficha({ dryMatterPct: 30 })).escala).toBe("fresco");
    // Y un productor puede declararla: si su saco reporta proteína en fresco, eso cambia el número.
    expect(fusionarPerfil(maestro(), ficha({ escala: "fresco" })).perfil.crudeProteinDmPct).toBe(19.66);
  });
});

