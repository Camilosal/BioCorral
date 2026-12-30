import { afterAll, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import { controlDb } from "@/db/control";
import { icaVademecumItems, epidemiologicalAlerts, normativeCatalogItems, divipolaMunicipalities, feedMasterItems } from "@/db/schema";
import { FEED_STATUS_VALUES } from "@/lib/feeding/feed-master-vocab";

const divipolaRow = {
  daneCode: "99999",
  departmentCode: "99",
  department: "Prueba",
  municipality: "Municipio Prueba",
  region: "Andina",
  // numeric se inserta como string (node-postgres devuelve string; el repositorio convierte con Number(...))
  latitude: "4.5",
  longitude: "-75.1",
  altitudeMeters: 1000,
  thermalFloor: "Templado",
  avgTempC: "22.5",
  avgHumidityPct: 70,
  nearestMarketHub: "Hub",
  status: "published",
  syncedAt: null,
};

const normativeRow = {
  id: "mig-test-norm-1",
  code: "NTC TEST",
  kind: "norma",
  kindLabel: "Requisito legal obligatorio",
  legalBinding: "obligatoria_legal",
  authority: "ICA",
  jurisdiction: "Colombia",
  title: "Norma de prueba",
  version: "2026",
  applicableScope: "Prueba",
  publishedAt: null,
  effectiveFrom: null,
  lastVerifiedAt: null,
  verifiedBy: null,
  verificationStatus: "pendiente",
  verificationNote: null,
  sourceKind: "portal_oficial",
  updateFrequencyLabel: "Semanal",
  speciesJson: ["gallina"],
  module: "sanidad",
  moduleLabel: "Sanidad",
  appRoute: "/sanidad",
  appRouteLabel: "Ir a Sanidad",
  sourceUrl: "https://www.ica.gov.co",
  sourceLabel: "ICA",
  summary: "Resumen de prueba",
  keyReferencesJson: [],
  complianceChecklistJson: [],
  ginaPromptsJson: [],
  isMaster: true,
  status: "published",
  syncedAt: null,
};

describe("Migraciones de catálogos de referencia (controlDb)", () => {
  afterAll(async () => {
    // Convención del archivo: toda la limpieza de fixtures va en afterAll, no
    // inline en el cuerpo del test — un fallo a mitad de assertions no deja
    // residuos (IG-900 incluido). allSettled para que un fallo borrando una
    // tabla no impida limpiar las demás, PERO los rechazos se inspeccionan y
    // se agregan en un error al final del hook: limpieza silenciosa no es
    // limpieza — un fixture que sobrevive contamina archivos posteriores.
    const limpieza = [
      { label: "ica_vademecum_items mig-test-ica-1", op: () => controlDb.delete(icaVademecumItems).where(eq(icaVademecumItems.id, "mig-test-ica-1")) },
      { label: "epidemiological_alerts mig-test-epi-1", op: () => controlDb.delete(epidemiologicalAlerts).where(eq(epidemiologicalAlerts.id, "mig-test-epi-1")) },
      { label: "normative_catalog_items mig-test-norm-1", op: () => controlDb.delete(normativeCatalogItems).where(eq(normativeCatalogItems.id, normativeRow.id)) },
      { label: "divipola_municipalities 99999", op: () => controlDb.delete(divipolaMunicipalities).where(eq(divipolaMunicipalities.daneCode, divipolaRow.daneCode)) },
      { label: "feed_master_items IG-900", op: () => controlDb.execute(sql.raw(`DELETE FROM feed_master_items WHERE id = 'IG-900'`)) },
    ];
    const resultados = await Promise.allSettled(limpieza.map((l) => l.op()));
    const fallos = resultados.flatMap((r, i) =>
      r.status === "rejected"
        ? [`${limpieza[i].label}: ${r.reason instanceof Error ? r.reason.message : String(r.reason)}`]
        : [],
    );
    if (fallos.length > 0) {
      throw new Error(`Limpieza de fixtures de catálogo falló en ${fallos.length}/${limpieza.length}:\n${fallos.join("\n")}`);
    }
  });

  it("expone las tablas ica_vademecum_items y epidemiological_alerts con round-trip básico", async () => {
    const row = {
      id: "mig-test-ica-1",
      commercialName: "Producto de prueba",
      activeIngredient: "Principio",
      icaRegistration: "Reg. ICA 0000-TEST",
      laboratory: "Lab",
      category: "antibiotico",
      speciesJson: ["gallina"],
      route: "agua_bebida",
      withdrawalDaysMeat: 1,
      withdrawalDaysEggs: 1,
      contraindicatedInLayingHens: false,
      notes: "",
      status: "published",
      syncedAt: null,
    };
    await controlDb.insert(icaVademecumItems).values(row);
    const alert = {
      id: "mig-test-epi-1",
      department: "Cundinamarca",
      disease: "Prueba",
      speciesAffectedJson: ["gallina"],
      riskLevel: "medio",
      authority: "ICA",
      resolutionRef: "Res. test",
      recommendation: "Recomendación de prueba",
      active: true,
      status: "published",
      syncedAt: null,
    };
    await controlDb.insert(epidemiologicalAlerts).values(alert);

    const [foundItem] = await controlDb
      .select()
      .from(icaVademecumItems)
      .where(eq(icaVademecumItems.id, row.id));
    const [foundAlert] = await controlDb
      .select()
      .from(epidemiologicalAlerts)
      .where(eq(epidemiologicalAlerts.id, alert.id));
    expect(foundItem?.commercialName).toBe("Producto de prueba");
    expect(foundAlert?.department).toBe("Cundinamarca");

    await controlDb.delete(icaVademecumItems).where(eq(icaVademecumItems.id, row.id));
    await controlDb.delete(epidemiologicalAlerts).where(eq(epidemiologicalAlerts.id, alert.id));
  });

  it("expone la tabla normative_catalog_items con round-trip básico", async () => {
    await controlDb.insert(normativeCatalogItems).values(normativeRow);

    const [found] = await controlDb
      .select()
      .from(normativeCatalogItems)
      .where(eq(normativeCatalogItems.id, normativeRow.id));
    expect(found?.code).toBe("NTC TEST");
    expect(found?.title).toBe("Norma de prueba");
    expect(found?.speciesJson).toEqual(["gallina"]);
    expect(found?.keyReferencesJson).toEqual([]);
    expect(found?.isMaster).toBe(true);
    expect(found?.status).toBe("published");
  });

  it("expone la tabla divipola_municipalities con round-trip básico", async () => {
    await controlDb.insert(divipolaMunicipalities).values(divipolaRow);

    const [found] = await controlDb
      .select()
      .from(divipolaMunicipalities)
      .where(eq(divipolaMunicipalities.daneCode, divipolaRow.daneCode));
    expect(found?.department).toBe("Prueba");
    expect(found?.municipality).toBe("Municipio Prueba");
    expect(found?.thermalFloor).toBe("Templado");
    expect(found?.status).toBe("published");
    // numeric devuelve string en node-postgres; el mapeo del repositorio convierte con Number(...)
    expect(Number(found?.latitude)).toBe(4.5);
    expect(Number(found?.longitude)).toBe(-75.1);
    expect(Number(found?.avgTempC)).toBe(22.5);
  });

  it("feed_master_items: round-trip con conversión numérica y jsonb", async () => {
    await controlDb.execute(
      sql.raw(
        `INSERT INTO feed_master_items (id, "group", name, sanitary_status, dry_matter_pct, target_species_json, regional_names_json, status)
         VALUES ('IG-900', 'Balanceados', 'Test fixture', 'CONDICIONAL', 86.3, '["gallina"]'::jsonb, '[]'::jsonb, 'published')
         ON CONFLICT (id) DO NOTHING`,
      ),
    );
    const rows = await controlDb
      .select()
      .from(feedMasterItems)
      .where(eq(feedMasterItems.id, "IG-900"));
    expect(rows).toHaveLength(1);
    expect(rows[0].dryMatterPct).toBe("86.3"); // numeric → string (patrón divipola)
    expect(rows[0].targetSpeciesJson).toEqual(["gallina"]);
    // Sin DELETE inline: la limpieza del fixture IG-900 vive en afterAll.
  });

  it("0061 acota el ciclo de vida del maestro y retira formulation_status", async () => {
    const columnas = await controlDb.execute(sql.raw(
      `SELECT column_name FROM information_schema.columns WHERE table_name = 'feed_master_items'`,
    ));
    // `as unknown as` en las proyecciones crudas: drizzle tipa `execute` como
    // QueryResult<Record<string, unknown>> y el cast directo al tipo del dominio rechaza solapar.
    const nombres = (columnas.rows as unknown as Array<{ column_name: string }>).map((r) => r.column_name);
    expect(nombres).not.toContain("formulation_status");

    const check = await controlDb.execute(sql.raw(
      `SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint
        WHERE conname = 'feed_master_items_status_chk'`,
    ));
    const def = String((check.rows as unknown as Array<{ def: string }>)[0]?.def ?? "");
    // Concordancia entre el CHECK de la BD y la lista de TypeScript: si una se mueve, esto se rompe.
    for (const estado of FEED_STATUS_VALUES) expect(def).toContain(`'${estado}'`);
    expect(def).not.toContain("'borrador'");
  });

  /**
   * 0074 borra las dos tablas que existían para vigilar las copias del maestro en la despensa. Se ancla la
   * ausencia, no la presencia: un `CREATE TABLE` reintroducido en una migración futura volvería a traer la
   * duplicidad que este commit elimina, y la prueba verde es lo único que lo denuncia antes del despliegue.
   * RLS, políticas, grants y el disparador del purgador de granjas caen con la tabla, así que no hay nada
   * que fijar de aislamiento aquí.
   */
  it("0074 retira la contabilidad de las copias del maestro", async () => {
    const tablas = await controlDb.execute(sql.raw(
      `SELECT relname FROM pg_class WHERE relname IN ('feed_master_edits', 'feed_master_notices')`,
    ));
    expect((tablas.rows as unknown as Array<{ relname: string }>).map((r) => r.relname)).toEqual([]);

    // Y la marca que declaraba «este número es copia del maestro» ya no puede existir: `drizzle/0080` borró la
    // columna entera, así que la invariant pasó de «ninguna fila la usa» a «no hay dónde guardarla». Fijada por
    // ausencia —un `ADD COLUMN` reintroducido en una migración futura vuelve a traer la duplicidad, y esta prueba
    // es lo único que lo denuncia antes del despliegue.
    const copias = await controlDb.execute(sql.raw(
      `SELECT attname FROM pg_attribute
        WHERE attrelid = 'feed_inventory'::regclass AND attnum > 0 AND NOT attisdropped
          AND attname IN ('nutrition_profile', 'catalog_group', 'regional_names', 'max_inclusion_pct')
        ORDER BY attname`,
    ));
    expect((copias.rows as unknown as Array<{ attname: string }>).map((r) => r.attname)).toEqual([]);
  });
});
