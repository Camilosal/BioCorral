import { describe, expect, it } from "vitest";
import {
  FEED_FRACTION_LABELS,
  FEED_PROVENANCE_FIELDS,
  FEED_STATE_LABELS,
  allFoodRowsHaveBaseLabel,
  describeValueProvenance,
  filasNoOfrecidasSinGrupo,
  groupFeedsByBase,
  reasonForMissingValue,
  resolveFeedBase,
} from "@/lib/feeding/feed-catalog-grouping";
import {
  buildStandardFeedItem,
  type RawStandardFeedEntry,
  type StandardFeedItem,
} from "@/lib/feeding/standard-feed-catalog";

/** Los valores de IG-015 son los que ya clava tests/standard-feed-catalog-validation.test.ts. */
const entrada = (overrides: Partial<RawStandardFeedEntry> = {}): StandardFeedItem =>
  buildStandardFeedItem({
    id: "IG-015",
    group: "Cereales y semillas",
    name: "Maíz amarillo seco en grano",
    origin: "comprado",
    sanitaryStatus: "CONDICIONAL",
    botanicalName: "Zea mays",
    presentation: "grano seco",
    preparation: null,
    dryMatterPct: 86.3,
    crudeProteinDmPct: 8.8,
    energyKcalKgDm: 3660,
    calciumDmPct: 0.05,
    lysineDigDmPct: null,
    metCysDigDmPct: null,
    availablePhosphorusDmPct: 0.07,
    totalPhosphorusDmPct: null,
    fatDmPct: null,
    crudeFiberDmPct: 2.6,
    evidenceQuality: "TABLA",
    risks: null,
    sourceUrl: "https://www.feedtables.com/content/maize",
    compositionNotes: null,
    formulationStatus: "NO VALIDADA",
    priority: "Alta",
    baseLabel: "Maíz",
    fraction: "grano",
    state: "seco",
    rowRole: "alimento",
    stateNote: null,
    compositionReviewedAt: null,
    publishedRange: null,
    fieldVerdict: null,
    fieldSources: null,
    ...overrides,
  });

describe("Agrupación del catálogo por alimento y estado", () => {
  it("resuelve el alimento padre desde el catálogo y cae al nombre cuando la fila no existe", () => {
    const catalogo = [entrada()];
    expect(resolveFeedBase({ id: "inv-1", name: "Maíz de la bodega", standardCatalogId: "IG-015" }, catalogo))
      .toMatchObject({ baseLabel: "Maíz", stateLabel: "Seco", selectable: true, rowRole: "alimento" });
    expect(resolveFeedBase({ id: "inv-2", name: "Sobrante de cocina" }, catalogo))
      .toMatchObject({ baseLabel: "Sobrante de cocina", stateLabel: "", selectable: true });
  });

  it("el ítem del catálogo se resuelve por su propio id cuando no trae standardCatalogId", () => {
    const catalogo = [entrada()];
    expect(resolveFeedBase(catalogo[0], catalogo)).toMatchObject({ baseLabel: "Maíz" });
  });

  it("una fila que declara un IG ausente del catálogo recibido queda no seleccionable", () => {
    const catalogo = [entrada()]; // solo IG-015: el maestro filtrado por includeBlocked es este caso
    const conIgAusente = { id: "inv-5", name: "Soya de la bodega", standardCatalogId: "IG-027" };
    expect(resolveFeedBase(conIgAusente, catalogo)).toEqual({
      baseLabel: "Soya de la bodega",
      fractionLabel: "",
      stateLabel: "",
      stateNote: null,
      rowRole: null,
      selectable: false,
    });
    // la misma fila sin IG declarado es un alimento propio de la granja: sigue seleccionable
    expect(resolveFeedBase({ id: conIgAusente.id, name: conIgAusente.name }, catalogo))
      .toMatchObject({ rowRole: "alimento", selectable: true });
  });

  it("un estado o una fracción fuera del vocabulario caen al valor crudo sin reventar", () => {
    const catalogo = [entrada({ state: "ahumado", fraction: "cascara" })];
    expect(resolveFeedBase(catalogo[0], catalogo)).toMatchObject({
      stateLabel: "ahumado",
      fractionLabel: "cascara",
      selectable: true,
      rowRole: "alimento",
    });
    // La cobertura completa del vocabulario la fija el tipo `Record<FeedFraction, string>` de la
    // lista: un valor nuevo sin etiqueta no compila. Aquí solo se prueba que la caída no reventar
    // sigue viva para una palabra que no está en ninguna de las dos listas.
    expect(Object.keys(FEED_FRACTION_LABELS)).not.toContain("sin_tratar");
  });

  it("agrupa por alimento padre con el estado como segundo nivel", () => {
    const catalogo = [
      entrada(),
      entrada({ id: "IG-016", name: "Maíz blanco seco en grano", state: "molido", baseLabel: "Maíz" }),
      entrada({ id: "IG-017", name: "Soya entera tostada", baseLabel: "Soya", state: "tratado", fraction: "semilla" }),
    ];
    const grupos = groupFeedsByBase(catalogo, catalogo);
    expect(grupos.map((g) => g.baseLabel)).toEqual(["Maíz", "Soya"]);
    expect(grupos[0].opciones.map((o) => o.stateLabel)).toEqual(["Seco", "Molido"]);
    expect(grupos[1].opciones).toHaveLength(1);
  });

  it("una fila condicion no es seleccionable y aparece como nota del padre", () => {
    const catalogo = [
      entrada({ id: "IG-026", name: "Soya entera tostada", baseLabel: "Soya", state: "tratado" }),
      entrada({
        id: "IG-027",
        name: "Soya cruda sin tratamiento",
        baseLabel: "Soya",
        state: "crudo",
        rowRole: "condicion",
        stateNote: "Cruda trae inhibidores de tripsina; solo se ofrece tostada o en harina solvente.",
        sanitaryStatus: "NO USAR",
      }),
    ];
    const grupos = groupFeedsByBase(catalogo, catalogo);
    expect(grupos).toHaveLength(1);
    expect(grupos[0].opciones.map((o) => o.feed.id)).toEqual(["IG-026"]);
    expect(grupos[0].notas).toEqual([
      { id: "IG-027", name: "Soya cruda sin tratamiento", texto: "Cruda trae inhibidores de tripsina; solo se ofrece tostada o en harina solvente." },
    ]);
    expect(resolveFeedBase(catalogo[1], catalogo).selectable).toBe(false);
  });

  it("la nota del padre llega del catálogo aunque la granja no tenga esa fila en bodega", () => {
    const catalogo = [
      entrada({ id: "IG-026", name: "Soya entera tostada", baseLabel: "Soya" }),
      entrada({ id: "IG-027", name: "Soya cruda sin tratamiento", baseLabel: "Soya", rowRole: "condicion", risks: "Inhibidores de tripsina." }),
    ];
    const bodega = [{ id: "inv-9", name: "Soya tostada", standardCatalogId: "IG-026" }];
    const grupos = groupFeedsByBase(bodega, catalogo);
    expect(grupos[0].opciones).toHaveLength(1);
    expect(grupos[0].notas).toEqual([{ id: "IG-027", name: "Soya cruda sin tratamiento", texto: "Inhibidores de tripsina." }]);
  });

  it("una fila referencia (IG-037 real) no es opción y llega como nota", () => {
    const catalogo = [
      entrada({ id: "IG-035", name: "Yuca fresca tratada", baseLabel: "Yuca", fraction: "tubérculo" }),
      entrada({
        id: "IG-037",
        name: "Yuca tubérculo fresco - referencia SIN habilitar",
        baseLabel: "Yuca",
        fraction: "tubérculo",
        state: "fresco",
        rowRole: "referencia",
        stateNote: "Fila solo para comparar composición de la raíz antes de tratamiento.",
        sanitaryStatus: "NO USAR",
      }),
    ];
    const grupos = groupFeedsByBase(catalogo, catalogo);
    expect(grupos.map((g) => g.baseLabel)).toEqual(["Yuca"]);
    expect(grupos[0].opciones.map((o) => o.feed.id)).toEqual(["IG-035"]);
    expect(grupos[0].notas).toEqual([
      { id: "IG-037", name: "Yuca tubérculo fresco - referencia SIN habilitar", texto: "Fila solo para comparar composición de la raíz antes de tratamiento." },
    ]);
    expect(resolveFeedBase(catalogo[1], catalogo).selectable).toBe(false);
  });

  it("la clave del grupo ignora acentos, espacios y mayúsculas, pero el label visible es el curado", () => {
    const catalogo = [
      entrada(), // IG-015, baseLabel «Maíz»
      entrada({ id: "IG-028", name: "Maíz seco de otra finca", baseLabel: "maiz  ", rowRole: "condicion", stateNote: "Hongos si el grano llega mal secado." }),
      entrada({ id: "IG-027", name: "Soya cruda sin tratamiento", baseLabel: "Soya", rowRole: "condicion", risks: "Inhibidores de tripsina." }),
    ];
    const bodega = [{ id: "inv-1", name: "Maíz de la bodega", standardCatalogId: "IG-015" }];
    const grupos = groupFeedsByBase(bodega, catalogo);
    expect(grupos).toHaveLength(1);
    expect(grupos[0].baseLabel).toBe("Maíz");
    // «maiz  » cae en el mismo cubo que «Maíz»; la Soya no tiene cubo, así que su nota se pierde.
    expect(grupos[0].notas.map((n) => n.id)).toEqual(["IG-028"]);
  });

  it("una fila sin state_note, risks ni composition_notes queda con texto null", () => {
    const catalogo = [
      entrada({ id: "IG-026", name: "Soya entera tostada", baseLabel: "Soya" }),
      entrada({ id: "IG-027", name: "Soya cruda sin tratamiento", baseLabel: "Soya", rowRole: "condicion" }),
    ];
    const grupos = groupFeedsByBase(catalogo, catalogo);
    expect(grupos[0].notas).toEqual([{ id: "IG-027", name: "Soya cruda sin tratamiento", texto: null }]);
  });

  it("ordena los cubos en español aunque lleguen al revés", () => {
    const catalogo = [
      entrada({ id: "IG-017", name: "Soya entera tostada", baseLabel: "Soya", fraction: "semilla" }),
      entrada(),
    ];
    const grupos = groupFeedsByBase(catalogo, catalogo);
    expect(grupos.map((g) => g.baseLabel)).toEqual(["Maíz", "Soya"]);
  });

  it("con base_label nulo degrada a un cubo por fila y no lanza con la lista vacía", () => {
    const sinBase = [
      entrada({ id: "IG-001", name: "Maíz amarillo seco", baseLabel: null }),
      entrada({ id: "IG-017", name: "Soya entera tostada", baseLabel: null }),
      entrada({ id: "IG-037", name: "Yuca tubérculo fresco", baseLabel: null, rowRole: "referencia" }),
    ];
    const grupos = groupFeedsByBase(sinBase, sinBase);
    expect(grupos.map((g) => g.baseLabel)).toEqual(["Maíz amarillo seco", "Soya entera tostada"]);
    expect(grupos.every((g) => g.opciones.length === 1)).toBe(true);
    expect(groupFeedsByBase([], sinBase)).toEqual([]);
  });

  it("etiqueta los estados del vocabulario cerrado, con el conteo fijado por el tipo", () => {
    // El numero ya no se clava aqui: `Record<FeedState, string>` obliga a que cada estado de
    // FEED_STATE_VALUES tenga etiqueta, y esa lista es la misma que valida el cargador.
    expect(FEED_STATE_LABELS.sin_tratar).toBe("Sin tratar");
    expect(FEED_STATE_LABELS.hidropónico).toBe("Hidropónico");
  });

  /**
   * E-1 (F-M-4): con cubo, la nota del padre es la superficie canónica del motivo (spec §6). El
   * bloque de descarte queda solo para lo huérfano: nombrar dos veces la misma fila con textos
   * distintos fue el defecto. Y si el cubo no está en pantalla, la fila no puede desaparecer.
   */
  it("el bloque de descarte no repite lo que un grupo ya cuenta como nota", () => {
    const catalogo = [
      entrada({ id: "IG-026", name: "Soya entera tostada", baseLabel: "Soya", state: "tratado" }),
      entrada({
        id: "IG-027",
        name: "Soya cruda sin tratamiento",
        baseLabel: "Soya",
        rowRole: "condicion",
        stateNote: "Cruda trae inhibidores de tripsina.",
      }),
      entrada({
        id: "IG-110",
        name: "Alimento con moho o en fermentación no controlada",
        baseLabel: "Alimento alterado",
        rowRole: "condicion",
        stateNote: "No se ofrece de comer.",
      }),
    ];
    const grupos = groupFeedsByBase(catalogo, catalogo);
    expect(grupos.map((g) => g.notas.map((n) => n.id))).toEqual([["IG-027"]]);
    expect(filasNoOfrecidasSinGrupo(grupos, catalogo, catalogo).map((f) => f.id)).toEqual(["IG-110"]);

    // La búsqueda que solo casa con la fila descartada no tiene cubo ni nota: el bloque la nombra.
    const soyaCruda = [catalogo[1]];
    expect(
      filasNoOfrecidasSinGrupo(groupFeedsByBase(soyaCruda, catalogo), soyaCruda, catalogo).map((f) => f.id),
    ).toEqual(["IG-027"]);

    // En bodega la fila se identifica por su vínculo al maestro, no por su id de inventario.
    const guardada = [{ id: "41", name: "Soya de la granja", standardCatalogId: "IG-027" }];
    expect(filasNoOfrecidasSinGrupo(grupos, guardada, catalogo)).toEqual([]);
    const suelta = [{ id: "42", name: "Soya de la granja", standardCatalogId: "IG-110" }];
    expect(filasNoOfrecidasSinGrupo(grupos, suelta, catalogo).map((f) => f.id)).toEqual(["42"]);
  });

  it("la puerta de la palabra «alimentos» se cierra mientras falte el padre en una fila de alimento", () => {
    const sinCurar = entrada({ id: "IG-034", name: "Avena en grano sin padre curar", baseLabel: null });
    const incompleto = [
      entrada({ id: "IG-015", name: "Maíz amarillo seco en grano", baseLabel: "Maíz" }),
      entrada({ id: "IG-016", name: "Maíz blanco seco en grano", baseLabel: "Maíz" }),
      entrada({ id: "IG-017", name: "Soya entera tostada", baseLabel: "Soya" }),
      sinCurar,
    ];
    expect(allFoodRowsHaveBaseLabel(incompleto)).toBe(false);

    // La misma lista con el padre de la última fila curado: el conteo ya se puede afirmar.
    expect(
      allFoodRowsHaveBaseLabel([
        ...incompleto.slice(0, 3),
        entrada({ id: "IG-034", name: sinCurar.name, baseLabel: "Avena" }),
      ]),
    ).toBe(true);

    // Una fila que no es alimento no necesita padre para que el conteo sea cierto: agrupa por
    // su nombre y cae como nota, no como cubo (it de arriba sobre roles no seleccionables).
    expect(
      allFoodRowsHaveBaseLabel([
        ...incompleto.slice(0, 3),
        entrada({ id: "IG-027", name: "Soya cruda sin tratamiento", baseLabel: null, rowRole: "condicion" }),
      ]),
    ).toBe(true);
  });

  /**
   * Un `Base` de solo espacios no está curado: sin el `trim` de la puerta, `Boolean("   ")` es
   * `true` y la ficha afirmaría «N alimentos» agrupando filas cuyo padre es whitespace. El
   * cargador lo guarda así (textOrNull recorta), pero la puerta no puede depender de eso.
   */
  it("un padre de solo espacios no abre la puerta del conteo", () => {
    expect(
      allFoodRowsHaveBaseLabel([
        entrada({ id: "IG-015", name: "Maíz amarillo seco en grano", baseLabel: "Maíz" }),
        entrada({ id: "IG-016", name: "Maíz blanco seco en grano", baseLabel: "   " }),
      ]),
    ).toBe(false);
  });
});

describe("Procedencia de cada valor nutricional", () => {
  it("nombra la fuente de la fila y la fecha de consulta", () => {
    const item = entrada({
      compositionReviewedAt: "2026-12-24",
      fieldVerdict: "EM: tabla; Lis: no generalizable (forraje)",
      publishedRange: null,
    });
    expect(describeValueProvenance(item, "energy")).toEqual({
      fuente: "feedtables.com/content/maize",
      origen: "fila",
      url: "https://www.feedtables.com/content/maize",
      fecha: "2026-12-24",
      veredicto: "EM: tabla; Lis: no generalizable (forraje)",
      rango: null,
    });
  });

  it("la fuente por campo manda sobre la URL de la fila", () => {
    const item = entrada({
      compositionReviewedAt: "2026-12-24",
      fieldSources: { energy: "feedtables.com/content/maize (INRAE/CIRAD-AFZ)", lysine: "FEDNA 2019, tabla de aminoácidos digestibles" },
    });
    // energy sí tiene valor (3660), así que la cita por campo se muestra.
    expect(describeValueProvenance(item, "energy")).toMatchObject({
      fuente: "feedtables.com/content/maize (INRAE/CIRAD-AFZ)",
      origen: "campo",
    });
    // lysina está NULL en la fila: citar «FEDNA 2019» sobre un hueco es afirmar lo no verificado.
    expect(describeValueProvenance(item, "lysine")).toBeNull();
    // grasa: valor ausente y sin fuente curada, tampoco se cita.
    expect(describeValueProvenance(item, "fat")).toBeNull();
    // calcium tiene valor (0.05) y no tiene fuente por campo: manda la URL de la fila.
    expect(describeValueProvenance(item, "calcium")).toMatchObject({
      fuente: "feedtables.com/content/maize",
      origen: "fila",
    });
  });

  it("la url de la fila no se le presta a una fuente por campo que no es URL", () => {
    const item = entrada({
      sourceUrl: "https://www.feedipedia.org/feed/maize-yellow",
      fieldSources: { energy: "feedtables.com/content/maize (INRAE/CIRAD-AFZ)" },
    });
    expect(describeValueProvenance(item, "energy")).toEqual({
      fuente: "feedtables.com/content/maize (INRAE/CIRAD-AFZ)",
      origen: "campo",
      url: null,
      fecha: null,
      veredicto: null,
      rango: null,
    });
    // la misma fila, sin fieldSources: ahora sí es cita de fila, con su url
    expect(describeValueProvenance(entrada({ sourceUrl: "https://www.feedipedia.org/feed/maize-yellow" }), "calcium"))
      .toEqual({
        fuente: "feedipedia.org/feed/maize-yellow",
        origen: "fila",
        url: "https://www.feedipedia.org/feed/maize-yellow",
        fecha: null,
        veredicto: null,
        rango: null,
      });
  });

  it("una fuente por campo que sí es URL viaja como url de la cita", () => {
    const item = entrada({ fieldSources: { energy: "https://feedtables.com/content/maize" } });
    expect(describeValueProvenance(item, "energy")).toEqual({
      fuente: "feedtables.com/content/maize",
      origen: "campo",
      url: "https://feedtables.com/content/maize",
      fecha: null,
      veredicto: null,
      rango: null,
    });
  });

  it("una fuente por campo de solo espacios no borra la cita: cae a la URL de la fila", () => {
    const item = entrada({ fieldSources: { energy: "   " } });
    const procedencia = describeValueProvenance(item, "energy");
    expect(procedencia?.fuente).toBe("feedtables.com/content/maize");
    expect(procedencia?.origen).toBe("fila");
  });

  it("sin fuente ni fecha no hay procedencia que mostrar", () => {
    expect(describeValueProvenance(entrada({ sourceUrl: null }), "energy")).toBeNull();
  });

  it("el motivo de un valor ausente sale del veredicto y cae a las notas de composición", () => {
    expect(reasonForMissingValue(entrada({ fieldVerdict: "EM: no generalizable (etiqueta del fabricante)" })))
      .toBe("EM: no generalizable (etiqueta del fabricante)");
    expect(reasonForMissingValue(entrada({ compositionNotes: "No generalizar MS, aminoácidos ni calcio; confirmar etiqueta." })))
      .toBe("No generalizar MS, aminoácidos ni calcio; confirmar etiqueta.");
    expect(reasonForMissingValue(entrada())).toBeNull();
  });

  it("los diez campos de procedencia son el conjunto cerrado que usa la curaduría", () => {
    expect(FEED_PROVENANCE_FIELDS).toEqual([
      "dry_matter", "crude_protein", "energy", "calcium", "available_phosphorus",
      "total_phosphorus", "lysine", "met_cys", "fat", "crude_fiber",
    ]);
  });
});
