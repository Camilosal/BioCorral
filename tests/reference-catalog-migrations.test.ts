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

  it("0061 acota el ciclo de vida, retira formulation_status y deja el historial fuera del alcance de la granja", async () => {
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

    const tablas = await controlDb.execute(sql.raw(
      `SELECT relname, relrowsecurity, relforcerowsecurity FROM pg_class
        WHERE relname IN ('feed_master_edits', 'feed_master_notices') ORDER BY relname`,
    ));
    const aislamiento = (tablas.rows as unknown as Array<{
      relname: string; relrowsecurity: boolean; relforcerowsecurity: boolean;
    }>).map((r) => [r.relname, r.relrowsecurity, r.relforcerowsecurity] as const);
    // La asimetría es deliberada y así se fija: avisos es tabla de granja (RLS forzado, como las otras
    // ~78 del repo) e historia es registro de plataforma sin `farm_id`, cuyo control es el REVOKE — el
    // mismo criterio de 0057 para las globales. Si alguien le pone RLS a la historia, el pool de control
    // deja de verla y el PATCH falla sin decir por qué.
    expect(aislamiento).toEqual([
      ["feed_master_edits", false, false],
      ["feed_master_notices", true, true],
    ]);

    const privilegios = await controlDb.execute(sql.raw(
      `SELECT c.relname, r.rolname, has_table_privilege(r.rolname, c.oid, 'INSERT') AS i,
              has_table_privilege(r.rolname, c.oid, 'UPDATE') AS u,
              has_table_privilege(r.rolname, c.oid, 'SELECT') AS s
        FROM pg_class c CROSS JOIN pg_roles r
        WHERE c.relname IN ('feed_master_edits', 'feed_master_notices')
          AND r.rolname IN ('gallinero_tenant_role', 'gallinero_control_role')
        ORDER BY c.relname, r.rolname`,
    ));
    // `rows` ya es un arreglo de registros: compararlo directo evita el cast y sigue fijando el mismo
    // contrato exacto (cuatro filas, en este orden, con estos booleans).
    expect(privilegios.rows).toEqual([
      // El historial es interno de plataforma: la granja no ve ni escribe una sola fila.
      { relname: "feed_master_edits", rolname: "gallinero_control_role", i: true, u: true, s: true },
      { relname: "feed_master_edits", rolname: "gallinero_tenant_role", i: false, u: false, s: false },
      { relname: "feed_master_notices", rolname: "gallinero_control_role", i: true, u: true, s: true },
      // El aviso sí mira a la granja: lee y acusa, nunca crea.
      { relname: "feed_master_notices", rolname: "gallinero_tenant_role", i: false, u: true, s: true },
    ]);
  });

  it("0061 deja el historial sin clave foránea hacia users, que bloquearía la baja de la granja", async () => {
    // Ningún otro test lo defendería: users.farm_id es NOT NULL, así que una FK aquí convierte cada
    // edición en un hijo sin farm_id de una tabla de granja, y prepare_farm_lifecycle_purge
    // (drizzle/0036:293-300) rechaza esa granja para siempre con FARM_LIFECYCLE_CROSS_TENANT_REFERENCE.
    const fks = await controlDb.execute(sql.raw(
      `SELECT conname FROM pg_constraint
        WHERE conrelid = 'public.feed_master_edits'::regclass AND contype = 'f'`,
    ));
    expect((fks.rows as unknown as Array<{ conname: string }>).map((r) => r.conname)).toEqual([]);
  });

  it("0061 fuerza RLS en los avisos y les da a la tabla el trato del purgador de granjas", async () => {
    const politicas = await controlDb.execute(sql.raw(
      `SELECT policyname, cmd, roles::text, qual FROM pg_policies
        WHERE tablename = 'feed_master_notices' ORDER BY policyname`,
    ));
    const filas = politicas.rows as unknown as Array<{ policyname: string; qual: string }>;
    expect(filas.map((p) => p.policyname)).toEqual(
      ["feed_master_notices_control_scope", "lifecycle_purger_scope", "tenant_isolation_policy"],
    );
    // Por nombre y no por índice: la tercera política es el scope del purgador (0036) y añade una
    // posición; lo que se fija es qué qual tiene cada política, no en qué fila llegó.
    const qual = Object.fromEntries(filas.map((p) => [p.policyname, p.qual]));
    expect(qual["feed_master_notices_control_scope"], "sin esta política, escribir el aviso desde plataforma es 0 filas")
      .toBe("true");
    expect(qual["lifecycle_purger_scope"]).toBe("true");
    expect(qual["tenant_isolation_policy"]).toContain("app.current_farm_id");

    const rls = await controlDb.execute(sql.raw(
      `SELECT relrowsecurity, relforcerowsecurity FROM pg_class WHERE relname = 'feed_master_notices'`,
    ));
    expect((rls.rows as unknown as Array<{ relrowsecurity: boolean; relforcerowsecurity: boolean }>)[0])
      .toEqual({ relrowsecurity: true, relforcerowsecurity: true });

    // El purgador (0036) es SECURITY DEFINER y barre esta tabla desde su inventario dinámico de farm_id:
    // sin DELETE y sin la política de arriba, la baja de una granja se cae a
    // `permission denied for table feed_master_notices`; sin el guard, acepta escrituras a mitad de la baja.
    const purgador = await controlDb.execute(sql.raw(
      `SELECT has_table_privilege('gallinero_farm_purger', 'public.feed_master_notices', 'DELETE') AS d,
              (SELECT count(*)::int FROM pg_trigger t
                WHERE t.tgrelid = 'public.feed_master_notices'::regclass AND NOT t.tgisinternal) AS guardas`,
    ));
    expect((purgador.rows as unknown as Array<{ d: boolean; guardas: string | number }>)[0])
      .toEqual({ d: true, guardas: 1 });
  });
});
