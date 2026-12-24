import { describe, expect, it } from "vitest";
import {
  FEED_PROVENANCE_FIELDS,
  FEED_STATE_LABELS,
  describeValueProvenance,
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

  it("etiqueta los dieciséis estados del vocabulario cerrado", () => {
    expect(Object.keys(FEED_STATE_LABELS)).toHaveLength(16);
    expect(FEED_STATE_LABELS.sin_tratar).toBe("Sin tratar");
    expect(FEED_STATE_LABELS.hidropónico).toBe("Hidropónico");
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
    expect(describeValueProvenance(item, "energy")?.fuente).toBe("feedtables.com/content/maize (INRAE/CIRAD-AFZ)");
    expect(describeValueProvenance(item, "lysine")?.fuente).toBe("FEDNA 2019, tabla de aminoácidos digestibles");
    expect(describeValueProvenance(item, "calcium")?.fuente).toBe("feedtables.com/content/maize");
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
