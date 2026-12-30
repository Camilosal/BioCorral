import { db } from "@/db";
import { feedInventory, feedMovements, transactions } from "@/db/schema";
import { eq, inArray, and } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { getFeedInventoryProjection } from "@/lib/feeding/inventory";
import { withApiHandler, safeParseJson, ApiHttpError } from "@/lib/api-handler";
import { deleteTransactionsAndUnpaidAccounts } from "@/lib/financial-records";
import {
  currentFeedCategory,
  currentFeedType,
  inferFeedCatalogGroup,
  normalizeFeedCatalogGroup,
  normalizeFeedCategory,
  normalizeFeedType,
} from "@/lib/feed-classification";
import { parseOptionalNutrientDecimal, parseOptionalPercent } from "@/lib/feeding/ration";
import {
  findByIdInCatalog,
  inferDefaultImageByFeed,
  inferDefaultSpeciesByFeed,
  normalizeFeedImageUrl,
  normalizeFeedSpeciesList,
  normalizeRegionalNamesList,
  type StandardFeedItem,
} from "@/lib/feeding/standard-feed-catalog";
import { getFeedMasterSnapshot } from "@/lib/feeding/feed-master-repository";
import { getSessionUser } from "@/lib/auth";
import { canPerformAction } from "@/lib/rbac";

export const dynamic = "force-dynamic";

const ALLOWED_SANITARY_STATUSES = new Set(["CONDICIONAL", "RESTRINGIDO", "NO USAR"]);

/**
 * Qué campos de la ficha digito de verdad el productor, y con qué clave los lee el motor.
 *
 * Esta marca es la única autoridad que tiene una fila vinculada para contradecir al catálogo: `prepararCandidatos`
 * y `resolveEffectiveFeedProfile` consultan el espejo de bodega primero porque la granja lo declaró suyo
 * (`profile_source[campo] === "ficha"`) y después porque el maestro no publicó ese número. La proteína se digita
 * tal cual (`crude_protein_pct`) pero el nutriente que decide la mezcla es su versión en materia seca, que es la
 * clave que consulta el motor.
 */
const CAMPO_DIGITADO: ReadonlyArray<[clave: string, columna: string]> = [
  ["dryMatterPct", "dryMatterPct"],
  ["crudeProteinDmPct", "crudeProteinPct"],
  ["energyKcalKgDm", "energyKcalKgDm"],
  ["calciumDmPct", "calciumDmPct"],
  ["availablePhosphorusDmPct", "availablePhosphorusDmPct"],
  ["lysineDigDmPct", "lysineDigDmPct"],
  ["metCysDigDmPct", "metCysDigDmPct"],
  ["crudeFiberDmPct", "crudeFiberDmPct"],
];

/**
 * Dueño de cada número tras una escritura. `undefined` = no enviado, así que no se toca la atribución; cadena
 * vacía = borrado, y un borrado devuelve el campo al maestro. Se pasa `guardada` nula en el alta.
 */
function fuenteTrasEditar(
  guardada: Record<string, string> | null | undefined,
  enviados: Record<string, unknown>,
): Record<string, string> {
  const salida: Record<string, string> = { ...(guardada ?? {}) };
  for (const [clave, columna] of CAMPO_DIGITADO) {
    const valor = enviados[columna];
    if (valor === undefined) continue;
    if (String(valor).trim() === "") delete salida[clave];
    else salida[clave] = "ficha";
  }
  return salida;
}

function validateExtraNutritionFields(body: Record<string, unknown>) {
  const energy =
    body.energyKcalKgDm === undefined
      ? undefined
      : parseOptionalNutrientDecimal(body.energyKcalKgDm, "La energía metabolizable (EM)", { max: 9000 });
  if (energy && "error" in energy) return { error: energy.error };

  const calcium =
    body.calciumDmPct === undefined ? undefined : parseOptionalPercent(body.calciumDmPct, "El calcio (% MS)");
  if (calcium && "error" in calcium) return { error: calcium.error };

  const phosphorus =
    body.availablePhosphorusDmPct === undefined
      ? undefined
      : parseOptionalPercent(body.availablePhosphorusDmPct, "El fósforo disponible (% MS)");
  if (phosphorus && "error" in phosphorus) return { error: phosphorus.error };

  const lysine =
    body.lysineDigDmPct === undefined ? undefined : parseOptionalPercent(body.lysineDigDmPct, "La lisina digestible (% MS)");
  if (lysine && "error" in lysine) return { error: lysine.error };

  const metCys =
    body.metCysDigDmPct === undefined ? undefined : parseOptionalPercent(body.metCysDigDmPct, "Metionina+Cistina (% MS)");
  if (metCys && "error" in metCys) return { error: metCys.error };

  const fiber =
    body.crudeFiberDmPct === undefined ? undefined : parseOptionalPercent(body.crudeFiberDmPct, "La fibra bruta (% MS)");
  if (fiber && "error" in fiber) return { error: fiber.error };

  const rawSanitary =
    body.sanitaryStatus === undefined || body.sanitaryStatus === null || body.sanitaryStatus === ""
      ? undefined
      : String(body.sanitaryStatus).trim().toUpperCase();
  if (rawSanitary !== undefined && !ALLOWED_SANITARY_STATUSES.has(rawSanitary)) {
    return { error: "Estado sanitario no reconocido. Usa CONDICIONAL, RESTRINGIDO o NO USAR." };
  }

  return { energy, calcium, phosphorus, lysine, metCys, fiber, sanitaryStatus: rawSanitary };
}

// GET - feed inventory contains stock costs and supplier data, so it is private.
export const GET = withApiHandler(async (req: NextRequest) => {
  const { searchParams } = new URL(req.url);
  const days = parseInt(searchParams.get("days") || "30", 10);
  const items = await getFeedInventoryProjection(days);

  const user = await getSessionUser();
  const canSeeCosts = canPerformAction(user?.role, "finance:read");
  const visibleItems = canSeeCosts
    ? items
    : items.map((item) => ({ ...item, costPerUnit: null, supplier: null }));

  // Contrato histórico del endpoint: array plano de alimentos.
  return NextResponse.json(visibleItems);
});

/**
 * El CHECK de la BD cierra los valores de `row_role`, pero no hay nada que impida ligar una bodega a
 * una fila `condicion` o `referencia`: el filtro solo vive en el picker, así que se valida también en el
 * borde. Una bodega ligada por API a una fila así queda sin `<option>` que la muestre y ya no hay
 * pantalla desde donde deshacer el vínculo. El bloqueo sanitario va antes —es la razón que el catálogo
 * declara hoy para las nueve filas no `alimento`— y este guard cierra el caso restante: advertencia
 * curada con estado `CONDICIONAL`, que no está bloqueada pero tampoco es de comer.
 */
/** La razón por la que el maestro no ofrece esta fila, o `null` si se puede usar. */
function motivoPorRol(item: StandardFeedItem | null): string | null {
  if (!item || item.rowRole === "alimento") return null;
  return (
    item.stateNote?.trim() ||
    item.risks?.trim() ||
    item.compositionNotes?.trim() ||
    (item.rowRole === "referencia" ? "fila de comparación, no se ofrece de comer" : "advertencia sanitaria")
  );
}

function rechazoPorRol(item: StandardFeedItem | null): NextResponse | null {
  const motivo = motivoPorRol(item);
  if (!motivo) return null;
  return NextResponse.json({ error: `${item?.name} no se ofrece como alimento: ${motivo}` }, { status: 400 });
}

export const POST = withApiHandler(async (req: NextRequest) => {
  const body = await safeParseJson(req);
  if (!body || typeof body !== "object") return NextResponse.json({ error: "Cuerpo inválido" }, { status: 400 });

  const requestedStdId = typeof body.standardCatalogId === "string" ? body.standardCatalogId.trim() : "";
  const { items: feedCatalog } = await getFeedMasterSnapshot();
  const standardItem = requestedStdId ? findByIdInCatalog(feedCatalog, requestedStdId) : null;
  if (requestedStdId && !standardItem) {
    return NextResponse.json({ error: `Ingrediente base '${requestedStdId}' no encontrado en el catálogo estandarizado.` }, { status: 400 });
  }
  if (standardItem?.isBlocked) {
    return NextResponse.json(
      { error: `Ingrediente bloqueado (NO USAR): ${standardItem.name}. ${standardItem.risks || standardItem.preparation || ""}`.trim() },
      { status: 400 },
    );
  }

  const porRol = rechazoPorRol(standardItem);
  if (porRol) return porRol;

  // Lo que la granja no digita no se copia: se lee del maestro al calcular. Guardar la copia acá es lo que
  // producía la segunda tabla de números que nunca nadie mantuvo.
  const dryMatterInput = body.dryMatterPct;
  const proteinInput = body.crudeProteinPct;

  const dryMatter = parseOptionalPercent(dryMatterInput, "La materia seca", { positive: true });
  if ("error" in dryMatter) return NextResponse.json({ error: dryMatter.error }, { status: 400 });
  const protein = parseOptionalPercent(proteinInput, "La proteína cruda");
  if ("error" in protein) return NextResponse.json({ error: protein.error }, { status: 400 });

  const extra = validateExtraNutritionFields(body);
  if ("error" in extra) return NextResponse.json({ error: extra.error }, { status: 400 });
  const resolvedSanitary = extra.sanitaryStatus ?? standardItem?.sanitaryStatus ?? null;
  const esClaseDelMaestro = standardItem !== null;
  if (resolvedSanitary === "NO USAR") {
    return NextResponse.json(
      { error: "No se puede registrar un alimento con estado sanitario NO USAR." },
      { status: 400 },
    );
  }

  const initialStock = Number(body.currentStock ?? 0);
  if (!Number.isFinite(initialStock) || initialStock < 0) {
    return NextResponse.json({ error: "Stock inicial inválido" }, { status: 400 });
  }
  // CLASIFICACIÓN — `drizzle/0080`. Una fila vinculada a una clase del maestro no guarda categoría ni tipo: los
  // copia el día de la compra y después se quedan solos. Medido el 30-dic sobre `el_gallinero`: 0 de 37 sacos
  // discrepaban del maestro el mismo día en que `drizzle/0079` movió IG-041 e IG-044 de «En Fresco» a
  // «Preparados»; el día siguiente, cualquier saco de esas dos clases habría servido forraje que no es forraje.
  // Las columnas siguen existiendo para el alimento propio de la finca (`standard_catalog_id is null`), que no
  // tiene clase en ningún lado y necesita decir algo. Quien lee: `resolveEffectiveFeedProfile` y `leerDespensa`.
  const rawCategory = esClaseDelMaestro ? null : normalizeFeedCategory(body.category);
  const rawFeedType = esClaseDelMaestro ? null : normalizeFeedType(body.feedType);
  if (!esClaseDelMaestro) {
    if (!rawCategory) return NextResponse.json({ error: "Categoría de alimento no reconocida. Revisa el catálogo de categorías." }, { status: 400 });
    if (!rawFeedType) return NextResponse.json({ error: "Tipo de alimento no reconocido. Revisa el catálogo de tipos." }, { status: 400 });
  }
  const category = rawCategory ? (currentFeedCategory(rawCategory) ?? rawCategory) : null;
  const feedType = rawFeedType ? (currentFeedType(rawFeedType) ?? rawFeedType) : null;
  const feedName = (typeof body.name === "string" && body.name.trim()) ? body.name.trim() : standardItem?.name || "";

  const imageCheck = normalizeFeedImageUrl(body.imageUrl);
  if (imageCheck.error) {
    return NextResponse.json({ error: imageCheck.error }, { status: 400 });
  }
  // Especies: `target_species_json` del maestro gobierna una fila vinculada (`resolveEffectiveFeedProfile`), así
  // que guardar además la lista del saco era el segundo sitio donde había que curar lo mismo.
  const allowedSpecies = esClaseDelMaestro
    ? null
    : normalizeFeedSpeciesList(body.allowedSpecies ?? body.targetSpecies);

  // Descripción e imagen: se guarda solo lo que la finca escribio, nunca el texto del maestro. Medido: las 25
  // descripciones «distintas» de los sacos eran texto de máquina (`Origen/especie: …` o «Alimento registrado en
  // inventario» …) de versiones viejas del catálogo, no notas del productor; guardadas, tapaban la ficha curada.
  const rawDescription =
    typeof body.description === "string" ? body.description.trim().slice(0, 2000) : "";
  const description = rawDescription || null;
  const imageUrl = imageCheck.value || null;

  const declarados = fuenteTrasEditar(null, body);
  const [created] = await db.transaction(async (tx) => {
    const [row] = await tx.insert(feedInventory).values({
      name: feedName,
      category,
      feedType,
      unit: body.unit || standardItem?.defaultUnit || "kg",
      currentStock: initialStock.toFixed(5),
      minStock: body.minStock || "0",
      costPerUnit: body.costPerUnit || "0",
      supplier: body.supplier || null,
      dryMatterPct: dryMatter.value,
      crudeProteinPct: protein.value,
      standardCatalogId: standardItem?.id ?? null,
      sanitaryStatus: extra.sanitaryStatus ?? null,
      energyKcalKgDm: extra.energy?.value ?? null,
      calciumDmPct: extra.calcium?.value ?? null,
      availablePhosphorusDmPct: extra.phosphorus?.value ?? null,
      lysineDigDmPct: extra.lysine?.value ?? null,
      metCysDigDmPct: extra.metCys?.value ?? null,
      crudeFiberDmPct: extra.fiber?.value ?? null,
      profileSource: declarados,
      allowedSpecies,
      imageUrl,
      description,
    }).returning();
    if (initialStock > 0) {
      await tx.insert(feedMovements).values({
        feedId: row.id,
        quantity: initialStock.toFixed(5),
        isEntry: true,
        movementType: "ajuste",
        autoGenerated: false,
        date: new Date().toISOString().slice(0, 10),
        notes: "Stock inicial del alimento",
      });
    }
    return [row];
  });
  return NextResponse.json(created, { status: 201 });
});

export const PUT = withApiHandler(async (req: NextRequest) => {
  const body = await safeParseJson(req);
  if (!body || typeof body !== "object") return NextResponse.json({ error: "Cuerpo inválido" }, { status: 400 });
  if (!body.id) return NextResponse.json({ error: "ID requerido" }, { status: 400 });

  const requestedStdId =
    body.standardCatalogId === undefined
      ? undefined
      : typeof body.standardCatalogId === "string" && body.standardCatalogId.trim()
        ? body.standardCatalogId.trim()
        : null;
  const { items: feedCatalog } = await getFeedMasterSnapshot();
  const standardItem = requestedStdId ? findByIdInCatalog(feedCatalog, requestedStdId) : null;
  if (requestedStdId && !standardItem) {
    return NextResponse.json({ error: `Ingrediente base '${requestedStdId}' no encontrado en el catálogo estandarizado.` }, { status: 400 });
  }
  if (standardItem?.isBlocked) {
    return NextResponse.json(
      { error: `Ingrediente bloqueado (NO USAR): ${standardItem.name}. ${standardItem.risks || standardItem.preparation || ""}`.trim() },
      { status: 400 },
    );
  }

  const porRol = rechazoPorRol(standardItem);
  if (porRol) return porRol;

  const dryMatter = body.dryMatterPct === undefined ? undefined : parseOptionalPercent(body.dryMatterPct, "La materia seca", { positive: true });
  if (dryMatter && "error" in dryMatter) return NextResponse.json({ error: dryMatter.error }, { status: 400 });
  const protein = body.crudeProteinPct === undefined ? undefined : parseOptionalPercent(body.crudeProteinPct, "La proteína cruda");
  if (protein && "error" in protein) return NextResponse.json({ error: protein.error }, { status: 400 });
  const extra = validateExtraNutritionFields(body);
  if ("error" in extra) return NextResponse.json({ error: extra.error }, { status: 400 });
  if (extra.sanitaryStatus === "NO USAR") {
    return NextResponse.json({ error: "No se permite estado sanitario NO USAR." }, { status: 400 });
  }

  const parsedCategory = body.category == null ? undefined : normalizeFeedCategory(body.category);
  const parsedFeedType = body.feedType == null ? undefined : normalizeFeedType(body.feedType);
  if (body.category != null && !parsedCategory) {
    return NextResponse.json({ error: "Categoría de alimento no reconocida. Revisa el catálogo de categorías." }, { status: 400 });
  }
  if (body.feedType != null && !parsedFeedType) {
    return NextResponse.json({ error: "Tipo de alimento no reconocido. Revisa el catálogo de tipos." }, { status: 400 });
  }
  const requestedCategory = parsedCategory ? (currentFeedCategory(parsedCategory) ?? parsedCategory) : undefined;
  const requestedFeedType = parsedFeedType ? (currentFeedType(parsedFeedType) ?? parsedFeedType) : undefined;
  const imageCheck = body.imageUrl === undefined ? undefined : normalizeFeedImageUrl(body.imageUrl);
  if (imageCheck?.error) {
    return NextResponse.json({ error: imageCheck.error }, { status: 400 });
  }
  const hasExplicitSpecies = body.allowedSpecies !== undefined || body.targetSpecies !== undefined;
  const requestedSpecies = hasExplicitSpecies
    ? normalizeFeedSpeciesList(body.allowedSpecies ?? body.targetSpecies)
    : undefined;
  const requestedDescription =
    body.description === undefined
      ? undefined
      : typeof body.description === "string" && body.description.trim()
        ? body.description.trim().slice(0, 2000)
        : null;

  const [updated] = await db.transaction(async (tx) => {
    const [existing] = await tx.select().from(feedInventory).where(eq(feedInventory.id, body.id)).for("update");
    if (!existing) return [];
    if (requestedStdId === undefined && existing.standardCatalogId) {
      // Un PUT que no menciona el vínculo conserva el id guardado, así que ese id también tiene que
      // pasar el guard: sin esto, basta editar el nombre de una fila vinculada antes de que el
      // maestro la degradara para volver a escribir su ficha como si fuera un alimento.
      const vinculoGuardado = findByIdInCatalog(feedCatalog, existing.standardCatalogId);
      if (vinculoGuardado?.isBlocked) {
        throw new ApiHttpError(
          400,
          `Ingrediente bloqueado (NO USAR): ${vinculoGuardado.name}. ${vinculoGuardado.risks || vinculoGuardado.preparation || ""}`.trim(),
        );
      }
      const motivo = motivoPorRol(vinculoGuardado);
      if (motivo) {
        throw new ApiHttpError(400, `${vinculoGuardado?.name} no se ofrece como alimento: ${motivo}`);
      }
    }
    if (body.unit != null && body.unit !== existing.unit) {
      const [history] = await tx.select({ id: feedMovements.id }).from(feedMovements)
        .where(eq(feedMovements.feedId, existing.id)).limit(1);
      if (history || Number(existing.currentStock) !== 0) {
        throw new ApiHttpError(409, "No se puede cambiar la unidad de un alimento con stock o movimientos; crea otro alimento para la nueva presentación.");
      }
    }
    const nextStock = body.currentStock != null ? Number(body.currentStock) : Number(existing.currentStock);
    if (!Number.isFinite(nextStock) || nextStock < 0) throw new Error("Stock inválido");
    const previousStock = Number(existing.currentStock);
    const nextName = body.name ?? existing.name;
    // La clase del alimento vive en el maestro mientras el saco está vinculado. Al desvincular, el maestro deja
    // de leerse, así que ÉSTE es el momento de copiar su clase al saco: borrarla devolvería un alimento propio
    // de la finca sin categoría, y el forraje dejaría de contar como forraje.
    const maestroQueSeSuelta =
      requestedStdId === null && existing.standardCatalogId
        ? findByIdInCatalog(feedCatalog, existing.standardCatalogId)
        : null;
    const quedaVinculado = (requestedStdId === undefined ? existing.standardCatalogId : requestedStdId) != null;
    const nextCategory = quedaVinculado
      ? null
      : requestedCategory ?? existing.category ?? maestroQueSeSuelta?.defaultCategory ?? "Preparados";
    const nextFeedType = quedaVinculado
      ? null
      : requestedFeedType ?? existing.feedType ?? maestroQueSeSuelta?.defaultFeedType ?? "Otro";
    const [row] = await tx.update(feedInventory).set({
      name: nextName,
      category: nextCategory,
      feedType: nextFeedType,
      unit: body.unit ?? existing.unit,
      currentStock: nextStock.toFixed(5),
      minStock: body.minStock ?? existing.minStock,
      costPerUnit: body.costPerUnit ?? existing.costPerUnit,
      supplier: body.supplier !== undefined ? body.supplier : existing.supplier,
      dryMatterPct: dryMatter === undefined ? existing.dryMatterPct : dryMatter.value,
      crudeProteinPct: protein === undefined ? existing.crudeProteinPct : protein.value,
      standardCatalogId: requestedStdId === undefined ? existing.standardCatalogId : requestedStdId,
      // Estado sanitario del lote: lo declara la finca. El veredicto del maestro se lee aparte y manda cuando el
      // saco calla, así que ya no se copia acá (copiarlo era lo que congelaba un retiro ya levantado).
      sanitaryStatus: extra.sanitaryStatus !== undefined ? extra.sanitaryStatus : existing.sanitaryStatus,
      energyKcalKgDm: extra.energy === undefined ? existing.energyKcalKgDm : extra.energy.value,
      calciumDmPct: extra.calcium === undefined ? existing.calciumDmPct : extra.calcium.value,
      availablePhosphorusDmPct: extra.phosphorus === undefined ? existing.availablePhosphorusDmPct : extra.phosphorus.value,
      lysineDigDmPct: extra.lysine === undefined ? existing.lysineDigDmPct : extra.lysine.value,
      metCysDigDmPct: extra.metCys === undefined ? existing.metCysDigDmPct : extra.metCys.value,
      crudeFiberDmPct: extra.fiber === undefined ? existing.crudeFiberDmPct : extra.fiber.value,
      profileSource:
        requestedStdId === null
          ? existing.profileSource
          : fuenteTrasEditar(existing.profileSource, body),
      // Especies: las de una clase del maestro están EN la clase (`target_species_json`). El saco solo guarda
      // las suyas cuando la clase no existe.
      allowedSpecies: quedaVinculado
        ? null
        : requestedSpecies ?? existing.allowedSpecies ?? maestroQueSeSuelta?.targetSpecies ?? null,
      // Foto y nota son de la finca; la ilustración y la descripción curada se leen del maestro al pintar.
      imageUrl: imageCheck !== undefined ? imageCheck.value : existing.imageUrl,
      description: requestedDescription !== undefined ? requestedDescription : existing.description,
      updatedAt: new Date(),
    }).where(eq(feedInventory.id, body.id)).returning();

    if (Math.abs(nextStock - previousStock) >= 0.000005) {
      const delta = nextStock - previousStock;
      await tx.insert(feedMovements).values({
        feedId: existing.id,
        quantity: Math.abs(delta).toFixed(5),
        isEntry: delta > 0,
        movementType: "ajuste",
        autoGenerated: false,
        date: new Date().toISOString().slice(0, 10),
        notes: "Ajuste manual del stock desde el catálogo de alimentos",
      });
    }
    return [row];
  });

  if (!updated) return NextResponse.json({ error: "No encontrado" }, { status: 404 });

  return NextResponse.json(updated);
});

export const DELETE = withApiHandler(async (req: NextRequest) => {
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "ID requerido" }, { status: 400 });

  await db.transaction(async (tx) => {
    const [feed] = await tx.select().from(feedInventory).where(eq(feedInventory.id, id)).for("update");
    if (!feed) throw new Error("No encontrado");
    // Remove linked expense transactions of its movements
    const movs = await tx.select({ id: feedMovements.id }).from(feedMovements).where(eq(feedMovements.feedId, id));
    const movIds = movs.map((m) => m.id);
    if (movIds.length > 0) {
      await deleteTransactionsAndUnpaidAccounts(
        tx,
        and(eq(transactions.sourceType, "alimento"), inArray(transactions.sourceId, movIds)),
      );
    }

    await tx.delete(feedMovements).where(eq(feedMovements.feedId, id));
    await tx.delete(feedInventory).where(eq(feedInventory.id, id));
  });
  return NextResponse.json({ ok: true });
});
