import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/** Convención del repo para UI: contrato de fuente, no renderizado (ver `tests/ux-breadcrumbs-nudge-tooltips.test.ts`). */
function readSource(relPath: string): string {
  return readFileSync(path.join(process.cwd(), relPath), "utf8");
}

describe("El picker de alimentos agrupa por alimento padre y estado", () => {
  const picker = readSource("src/components/feeding/FeedSearchPicker.tsx");

  it("usa el módulo puro de agrupación", () => {
    expect(picker).toContain('from "@/lib/feeding/feed-catalog-grouping"');
    expect(picker).toContain("groupFeedsByBase");
  });

  it("el desplegable nativo agrupa con optgroup por alimento padre", () => {
    const memoIdx = picker.indexOf("selectGroups");
    expect(memoIdx).toBeGreaterThan(-1);
    expect(picker.indexOf("<optgroup")).toBeGreaterThan(memoIdx);
    expect(picker).not.toContain("{feeds.map((f) => {");
  });

  it("la lista del modal recorre los grupos, no la lista plana de resultados", () => {
    expect(picker).toContain("resultGroups.map");
    expect(picker).not.toContain("results.map((feed) => {");
    expect(picker).toContain("grupo.baseLabel");
  });

  it("muestra el estado como segundo nivel y su nota en tooltip", () => {
    expect(picker).toContain("{stateLabel && (");
    expect(picker).toContain("{stateNote && <Tooltip text={stateNote} />}");
  });

  it("las filas de condición y referencia salen como nota del padre y no se pueden elegir", () => {
    expect(picker).toContain("grupo.notas.map");
    expect(picker).not.toContain("onChange(nota.id)");
    expect(picker).not.toContain("onInspectFeed(nota)");
  });

  it("un alimento guardado que ya no se ofrece sigue visible en el desplegable, marcado y sin poder elegirse", () => {
    const selectIdx = picker.indexOf("<select");
    const fallbackIdx = picker.indexOf("no se ofrece");
    expect(fallbackIdx).toBeGreaterThan(selectIdx);
    expect(picker.slice(selectIdx, picker.indexOf("</select>", fallbackIdx))).toContain("disabled");
    expect(picker).toContain("!selectGroups.some(");
  });

  it("la búsqueda que solo casa con filas descartadas no deja un contenedor vacío", () => {
    expect(picker).toContain("noOfrecidos");
    expect(picker).toContain("No se ofrecen como alimento:");
    expect(picker).toContain("resultGroups.length === 0 && noOfrecidos.length === 0");
    expect(picker).not.toContain("results.length === 0)");
  });

  it("sin catálogo cargado el picker no afirma que un alimento no se ofrece", () => {
    expect(picker).toContain("const catalogoResuelto = !loading && feedCatalog.length > 0;");
    expect(picker).toContain('{catalogoResuelto ? " · no se ofrece" : ""}');
    expect(picker).toContain("{catalogoResuelto && noOfrecidos.length > 0 && (");
    expect(picker).toContain("useStandardFeedCatalog()");
    expect(picker).toContain("items: feedCatalog, loading");
  });
});

describe("La ficha del alimento dice de dónde sale cada valor", () => {
  const ficha = readSource("src/components/feeding/FeedFichaModal.tsx");

  it("muestra el bloque Alimento y estado con la nota del estado", () => {
    expect(ficha).toContain('from "@/lib/feeding/feed-catalog-grouping"');
    expect(ficha).toContain("resolveFeedBase(std, feedCatalog)");
    expect(ficha).toContain("Alimento y estado");
    expect(ficha).toContain("base.stateNote");
  });

  it("muestra el bloque De dónde sale cada valor con fuente y fecha de consulta", () => {
    expect(ficha).toContain("De dónde sale cada valor");
    expect(ficha).toContain("describeValueProvenance");
    expect(ficha).toContain("consultada el");
  });

  it("un valor ausente muestra el motivo del veredicto una sola vez bajo la grilla", () => {
    expect(ficha).toContain("reasonForMissingValue(std)");
    expect(ficha).toContain("Sin valor curado en el maestro:");
    expect(ficha).not.toContain("esMotivo");
    expect(ficha).not.toContain('value: dmPct !== null ? `${dmPct}%` : "—"');
  });

  it("un valor sobreescrito por la granja no se cita como si viniera del maestro", () => {
    expect(ficha).toContain('deMaestro: feed.dryMatterPct == null || feed.dryMatterPct === ""');
    expect(ficha).toContain("dato: metrica.deMaestro ? describeValueProvenance(std, metrica.field) : null");
    expect(ficha).toContain("· registrado en esta ficha");
    expect(ficha).toContain("· sin fuente declarada en el maestro");
    expect(ficha).toContain("Proteína (MS) calculada de");
  });

  it("cada cita de la lista de procedencia enlaza su propia fuente", () => {
    const citaIdx = ficha.indexOf("href={fila.dato.url}");
    expect(citaIdx).toBeGreaterThan(-1);
    expect(ficha.slice(citaIdx, ficha.indexOf(">", citaIdx))).toContain('rel="noopener noreferrer"');
  });

  it("una fila de condición o de referencia lo dice en positivo, sin fingir un alimento", () => {
    expect(ficha).toContain('base.rowRole === "condicion"');
    expect(ficha).toContain('base.rowRole === "referencia"');
    expect(ficha).toContain("no un alimento para elegir");
  });

  it("la ficha agrupa el explorador y el recuento honesto sale de los grupos", () => {
    expect(ficha).toContain("groupFeedsByBase(feedCatalog, feedCatalog)");
    expect(ficha).toContain("{basesDelMaestro} alimentos · {feedCatalog.length} filas");
    expect(ficha).toContain("{basesDelMaestro} alimentos");
    // El vacío del inventario no puede contradecir a la cabecera: promete el recuento de
    // grupos, no las 126 filas. Sin este ancla, el `toContain("{basesDelMaestro} alimentos")
    // de arriba pasa solo con la cabecera y no discrimina el empty-state.
    expect(ficha).toContain("para explorar {basesDelMaestro} alimentos");
    expect(ficha).not.toContain("para explorar {feedCatalog.length} ingredientes base");
  });

  it("el explorador no ofrece añadir filas que no son alimento y su cabecera cuenta bases, no filas", () => {
    expect(ficha).toContain('!item.isBlocked && item.rowRole === "alimento"');
    expect(ficha).toContain("basesDelMaestro");
  });
});

describe("La pantalla de alimentación agrupa el catálogo y no lo cuenta como si fueran alimentos distintos", () => {
  const tab = readSource("src/app/(app)/produccion/_components/AlimentacionTab.tsx");

  it("agrupa el grid del catálogo por alimento padre", () => {
    expect(tab).toContain('from "@/lib/feeding/feed-catalog-grouping"');
    expect(tab).toContain("groupFeedsByBase(filteredStandardCatalog, feedCatalog)");
    expect(tab).toContain("catalogGroups.map");
  });

  it("no ofrece como elegibles las filas de condición ni de referencia", () => {
    expect(tab).toContain("grupo.notas.map");
    expect(tab).not.toContain("applyStandardFeed(nota.id)");
  });

  it("la cabecera distingue alimentos de presentaciones", () => {
    expect(tab).toContain("alimentos ·");
    expect(tab).not.toContain("ingredientes · IG-001 a IG-126");
  });
});
