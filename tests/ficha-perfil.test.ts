/**
 * Contrato del resolutor ficha → maestro (`src/lib/feeding/ficha-perfil.ts`), 28-dic-2026.
 *
 * Por qué existe: el formulador leía nutrientes SOLO de `feed_master_items` y precio de `feed_inventory`, de
 * modo que los números del saco del productor —que están cargados en su ficha desde hace semanas— nunca
 * llegaban a la mezcla. Medido en la BD local: 27 candidatas y `infeasible` con el catálogo, 36 candidatas y
 * mezcla `optimada` al consumir las fichas.
 *
 * El defecto que fija este archivo es la ESCALA de la proteína; la duplicación de números entre el catálogo y la
 * bodega se cerró el 29-dic y la prueba está en `ficha-granja.test.ts`. `feed_inventory.crude_protein_pct` está documentada «en base fresca» y los datos
 * reales vienen mezclados: la batata (1,65 con %MS 30) está en fresco y reproduce exacto el 5,5 del maestro; el
 * maíz (8,80) y los concentrados (17,50) están en MS; y las larvas BSF (37,69 con %MS 91,7) están en fresco.
 * Adivinar mal cambia la mezcla y el costo un 44 % ($1.274 → $1.837 por kilo de MS). Así que la escala no es un
 * detalle de implementación: es un dato declarado, con una regla por defecto explícita y verificada abajo.
 */
import { describe, expect, it } from "vitest";
import { CAMPOS_DE_FICHA, escalaPorDefecto } from "@/lib/feeding/ficha-perfil";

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
