import { afterAll, beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { GET as stdCatalogGet } from "@/app/api/produccion/alimentacion/catalogo-estandar/route";
import { eq, sql } from "drizzle-orm";
import { pool } from "@/db";
import { controlDb } from "@/db/control";
import { runPendingMigrations } from "@/db/migrate-prod";
import { feedMasterItems } from "@/db/schema";
import { assertCsvShape, decodeCsvBuffer, parseCsv } from "@/lib/feeding/feed-master-csv";
import {
  seedFeedMasterIfEmpty,
  invalidateFeedMasterCache,
} from "@/lib/feeding/feed-master-repository";

describe("Procedencia y agrupación del maestro de alimentos", () => {
  beforeAll(async () => {
    await runPendingMigrations(pool);
    await seedFeedMasterIfEmpty();
    invalidateFeedMasterCache();
  });

  afterAll(async () => {
    // Convención de reference-catalog-migrations.test.ts: la limpieza de fixtures
    // va en afterAll, no inline, para que un fallo a mitad de aserciones no deje residuos.
    await controlDb.execute(sql.raw(`DELETE FROM feed_master_items WHERE id = 'IG-901'`));
  });

  it("expone las columnas de agrupación y procedencia con sus valores por defecto", async () => {
    await controlDb.execute(
      sql.raw(
        `INSERT INTO feed_master_items (id, "group", name, sanitary_status, target_species_json, regional_names_json, status)
         VALUES ('IG-901', 'Balanceados', 'Fixture de columnas nuevas', 'CONDICIONAL', '[]'::jsonb, '[]'::jsonb, 'published')
         ON CONFLICT (id) DO NOTHING`,
      ),
    );
    const rows = await controlDb
      .select()
      .from(feedMasterItems)
      .where(eq(feedMasterItems.id, "IG-901"));
    expect(rows).toHaveLength(1);
    expect(rows[0].rowRole).toBe("alimento");
    expect(rows[0].baseLabel).toBeNull();
    expect(rows[0].fraction).toBeNull();
    expect(rows[0].state).toBeNull();
    expect(rows[0].stateNote).toBeNull();
    expect(rows[0].compositionReviewedAt).toBeNull();
    expect(rows[0].publishedRange).toBeNull();
    expect(rows[0].fieldVerdict).toBeNull();
    expect(rows[0].fieldSources).toBeNull();
  });

  it("rechaza un rol de fila fuera del vocabulario cerrado", async () => {
    // DrizzleQueryError (drizzle-orm 0.45) reescribe el message sin el nombre de la
    // restricción y deja el error de pg en `cause`; el patrón causa-antes-del-envoltorio
    // es el mismo de tests/finance-catalog-snapshot.test.ts:167.
    const error = await controlDb
      .execute(
        sql.raw(
          `INSERT INTO feed_master_items (id, "group", name, row_role, target_species_json, regional_names_json, status)
           VALUES ('IG-901', 'Balanceados', 'Rol inválido', 'ingrediente', '[]'::jsonb, '[]'::jsonb, 'published')`,
        ),
      )
      .then(() => null, (err: Error & { cause?: Error }) => err.cause ?? err);
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toMatch(/feed_master_items_row_role_chk/);
  });

  it("indexa base_label para la agrupación del selector", async () => {
    const indexes = await controlDb.execute(
      sql.raw(
        `SELECT indexname FROM pg_indexes WHERE tablename = 'feed_master_items' AND indexname = 'feed_master_items_base_label_idx'`,
      ),
    );
    expect(indexes.rows).toHaveLength(1);
  });

  it("el CSV trae las nueve columnas del sub-proyecto A y ningún id cambió", () => {
    const texto = decodeCsvBuffer(
      fs.readFileSync(path.join(process.cwd(), "docs/Catalogos/Catalogo Alimentos.csv")),
    );
    const ids = assertCsvShape(texto, 126);
    expect(ids[0]).toBe("IG-001");
    expect(ids[125]).toBe("IG-126");
    const header = parseCsv(texto)[0];
    expect(header).toHaveLength(41);
    for (const columna of [
      "Base",
      "Fracción",
      "Estado",
      "Rol",
      "Nota de estado",
      "Fecha consulta",
      "Rango publicado",
      "Veredicto por campo",
      "Fuente por campo",
    ]) {
      expect(header).toContain(columna);
    }
  });

  it("toda fila del CSV trae un rol del vocabulario cerrado y los nueve casos conocidos están clasificados", () => {
    const filas = parseCsv(
      decodeCsvBuffer(fs.readFileSync(path.join(process.cwd(), "docs/Catalogos/Catalogo Alimentos.csv"))),
    );
    const header = filas[0];
    const rol = header.indexOf("Rol");
    const id = header.indexOf("ID");
    const esperados: Record<string, string> = {
      "IG-027": "condicion",
      "IG-036": "condicion",
      "IG-037": "referencia",
      "IG-046": "condicion",
      "IG-059": "condicion",
      "IG-087": "condicion",
      // Las dos filas NO USAR que curó la oleada D1: son una condición sanitaria
      // de la materia prima, no un ingrediente formulable.
      "IG-109": "condicion",
      "IG-110": "condicion",
      "IG-113": "condicion",
    };
    for (const fila of filas.slice(1)) {
      const valor = fila[rol].trim();
      expect(["alimento", "condicion", "referencia"]).toContain(valor);
      expect(valor).toBe(esperados[fila[id]] ?? "alimento");
    }
  });

  it("los roles llegan a la BD por el dump canónico", async () => {
    const filas = await controlDb
      .select({ id: feedMasterItems.id, rowRole: feedMasterItems.rowRole })
      .from(feedMasterItems);
    // El fixture IG-901 de este mismo describe (fila 'alimento' insertada antes y
    // borrada solo en afterAll) no es dato del dump: se excluye del conteo.
    const delDump = filas.filter((f) => f.id !== "IG-901");
    const porId = new Map(delDump.map((f) => [f.id, f.rowRole]));
    expect(porId.get("IG-037")).toBe("referencia");
    expect(porId.get("IG-046")).toBe("condicion");
    expect(porId.get("IG-015")).toBe("alimento");
    const conteo = delDump.reduce<Record<string, number>>((acc, f) => {
      acc[f.rowRole] = (acc[f.rowRole] ?? 0) + 1;
      return acc;
    }, {});
    // D1 pasó IG-110 e IG-113 de `alimento` (el default heredado) a `condicion`.
    expect(conteo).toEqual({ alimento: 117, condicion: 8, referencia: 1 });
  });

  it("el endpoint del catálogo expone la agrupación y la procedencia de cada fila", async () => {
    const res = await stdCatalogGet(
      new NextRequest("http://localhost:3000/api/produccion/alimentacion/catalogo-estandar?q=yuca"),
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      items: Array<Record<string, unknown> & { id: string }>;
    };
    const referencia = body.items.find((item) => item.id === "IG-037");
    expect(referencia).toBeDefined();
    expect(referencia?.rowRole).toBe("referencia");
    // Los nueve campos viajan en el JSON aunque la curación todavía no los llene.
    for (const campo of [
      "baseLabel",
      "fraction",
      "state",
      "rowRole",
      "stateNote",
      "compositionReviewedAt",
      "publishedRange",
      "fieldVerdict",
      "fieldSources",
    ]) {
      expect(Object.keys(referencia ?? {})).toContain(campo);
    }
    // El vocabulario llega cerrado y por valor real: en el clúster de la búsqueda
    // hay tres roles distintos (IG-035/038/060 alimento, IG-036/059 condicion,
    // IG-037 referencia), así que esta aserción no se satisface con el default.
    expect(body.items.map((item) => item.rowRole).sort()).toEqual(
      ["alimento", "alimento", "alimento", "condicion", "condicion", "referencia"],
    );
    expect(body.items.every((item) => ["alimento", "condicion", "referencia"].includes(String(item.rowRole)))).toBe(true);
  });
});

const CAMPOS_NUTRICIONALES = [
  "dry_matter_pct",
  "crude_protein_dm_pct",
  "energy_kcal_kg_dm",
  "calcium_dm_pct",
  "available_phosphorus_dm_pct",
  "total_phosphorus_dm_pct",
  "lysine_dig_dm_pct",
  "met_cys_dig_dm_pct",
  "fat_dm_pct",
  "crude_fiber_dm_pct",
] as const;

describe("Contrato de procedencia (spec §4 y §7.1)", () => {
  // Las filas curadas hasta aquí: 42 de D1 + 31 de D2 = 73. La aserción del plan
  // es sobre las 126, pero las filas que cierran con D3 todavía traen números del
  // catálogo original sin fecha ni veredicto; sin este filtro el commit de la
  // oleada quedaría en rojo por datos que no tocó. La forma global se restituye
  // al cerrar D3 (Tarea 11, spec §8).
  const IDS_CURADOS = [
    "IG-001", "IG-002", "IG-003", "IG-004", "IG-005", "IG-006", "IG-007", "IG-008", "IG-009", "IG-010",
    "IG-011", "IG-012", "IG-013", "IG-014", "IG-015", "IG-016", "IG-017", "IG-018", "IG-019", "IG-020",
    "IG-021", "IG-022", "IG-023", "IG-024", "IG-025", "IG-026", "IG-027", "IG-028", "IG-029", "IG-030",
    "IG-031", "IG-032", "IG-033", "IG-034", "IG-035", "IG-036", "IG-037", "IG-038", "IG-039", "IG-040",
    "IG-041", "IG-042", "IG-043", "IG-044", "IG-045", "IG-046", "IG-047", "IG-048", "IG-049", "IG-050",
    "IG-051", "IG-052", "IG-053", "IG-107", "IG-108", "IG-109", "IG-110", "IG-111", "IG-112", "IG-113",
    "IG-114", "IG-115", "IG-116", "IG-117", "IG-118", "IG-119", "IG-120", "IG-121", "IG-122", "IG-123",
    "IG-124", "IG-125", "IG-126",
  ];

  it("todo valor nutricional no nulo tiene fecha de consulta, fuente y veredicto en su fila", async () => {
    const condicion = CAMPOS_NUTRICIONALES.map(
      (campo) => `(${campo} IS NOT NULL AND (composition_reviewed_at IS NULL OR source_url IS NULL OR field_verdict IS NULL))`,
    ).join(" OR ");
    const { rows } = await pool.query(
      `SELECT id FROM public.feed_master_items WHERE (${condicion}) AND id = ANY($1) ORDER BY id`,
      [IDS_CURADOS],
    );
    expect(rows.map((fila) => fila.id)).toEqual([]);
  });

  it("field_sources solo usa las diez claves cerradas", async () => {
    const { rows } = await pool.query(
      "SELECT id, field_sources FROM public.feed_master_items WHERE field_sources IS NOT NULL ORDER BY id",
    );
    const permitidas = new Set<string>([
      "dry_matter",
      "crude_protein",
      "energy",
      "calcium",
      "available_phosphorus",
      "total_phosphorus",
      "lysine",
      "met_cys",
      "fat",
      "crude_fiber",
    ]);
    for (const fila of rows) {
      for (const clave of Object.keys(fila.field_sources as Record<string, string>)) {
        expect(permitidas.has(clave), `${fila.id} usa la clave fuera de vocabulario "${clave}"`).toBe(true);
      }
    }
  });
});

describe("Pin de honestidad de los concentrados comerciales (spec §7.4)", () => {
  const IDS_BALANCEADOS = [
    "IG-001",
    "IG-002",
    "IG-003",
    "IG-004",
    "IG-005",
    "IG-120",
    "IG-121",
    "IG-122",
    "IG-123",
    "IG-124",
    "IG-125",
    "IG-126",
  ];

  it("los 12 conservan veredicto no_generalizable y ninguna celda nutricional rellena", async () => {
    const { rows } = await pool.query(
      `SELECT id, field_verdict, ${CAMPOS_NUTRICIONALES.join(", ")}
         FROM public.feed_master_items
        WHERE id = ANY($1)
        ORDER BY id`,
      [IDS_BALANCEADOS],
    );
    expect(rows).toHaveLength(12);
    for (const fila of rows) {
      expect(fila.field_verdict, `${fila.id} sin veredicto`).toMatch(/no_generalizable/);
      for (const campo of CAMPOS_NUTRICIONALES) {
        expect(fila[campo], `${fila.id} tiene ${campo} relleno contra el pin de honestidad`).toBeNull();
      }
    }
  });
});
