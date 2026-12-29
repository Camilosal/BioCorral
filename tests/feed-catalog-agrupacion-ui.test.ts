import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/** Convención del repo para UI: contrato de fuente, no renderizado (ver `tests/ux-breadcrumbs-nudge-tooltips.test.ts`). */
function readSource(relPath: string): string {
  return readFileSync(path.join(process.cwd(), relPath), "utf8");
}

/**
 * La ficha la leen dos `describe`: el de la Tarea 7 por sus anclas propias y el de la Tarea 8
 * porque R-2 exige el mismo gate de `Base` curada en la etiqueta del explorador. Se declara una
 * sola vez aquí para no duplicar la lectura; las aserciones siguen en su `describe`.
 */
const ficha = readSource("src/components/feeding/FeedFichaModal.tsx");

/**
 * R-3 muda el armazón de la tarjeta, el encabezado de grupo y el bloque de no-ofrecidos a una
 * pieza compartida. Las anclas que copiaban ese markup siguen ancladas a la misma expresión
 * literal; lo que cambia es el archivo que la contiene, y a cada pantalla se le ancla que la use.
 */
const vistas = readSource("src/components/feeding/FeedCatalogGroupViews.tsx");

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
    expect(picker).toContain("<FeedOptionCard");
    expect(vistas).toContain("{stateLabel && (");
    expect(vistas).toContain("{stateNote && <Tooltip text={stateNote} />}");
  });

  it("las filas de condición y referencia salen como nota del padre y no se pueden elegir", () => {
    expect(picker).toContain("<FeedBaseGroupSection");
    // I-1: la identidad del dato que la pantalla le pasa a la pieza compartida. Sin estas dos
    // cadenas, `grupo={{ ...grupo, notas: [] }}` en FeedSearchPicker.tsx:332 pasaría verde.
    expect(picker).toContain("grupo={grupo}");
    expect(vistas).toContain("grupo.notas.map");
    expect(picker).not.toContain("onChange(nota.id)");
    expect(picker).not.toContain("onInspectFeed(nota)");
    expect(vistas).not.toContain("onChange(nota.id)");
    expect(vistas).not.toContain("onInspectFeed(nota)");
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
    expect(picker).toContain("<FeedNoOfrecidosBlock");
    expect(vistas).toContain("No se ofrecen como alimento:");
    expect(picker).toContain("resultGroups.length === 0 && noOfrecidos.length === 0");
    expect(picker).not.toContain("results.length === 0)");
  });

  it("sin catálogo cargado el picker no afirma que un alimento no se ofrece", () => {
    expect(picker).toContain("const catalogoResuelto = !loading && feedCatalog.length > 0;");
    expect(picker).toContain('{catalogoResuelto ? " · no se ofrece" : ""}');
    expect(picker).toContain("catalogoResuelto={catalogoResuelto}");
    // I-1: `items={[]}` en FeedSearchPicker.tsx:395 deja de nombrar los descartes y seguía verde.
    // `catalogo={feedCatalog}` es el argumento del que depende el rol que se nombra.
    expect(picker).toContain("items={noOfrecidos}");
    expect(picker).toContain("catalogo={feedCatalog}");
    expect(vistas).toContain("if (!catalogoResuelto || items.length === 0) return null;");
    expect(picker).toContain("useStandardFeedCatalog()");
    expect(picker).toContain("items: feedCatalog, loading");
  });
});

describe("La ficha del alimento dice de dónde sale cada valor", () => {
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
    // R-4 (ledger): ancla de JSX exacto que mudó con D-3 y vuelve a mudar con la fuente única. La ficha ya no
    // necesita la marca `derivedFromMaster` —que decía «esta celda llena es una copia»—: después de
    // `drizzle/0074` una celda llena es un número de la finca, y una vacía se lee del maestro en vivo.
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

  it("el veredicto de fila se dice una sola vez y el tal cual de la granja no se cita como del maestro", () => {
    expect(ficha).toContain("const hayCeldaVacia = VALORES_CON_CAMPO.some((metrica) => metrica.valor === null);");
    expect(ficha).toContain("motivoAusencia && hayCeldaVacia && (");
    expect(ficha).toContain("std?.fieldVerdict && !hayCeldaVacia && (");
    expect(ficha).toContain("const pbAsFedRegistrado = feed.crudeProteinPct != null && feed.crudeProteinPct !== \"\";");
    // R-4 (ledger): la ancla literal de `deMaestro: !pbDmRegistrado && …` mudó con D-3 y vuelve a mudar con la
    // fuente única: el servidor ya no etiqueta copias, así que el tal cual de la granja se reconoce por el
    // número que ella misma digito — y sigue sin citarse como dato del catálogo.
    expect(ficha).toContain("(!pbDmRegistrado && !pbDmCalculado && !pbAsFedRegistrado)");
  });

  it("la ficha agrupa el explorador y el recuento honesto sale de los grupos", () => {
    expect(ficha).toContain("groupFeedsByBase(feedCatalog, feedCatalog)");
    // B-4 (M-4): el recuento sale de una sola frase con su puerta, y las dos superficies que lo
    // dicen la usan. R-4 (ledger): las anclas literales de JSX de este `it` mudaron con el fix.
    expect(ficha).toContain(
      "const explorarCatalogo = hayBaseCurada ? `${basesDelMaestro} alimentos` : `${feedCatalog.length} filas`;",
    );
    expect(ficha).toContain(
      "Catálogo estándar ({hayBaseCurada ? `${explorarCatalogo} · ${feedCatalog.length} filas` : explorarCatalogo})",
    );
    expect(ficha).toContain("para explorar {explorarCatalogo}");
    // El vacío del inventario no puede contradecir a la cabecera: promete el recuento de
    // grupos, no las 126 filas — y sobre todo no puede afirmarlo cuando la puerta está cerrada.
    expect(ficha).not.toContain("para explorar {basesDelMaestro} alimentos");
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
    expect(tab).toContain("<FeedBaseGroupSection");
    // I-1: la identidad del grupo que la página le pasa a la pieza compartida.
    expect(tab).toContain("grupo={grupo}");
    expect(vistas).toContain("grupo.notas.map");
    expect(tab).not.toContain("applyStandardFeed(nota.id)");
    expect(vistas).not.toContain("applyStandardFeed(nota.id)");
  });

  it("la cabecera distingue alimentos de presentaciones", () => {
    expect(tab).toContain("alimentos ·");
    expect(tab).not.toContain("ingredientes · IG-001 a IG-126");
  });

  it("el grid del catálogo lee del módulo compartido y no de un criterio local", () => {
    expect(tab).toContain("grupo.opciones.map");
    expect(tab).toContain('from "@/components/feeding/FeedCatalogGroupViews"');
    expect(tab).toContain("<FeedBaseGroupSection");
    expect(tab).not.toContain("filteredStandardCatalog.map");
  });

  it("las filas de condición se nombran en la página, no desaparecen", () => {
    expect(tab).toContain("const noOfrecidos = useMemo(");
    expect(tab).toContain("<FeedNoOfrecidosBlock");
    // I-1: la página y el picker tienen que pasarle a la misma pieza el mismo dato. Sin estas dos
    // cadenas, `items={catalogGroups.flat()}` en AlimentacionTab.tsx:2371 pasaba verde.
    expect(tab).toContain("items={noOfrecidos}");
    expect(tab).toContain("catalogo={feedCatalog}");
    expect(tab).toContain("catalogGroups.length === 0 && noOfrecidos.length === 0");
    expect(tab).toContain("resolveFeedBase(filteredStandardCatalog[0], feedCatalog).selectable");
  });

  /**
   * I-1 de la re-revisión: la declaración de procedencia la arma esta pantalla, así que si el relleno deja de
   * marcarse, el alta vuelve a escribir ocho números de tabla como si los hubiera medido la granja y la ficha los
   * cita como propios. Con la fuente única el mecanismo cambió de signo: antes se enviaba la lista de copias
   * (`derivedFromMaster`) para que el servidor las etiquetara; ahora la copia se envía VACÍA y el servidor no
   * tiene nada que Etiquetar. La ancla es la tira que convierte `sinTocar` en casillas vacías.
   */
  it("el alta desde el catálogo devuelve al maestro las casillas que la finca no escribió", () => {
    expect(tab).toContain("setCopiadoDelMaestro(Object.fromEntries(");
    expect(tab).toContain("crudeProteinPct: texto(item?.crudeProteinAsFedPct),");
    expect(tab).toContain('...Object.fromEntries(sinTocar.map((campo) => [campo, ""])),');
  });

  it("la cabecera no afirma alimentos sin el `Base` de todas las filas de alimento", () => {
    const puerta = "const hayBaseCurada = useMemo(() => allFoodRowsHaveBaseLabel(feedCatalog), [feedCatalog]);";
    expect(tab).toContain(puerta);
    expect(tab).toContain('{hayBaseCurada ? `${basesDelCatalogo} alimentos · ` : ""}');
    expect(ficha).toContain(puerta);
    // R-4 (ledger): la ancla literal `{hayBaseCurada ? <>` mudó con B-4; en la ficha la puerta vive
    // ahora en la frase compartida `explorarCatalogo`, que es lo que leen las dos superficies.
    expect(ficha).toContain("const explorarCatalogo = hayBaseCurada ?");
    // El gate débil ya no puede volver: `some` se abre con la primera fila curada de la tanda.
    expect(tab).not.toContain("feedCatalog.some((item) => Boolean(item.baseLabel?.trim()))");
    expect(ficha).not.toContain("feedCatalog.some((item) => Boolean(item.baseLabel?.trim()))");
  });
});
