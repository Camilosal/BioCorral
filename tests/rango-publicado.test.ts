/**
 * Los números publicados del maestro, usados (29-dic-2026).
 *
 * El maestro NO es una columna de números: cada fila guarda la fuente externa que se consultó —feedipedia.org,
 * feedtables.com (INRAE/CIRAD-AFZ)— el rango que esa fuente publica y qué documento respalda cada campo
 * (`published_range`, `field_sources`, `source_url`, `evidence_quality`, `source_url` en 126 de 126 filas).
 * Pero el formulador solo mira las columnas numéricas, entonces una fila cuya energía está publicada en el
 * texto pero vacía en la columna se descarta como «sin energía». Eso es exactamente lo que el productor
 * reclama: hay dato de fuente, y la pantalla lo oculta para luego ofrecer un promedio.
 *
 * Orden de las fuentes, de más propio a menos: el número de la ficha de la granja, la columna del maestro,
 * **el valor publicado con su cita**, y solo al final un promedio de clase. Este archivo prueba el tercero.
 */
import { describe, expect, it } from "vitest";
import { prepararCandidatos, valoresPublicadosDeLaMezcla } from "@/lib/feeding/diet-calculator";
import { parsearRangosPublicados, rescatarDePublicado } from "@/lib/feeding/rango-publicado";
import type { FilaDespensa } from "@/lib/feeding/ficha-repository";
import type { StandardFeedItem } from "@/lib/feeding/standard-feed-catalog";

/** Rango real de IG-029 (Torta de girasol) copiado de la base de producción, leído solo (29-dic-2026). */
const IG_029 = "MS 85,1-94,3 % tal cual (n=14806); PB 23,9-44,7 % MS (n=14755); fibra 16,1-37,4 % MS (n=14519); "
  + "grasa 0,4-5,6 % MS (n=9688); Ca 3,0-6,6 g/kg MS (n=1017); P total 8,6-16,5 g/kg MS (n=1143); "
  + "AMEn gallo 6,3-9,9 MJ/kg MS (SD 1,2, n=15); taminos 11,1-20,6 g/kg MS (n=5); "
  + "Lis total 9,2-15,2 g/kg MS (n 62); Met+Cys total 10,3-15,7 g/kg MS (n 28); "
  + "Lis SID aviar 9,2 g/kg MS (82 % dig); Met+Cys SID aviar 10,2 g/kg MS (84 % dig); P disponible 1,9 g/kg MS";

const valor = (lista: ReturnType<typeof parsearRangosPublicados>, campo: string) =>
  lista.find((v) => v.campo === campo)?.valor;

describe("el rango publicado es una fuente, no un adorno de texto", () => {
  it("lee cada campo del rango y lo pasa a las unidades del motor", () => {
    const leido = parsearRangosPublicados(IG_029);

    // El punto medio del intervalo publicado, en la escala que el LP usa.
    expect(valor(leido, "dryMatterPct")).toBeCloseTo(89.7, 1);
    expect(valor(leido, "crudeProteinDmPct")).toBeCloseTo(34.3, 1);
    expect(valor(leido, "crudeFiberDmPct")).toBeCloseTo(26.75, 1);
    // 8,1 MJ/kg MS → kcal/kg MS.
    expect(valor(leido, "energyKcalKgDm")).toBeCloseTo(8.1 * 239.006, 0);
    // g/kg MS → % MS: 4,8 g/kg = 0,48 %.
    expect(valor(leido, "calciumDmPct")).toBeCloseTo(0.48, 2);
    expect(valor(leido, "availablePhosphorusDmPct")).toBeCloseTo(0.19, 2);
    // Lisina: solo la digestible aviar, no la «Lis total», que es otro número.
    expect(valor(leido, "lysineDigDmPct")).toBeCloseTo(0.92, 2);
    expect(valor(leido, "metCysDigDmPct")).toBeCloseTo(1.02, 2);

    // Lo publicado viaje con la frase exacta: sin la frase, la pantalla no puede decir de dónde salió.
    const energia = leido.find((v) => v.campo === "energyKcalKgDm")!;
    expect(energia.frase).toContain("AMEn");
  });

  it("no usa un número publicado que no está en la base que el motor compara", () => {
    // «de la dieta» es nivel de inclusión, no composición; «tal cual» en un nutriente no es base seca.
    expect(parsearRangosPublicados("Ca 3,5-4 % de la dieta en postura → tope 10 %")).toEqual([]);
    expect(parsearRangosPublicados("PB 20 % tal cual")).toEqual([]);
    // «Lis total» no es lisina digestible: usarla inflaría el aminoácido.
    expect(parsearRangosPublicados("Lis total 9,2-15,2 g/kg MS")).toEqual([]);
  });

  it("la energía bruta publicada no se hace pasar por energía metabolizable", () => {
    // Cláusula real de IG-039 (batata, feedipedia.org/node/12681): 17,4 MJ/kg MS son energía BRUTA. Ponerla en
    // la columna de EM hincharía la energía de la mezcla y el LP diría «cierra» sobre un número falso.
    expect(parsearRangosPublicados("MS 23,3-37,2 % tal cual; energia bruta 17,4 MJ/kg MS; DE cerdo 13,7-16,3 MJ/kg MS"))
      .toEqual([{ campo: "dryMatterPct", valor: 30.25, frase: "MS 23,3-37,2 % tal cual" }]);

    // Cuando la fuente sí dice metabolizable, se lee; y el punto de miles no se vuelve decimal.
    const leida = parsearRangosPublicados("Energía metabolizable 3.300 kcal/kg MS");
    expect(leida).toHaveLength(1);
    expect(leida[0].valor).toBeCloseTo(3300, 0);
  });
});

const maestro = (p: Partial<StandardFeedItem> & { id: string; name: string }): StandardFeedItem => ({
  group: "Subproductos", botanicalName: null, presentation: null, origin: "comprado",
  sanitaryStatus: "CONDICIONAL", preparation: null, dryMatterPct: 89, crudeProteinDmPct: 32,
  energyKcalKgDm: null, calciumDmPct: 0.45, lysineDigDmPct: null, metCysDigDmPct: null,
  availablePhosphorusDmPct: null, totalPhosphorusDmPct: null, fatDmPct: null, crudeFiberDmPct: 26,
  evidenceQuality: "TABLA PARCIAL", risks: null, sourceUrl: "https://www.feedipedia.org/node/732",
  compositionNotes: null, priority: null, baseLabel: null, fraction: null, state: null,
  rowRole: "alimento", stateNote: null, compositionReviewedAt: null, publishedRange: IG_029,
  fieldVerdict: null, fieldSources: { energy: "feedipedia.org/node/732 (Sunflower meal, solvent-extracted)" },
  defaultCategory: "Concentrado", defaultFeedType: "Otro", defaultUnit: "kg",
  crudeProteinAsFedPct: 29, missingCriticalFields: [], isBlocked: false,
  targetSpecies: ["gallina", "pollo"], regionalNames: [], description: "", imageUrl: "",
  ...p,
} as StandardFeedItem);

describe("la fila que el maestro publicó entra en la mezcla, con su fuente delante", () => {
  it("rescata la energía publicada y dice qué documento la publicó", () => {
    const item = maestro({ id: "IG-PRUEBA", name: "Torta de girasol de prueba" });
    expect(item.energyKcalKgDm, "la fila sintética debía empezar sin columna de energía").toBeNull();

    const { ingredientes, descartes } = prepararCandidatos({
      items: [item], despensa: [], especie: "gallina", precioReferenciaKg: 2400,
    });

    expect(descartes.map((d) => d.ig), "sigue descartada por falta de energía").not.toContain("IG-PRUEBA");
    const linea = ingredientes.find((i) => i.ig === "IG-PRUEBA");
    expect(linea, "la fila publicada no llegó al LP").toBeDefined();
    expect(linea!.energiaKcalKgDm).toBeCloseTo(8.1 * 239.006, 0);
    expect(linea!.fosforoDisponibleDmPct).toBeCloseTo(0.19, 2);

    const rescatado = linea!.valoresDeFuente!.filter((v) => v.campo === "Energía metabolizable");
    expect(rescatado.length, "no quedó registrado que la energía vino de una fuente externa").toBe(1);
    expect(rescatado[0].fuente).toContain("feedipedia.org/node/732");
  });

  it("la ficha declarada de la granja conserva sus números y toma del maestro publicado solo el hueco", () => {
    const item = maestro({ id: "IG-PRUEBA2", name: "Torta de girasol" });
    const ficha: FilaDespensa = {
      clave: "saco-1", ig: "IG-PRUEBA2", nombre: "Girasol que compro", categoria: "Concentrado",
      perfil: {
        dryMatterPct: 90, crudeProteinDmPct: 31, energyKcalKgDm: null, calciumDmPct: 0.5,
        availablePhosphorusDmPct: 0.2, crudeFiberDmPct: 24, lysineDigDmPct: null, metCysDigDmPct: null,
      },
      maximoInclusionPct: null, precioKgTalCual: 2600, escala: "ms", proteinaConvertida: false,
      especies: [], bloqueada: false,
      // `drizzle/0074` decidió que un espejo sin declarar es copia del maestro y cede ante él, así que estos
      // números solo son «de la finca» si van marcados —que es como los guarda el formulario del saco—.
      procedencia: {
        dryMatterPct: "ficha", crudeProteinDmPct: "ficha", calciumDmPct: "ficha",
        availablePhosphorusDmPct: "ficha", crudeFiberDmPct: "ficha",
      },
    };

    const { ingredientes } = prepararCandidatos({
      items: [item], despensa: [ficha], especie: "gallina", precioReferenciaKg: 2400,
    });
    const linea = ingredientes.find((i) => i.ig === "saco-1");

    expect(linea, "la ficha sin energía seguía fuera del pool").toBeDefined();
    // Los números que la ficha declaró no se movieron: el rescato llena huecos, no reescribe la ficha.
    expect(linea!.proteinaDmPct).toBe(31);
    expect(linea!.calcioDmPct).toBe(0.5);
    expect(linea!.fosforoDisponibleDmPct).toBe(0.2);
    // El único número ajeno es el que faltaba, y dice de dónde vino.
    expect(linea!.energiaKcalKgDm).toBeCloseTo(8.1 * 239.006, 0);
    expect(linea!.valoresDeFuente!.map((v) => v.campo).sort()).toEqual(
      ["Energía metabolizable", "Lisina digestible", "Metionina + cistina"].sort(),
    );
    for (const yaAfirmado of ["Materia seca", "Proteína cruda", "Calcio", "Fósforo disponible", "Fibra cruda"]) {
      expect(linea!.valoresDeFuente!.map((v) => v.campo), `${yaAfirmado} no lo debía reemplazar el maestro`)
        .not.toContain(yaAfirmado);
    }
    // Y no se hace pasar por dato de la finca.
    expect(linea!.valoresDeFuente![0].fuente).toContain("feedipedia.org");
  });

  it("sin rango publicado no inventa nada: la fila sigue descartada y se dice por qué", () => {
    const item = maestro({ id: "IG-PRUEBA3", name: "Sin publicar", publishedRange: null });
    const { ingredientes, descartes } = prepararCandidatos({
      items: [item], despensa: [], especie: "gallina", precioReferenciaKg: 2400,
    });
    expect(ingredientes.map((i) => i.ig)).not.toContain("IG-PRUEBA3");
    expect(descartes.find((d) => d.ig === "IG-PRUEBA3")!.motivo).toContain("energía");
  });
});

describe("rescatarDePublicado llena huecos, no columnas ya afirmadas", () => {
  it("no pisa un cero verdadero ni un número ya curado", () => {
    const item = maestro({ id: "IG-PRUEBA4", name: "Caliza", publishedRange: "Ca 33,60-42,00% MS" });
    const rescatados = rescatarDePublicado(item, { calciumDmPct: 38, dryMatterPct: 99.9, crudeProteinDmPct: 0 });
    expect(rescatados, "el calcio curado no se reemplaza por el rango").toEqual([]);
  });
});

describe("la pantalla declara qué números de la mezcla vinieron de un rango publicado", () => {
  it("nombra la fila, el campo y el documento —solo de lo que realmente entró en la mezcla—", () => {
    const ingredientes = [
      { ig: "saco-1", nombre: "Girasol que compro", valoresDeFuente: [{
        campo: "Energía metabolizable", valor: 1935.9, fuente: "AMEn gallo 6,3-9,9 MJ/kg MS — feedipedia.org/node/732",
      }] },
      { ig: "IG-001", nombre: "Maíz amarillo" },
      { ig: "IG-099", nombre: "Rescatada que el LP dejó fuera", valoresDeFuente: [{ campo: "Calcio", valor: 0.5, fuente: "Ca 0,4-0,6 % MS — feedtables.com" }] },
    ];

    expect(valoresPublicadosDeLaMezcla([{ ig: "saco-1" }, { ig: "IG-001" }], ingredientes)).toEqual([
      { nombre: "Girasol que compro", campo: "Energía metabolizable", valor: 1935.9, fuente: "AMEn gallo 6,3-9,9 MJ/kg MS — feedipedia.org/node/732" },
    ]);
    // Nada rescatado = lista vacía, no un hueco que la interfaz tenga que interpretar.
    expect(valoresPublicadosDeLaMezcla([{ ig: "IG-001" }], ingredientes)).toEqual([]);
  });
});
