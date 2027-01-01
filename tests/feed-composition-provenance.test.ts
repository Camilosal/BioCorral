import { afterAll, beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { GET as stdCatalogGet } from "@/app/api/produccion/alimentacion/catalogo-estandar/route";
import { eq, inArray, sql } from "drizzle-orm";
import { db, pool } from "@/db";
import { controlDb } from "@/db/control";
import { getCurrentFarmId } from "@/db/tenant-context";
import { runPendingMigrations } from "@/db/migrate-prod";
import { feedInventory, feedMasterItems, feedMovements } from "@/db/schema";
import { POST as feedPost, PUT as feedPut } from "@/app/api/produccion/alimentacion/route";
import { alignFarmFeedsToStandardCatalog } from "@/lib/feeding/catalog-alignment";
import { suggestSafeSubstitutesForStandardId } from "@/lib/feeding/nutrition-validator";
import { type StandardFeedItem } from "@/lib/feeding/standard-feed-catalog";
import { assertCsvShape, decodeCsvBuffer, parseCsv } from "@/lib/feeding/feed-master-csv";
import { FEED_ROW_ROLE_VALUES } from "@/lib/feeding/feed-master-vocab";
import {
  seedFeedMasterIfEmpty,
  invalidateFeedMasterCache,
  getFeedMasterSnapshot,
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
    // drizzle/0086 purgó las 10 filas NO USAR — entre ellas la antigua IG-037 `referencia` y la
    // IG-046 `condicion`: el dump ya no las trae, y esa ausencia también es contrato del catálogo.
    expect(porId.has("IG-037")).toBe(false);
    expect(porId.has("IG-046")).toBe(false);
    expect(porId.get("IG-015")).toBe("alimento");
    const conteo = delDump.reduce<Record<string, number>>((acc, f) => {
      acc[f.rowRole] = (acc[f.rowRole] ?? 0) + 1;
      return acc;
    }, {});
    // D1 pasó IG-110 e IG-113 de `alimento` (el default heredado) a `condicion`.
    // 133/8/1 → 132/0/0 el 01-ene-2027 con drizzle/0086: se purgaron las 10 NO USAR (los 9 no-formulables
    // y el aguacate IG-106, que era `alimento`), así que el maestro vivo quedó enteramente en rol `alimento`.
    expect(conteo).toEqual({ alimento: 132 });
  });

  it("el endpoint del catálogo expone la agrupación y la procedencia de cada fila", async () => {
    const res = await stdCatalogGet(
      new NextRequest("http://localhost:3000/api/produccion/alimentacion/catalogo-estandar?q=yuca"),
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      items: Array<Record<string, unknown> & { id: string }>;
    };
    // Tras drizzle/0086 el clúster «yuca» perdió sus filas condición/referencia (IG-036/037/059);
    // la fila representativa de los nueve campos es IG-060, que sobrevive como follaje tratado.
    const representativa = body.items.find((item) => item.id === "IG-060");
    expect(representativa).toBeDefined();
    expect(representativa?.rowRole).toBe("alimento");
    // Las purgadas no pueden seguir apareciendo en el catálogo.
    for (const idPurgado of ["IG-036", "IG-037", "IG-059"]) {
      expect(body.items.some((item) => item.id === idPurgado), `${idPurgado} sigue en el catálogo`).toBe(false);
    }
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
      expect(Object.keys(representativa ?? {})).toContain(campo);
    }
    // El vocabulario llega cerrado y por valor real: post-0086 el clúster «yuca» son las tres
    // supervivientes (IG-035/038/060), todas `alimento` — el default ya no puede disimularse tras
    // una mezcla de roles, y el cierre del vocabulario lo sostiene el CHECK probado más arriba.
    expect(body.items.map((item) => item.rowRole).sort()).toEqual(
      ["alimento", "alimento", "alimento"],
    );
    expect(body.items.every((item) => ["alimento", "condicion", "referencia"].includes(String(item.rowRole)))).toBe(true);
  });
});

/**
 * Vocabulario del veredicto: los tiers que el maestro publica y el prefijo con el que cada celda se nombra
 * dentro de `field_verdict`. Es constante de prueba porque lo que se está verificando es que EL DATO escribe
 * ese formato, no que algún módulo de producción lo comparta.
 */
const CALIDADES_PERFIL = ["GARANTÍA DE ETIQUETA", "TÍPICO MULTI-FUENTE", "PROXY"] as const;
const PREFIJO_DE_CLAUSULA: Record<string, string> = {
  dryMatterPct: "MS", crudeProteinDmPct: "PB", energyKcalKgDm: "EM", calciumDmPct: "Ca",
  availablePhosphorusDmPct: "P disp", totalPhosphorusDmPct: "P total", lysineDigDmPct: "Lis",
  metCysDigDmPct: "Met+Cys", fatDmPct: "Grasa", crudeFiberDmPct: "Fibra",
};

const camelDe = (columna: string): string =>
  columna.replace(/_([a-z])/g, (_, letra: string) => letra.toUpperCase());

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

// URL que es solo la raíz del dominio: no es una ficha, así que no publica ningún número. Anclado
// para que «feedtables.com/content/maize» cuente como fuente real y «feedtables.com/» no.
const URL_RAIZ = String.raw`^https?://(www\.)?(feedtables\.com|feedipedia\.org|www\.fao\.org)/?$`;

describe("Contrato de procedencia (spec §4 y §7.1)", () => {
  it("todo valor nutricional no nulo tiene fecha de consulta, fuente y veredicto en su fila", async () => {
    const condicion = CAMPOS_NUTRICIONALES.map(
      (campo) => `(${campo} IS NOT NULL AND (composition_reviewed_at IS NULL OR source_url IS NULL OR field_verdict IS NULL))`,
    ).join(" OR ");
    // Global sobre las 132: durante D1 y D2 esta misma aserción llevaba un
    // filtro `id = ANY(...)` por las filas de la oleada que seguía sin curar.
    // Con D3 cerrado el catálogo entero está al día y el filtro sobra.
    const { rows } = await pool.query(`SELECT id FROM public.feed_master_items WHERE ${condicion} ORDER BY id`);
    expect(rows.map((fila) => fila.id)).toEqual([]);
  });

  /**
   * D-3 (F-I2): el invariante de honestidad. Una URL de raíz de dominio no es una ficha y no
   * publica ningún número, así que ninguna fila citada así puede guardar un valor nutricional.
   * Re-anclado 01-ene-2027: tras `drizzle/0085` (profundizó las 10 citas que quedaban) y
   * `drizzle/0086` (purgó las 10 NO USAR, dueñas de las últimas URLs sin fuente), las 132 filas
   * citan fichas concretas —0 casas de raíz—, así que la no-vacuidad ya no puede medirse contra
   * datos y se fija contra cadenas sintéticas: si el regex se apagara, el auto-test del regex
   * muere antes que el lazo sobre la tabla quede vaciándose solo.
   */
  it("ninguna fila citada solo por la raíz del dominio guarda un valor nutricional", async () => {
    const columns = CAMPOS_NUTRICIONALES.join(", ");
    const conValor = CAMPOS_NUTRICIONALES.map((campo) => `${campo} IS NOT NULL`).join(" OR ");

    const raiz = new RegExp(URL_RAIZ);
    expect("https://www.feedipedia.org/", "el regex de raíz dejó de reconocer la raíz desnuda").toMatch(raiz);
    expect("http://feedtables.com", "el regex de raíz dejó de reconocer la raíz sin www").toMatch(raiz);
    expect("https://www.feedtables.com/content/maize", "el regex de casa fichas profundas: ancla vacía").not.toMatch(raiz);
    expect("https://www.feedipedia.org/node/22", "el regex de casa fichas profundas: ancla vacía").not.toMatch(raiz);

    const { rows } = await pool.query(
      `SELECT id, source_url, ${columns} FROM public.feed_master_items
        WHERE source_url ~ $1 AND (${conValor})
        ORDER BY id`,
      [URL_RAIZ],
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

  /**
   * Con `drizzle/0072` el maestro trae tope en todas sus filas alimento, así que la promesa ya no puede ser
   * «las cinco minerales citan su práctica» —cinco sobre 126 no probaban nada— sino las tres formas de
   * procedencia y cuántas filas caen en cada una:
   *  - `Uso: tope X % … — práctica citada en <dominio>`: el techo salió de una fuente pública (120 filas tras
   *     drizzle/0085, que les escribió la cláusula a las dieciséis altas de 0083, y 0086, que purgó el
   *    aguacate IG-106) y es un techo real, menor que 100. El formulador reporta solo estos.
   *  - `Uso: sin tope funcional` con la columna en 100: los doce balanceados son el alimento completo de su
   *    propia etiqueta, el límite lo ponen la especie y la etapa. Guardar 100 explícito, y no null, es lo que
   *    distingue «curado sin límite» de «sin curar».
   *  - `Uso: sin tope numérico` con la columna null: alojaban esta forma las nueve filas condición/referencia,
   *    purgadas con drizzle/0086; el balde queda vacío pero la clasificación se conserva por si una fila
   *    no-formulable revive con tope nulo.
   * El número de la cláusula se compara con la columna como números: `max_inclusion_pct` es numeric(5,2), así
   * que 59,5 se lee 59.50 y una comparación de cadenas fallaría por el cero escrito de más.
   */
  it("todo tope curado vive en la cláusula Uso: del veredicto y dice lo mismo que la columna", async () => {
    const { rows } = await pool.query(
      `SELECT id, row_role, max_inclusion_pct, field_verdict
         FROM public.feed_master_items
        WHERE id <> 'IG-901' -- el fixture de columnas nuevas de este describe: fila sin curar, se excluye como en :148
        ORDER BY id`,
    );
    expect(rows).toHaveLength(132);

    const citados = rows.filter((f) => /(?:^|; )Uso: tope /.test(f.field_verdict));
    const sinLimite = rows.filter((f) => /(?:^|; )Uso: sin tope funcional\b/.test(f.field_verdict));
    const noFormulables = rows.filter((f) => /(?:^|; )Uso: sin tope numérico\b/.test(f.field_verdict));
    expect([citados.length, sinLimite.length, noFormulables.length, rows.length - citados.length - sinLimite.length - noFormulables.length])
      .toEqual([120, 12, 0, 0]); // el último cero es la partición: ninguna fila se quedó sin cláusula

    // La columna y el rol tienen que contar el mismo lado de la misma decisión.
    expect(rows.filter((f) => (f.row_role === "alimento") !== (f.max_inclusion_pct !== null)).map((f) => f.id))
      .toEqual([]);

    for (const fila of citados) {
      expect(fila.field_verdict, `${fila.id} fija un tope sin citar su práctica`)
        .toMatch(/práctica citada en \S+\.\S+/);
      const dicho = Number(fila.field_verdict.match(/(?:^|; )Uso: tope ([0-9]+(?:,[0-9]+)?) %/)?.[1]?.replace(",", "."));
      expect(dicho, `${fila.id} no publicó el número del tope en su cláusula`).toBe(Number(fila.max_inclusion_pct));
      // Un tope de 100 declarado como cifra sería un techo vacuo: el formulador lo corta del reporte.
      expect(Number(fila.max_inclusion_pct), `${fila.id} cita un tope que no acota nada`).toBeLessThan(100);
    }
    for (const fila of sinLimite) {
      expect(Number(fila.max_inclusion_pct), `${fila.id} dice «sin tope funcional» con otro número`).toBe(100);
      expect(fila.row_role, `${fila.id} guarda un tope vacuo en una fila que no es alimento`).toBe("alimento");
    }
    for (const fila of noFormulables) {
      expect(fila.max_inclusion_pct, `${fila.id} es condición/referencia y aun así trajo tope`).toBeNull();
    }
    // Las doce filas sin tope funcional son exactamente el grupo de los balanceados comerciales.
    expect(citados.concat(sinLimite).length).toBe(132);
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

  /**
   * El pin original (§7.4) exigía las diez celdas NULAS. Ese era el control correcto mientras la única forma de
   * publicar un número era publicarlo como si fuera el análisis del saco: un típico sin nivel de confianza era
   * peor que un hueco. La curaduría ahora es una escalera de tiers (`GARANTÍA DE ETIQUETA` > `TÍPICO
   * MULTI-FUENTE` > `PROXY`), así que la promesa de honestidad se muda de «no hay número» a «todo número nombra
   * su tier y todo hueco sigue diciendo por qué está vacío». Un `no_generalizable` que se convierte en celda
   * rellena sin cláusula, o una celda rellena cuyo veredicto viejo sobrevive, es exactamente la afirmación que
   * este catálogo no puede hacer.
   */
  it("los 12 publican un tier, y ningún número entra sin su cláusula ni ningún hueco sin su razón", async () => {
    const { rows } = await pool.query(
      `SELECT id, evidence_quality, field_verdict, composition_notes, source_url,
              ${CAMPOS_NUTRICIONALES.join(", ")}
         FROM public.feed_master_items
        WHERE id = ANY($1)
        ORDER BY id`,
      [IDS_BALANCEADOS],
    );
    expect(rows).toHaveLength(12);
    for (const fila of rows) {
      expect([...CALIDADES_PERFIL], `${fila.id} quedó en un estado sin tier: ${fila.evidence_quality}`)
        .toContain(fila.evidence_quality);
      // Ninguna etiqueta de saco colombiano fue leída y verificada: jurar el tier más alto sería el fraude que
      // este catálogo existe para evitar. La fila más fuerte posible hoy es TÍPICO MULTI-FUENTE.
      expect(fila.evidence_quality, `${fila.id} jura una garantía de etiqueta`).not.toBe("GARANTÍA DE ETIQUETA");
      expect(fila.source_url, `${fila.id} publica sin ruta citable`).toMatch(/^https?:\/\//);
      expect(fila.composition_notes, `${fila.id} no aclara de dónde viene su perfil`)
        .toMatch(/no es (la (garantía|etiqueta)|el análisis)/i);

      // Los cuatro que el validador exige: la promesa del incremento es que la fila entre al formulador.
      for (const campo of ["dry_matter_pct", "crude_protein_dm_pct", "energy_kcal_kg_dm", "calcium_dm_pct"]) {
        expect(Number(fila[campo]), `${fila.id} no tiene ${campo}, sigue fuera del LP`).toBeGreaterThan(0);
      }
      for (const campo of CAMPOS_NUTRICIONALES) {
        const prefijo = PREFIJO_DE_CLAUSULA[camelDe(campo)];
        const declarado = String(fila.field_verdict).includes(`${prefijo}: no_generalizable`);
        if (fila[campo] === null) {
          expect(declarado, `${fila.id} dejó ${campo} vacío sin su cláusula de ausencia`).toBe(true);
        } else {
          expect(declarado, `${fila.id} llenó ${campo} pero su veredicto sigue diciendo no_generalizable`).toBe(false);
          expect(String(fila.field_verdict), `${fila.id} llenó ${campo} sin escribir su cláusula`)
            .toContain(`${prefijo}: `);
        }
      }
    }
  });
});

describe("Catálogo completo con veredicto (spec §8, cierre de A)", () => {
  it("las 132 filas tienen rol, padre y veredicto por campo", async () => {
    const { rows } = await pool.query(
      `SELECT id FROM public.feed_master_items
        WHERE row_role IS NULL OR base_label IS NULL OR base_label = '' OR field_verdict IS NULL OR field_verdict = ''
        ORDER BY id`,
    );
    expect(rows.map((fila) => fila.id)).toEqual([]);
  });

  /**
   * Antes contaba filas con fecha y afirmaba `>= 126`: pasaba aunque una fila con número se
   * quedara sin fecha, porque la cuenta no mira la implicación. Ahora se cuenta la violación.
   */
  it("toda fila con un valor nutricional tiene fecha de consulta de esa sesión", async () => {
    const conValor = CAMPOS_NUTRICIONALES.map((campo) => `${campo} IS NOT NULL`).join(" OR ");
    const { rows } = await pool.query(
      `SELECT id FROM public.feed_master_items
        WHERE (${conValor}) AND composition_reviewed_at IS NULL
        ORDER BY id`,
    );
    expect(rows.map((fila) => fila.id)).toEqual([]);
  });
});

/**
 * Piso de cobertura por campo, medido al cerrar la oleada del 28-dic-2026. Está aquí para que la
 * cobertura no pueda retroceder sin romper un test: cualquier curaduría futura que vacíe celdas tiene
 * que actualizar estos números a sabiendas y decirlo en el commit.
 */
const PISO_DE_COBERTURA: Record<string, number> = {
  // +12 en MS, PB, EM y Ca: `TANDAS.concentrados` curó los doce balanceados del pin de honestidad, que
  // estaban enteramente vacíos. Los demás campos suben solo en las filas donde su familia publica el dato:
  // nueve aviares aportan fósforo disponible y seis lisina / Met+Cys (las guías de codorniz, pato y
  // reproductora que no lo declaran se quedaron vacías a propósito), y las tres de mamífero aportan
  // fósforo total, tres fibra y dos grasa.
  dry_matter_pct: 77,
  crude_protein_dm_pct: 78,
  // 23 → 41 medido el 27-dic-2026: la tanda de energía por familia (`TANDAS.energia`) curó 13 filas con cita
  // sobre las 28 que ya había. Subirlo es a sabiendas: si una curaduría futura vacía una de esas celdas, esta
  // prueba obliga a decir por qué se retrocede. (Pasó por 43: IG-061 e IG-069 se revirtieron porque anclaban en
  // energía de cerdo, prohibida por el ruling A-9; `drizzle/0067` les devolvió número desde un estudio aviar.)
  // 53 → 80 medido el 29-dic-2026 con `drizzle/0071` aplicado, idéntico en `gallinero_ci` y `el_gallinero_test`.
  // El piso se había quedado cinco tanda atrás: la cobertura real ya era 74 antes de 0071, que llenó los seis
  // huecos que 0068 declaró abiertos (IG-070, IG-072, IG-073, IG-074, IG-082 e IG-101). Un piso 21 filas por
  // debajo de la base no protegía nada; ahora la prueba ve el retroceso.
  energy_kcal_kg_dm: 80,
  calcium_dm_pct: 72,
  available_phosphorus_dm_pct: 31,
  total_phosphorus_dm_pct: 67,
  // 30 → 36 y 29 → 33 medido con `drizzle/0072` aplicado, idéntico en `gallinero_ci`, `el_gallinero` y
  // `el_gallinero_test`. Seis son lisina de tabla SID aviar o requerimiento publicado (larvas BSF, Tenebrio y
  // los cuatro balanceados de codorniz, pato y conejo) y cuatro Met+Cys; los huecos que quedaron abiertos son
  // los que la fuente no permite afirmar y lo dicen en su cláusula (IG-121/123/124 M+C, IG-125/126 Lis,
  // IG-009/012/013/014 Lis).
  lysine_dig_dm_pct: 36,
  met_cys_dig_dm_pct: 33,
  fat_dm_pct: 66,
  crude_fiber_dm_pct: 62,
};

/** La base medida antes de empezar (spec §1): ningún campo puede quedar por debajo. */
const COBERTURA_INICIAL: Record<string, number> = {
  dry_matter_pct: 44,
  crude_protein_dm_pct: 44,
  energy_kcal_kg_dm: 7,
  calcium_dm_pct: 17,
  available_phosphorus_dm_pct: 4,
  lysine_dig_dm_pct: 5,
  met_cys_dig_dm_pct: 5,
  crude_fiber_dm_pct: 6,
  // El spec §1 no tabuló estos dos; se midió sobre el CSV en `7812a05` al cerrar D3.
  total_phosphorus_dm_pct: 6,
  fat_dm_pct: 7,
};

describe("Piso de cobertura por campo (spec §7.3)", () => {
  it("ningún campo tiene menos valores que el piso fijado al cerrar A", async () => {
    for (const [campo, piso] of Object.entries(PISO_DE_COBERTURA)) {
      const { rows } = await pool.query(
        `SELECT count(*)::int AS total FROM public.feed_master_items WHERE "${campo}" IS NOT NULL`,
      );
      expect(rows[0].total, `cobertura de ${campo}`).toBeGreaterThanOrEqual(piso);
    }
  });

  it("el piso no quedó por debajo de la cobertura que el catálogo ya tenía", () => {
    for (const [campo, inicial] of Object.entries(COBERTURA_INICIAL)) {
      expect(PISO_DE_COBERTURA[campo], `el piso de ${campo} retrocede frente a la base`).toBeGreaterThanOrEqual(inicial);
    }
  });
});

/**
 * El vocabulario de `row_role` tiene que ser el mismo en cuatro sitios: `FEED_ROW_ROLE_VALUES` (lo exige
 * el cargador), el CHECK `feed_master_items_row_role_chk` (lo defiende la BD), el cast ciego de
 * `feed-master-repository.ts:86` y la UI que decide qué se ofrece. Acá se fija que las 132 filas cargadas
 * usan ese vocabulario y que ninguna queda sin rol: un cuarto valor curado sin actualizar el CHECK,
 * o un rol que cambie de nombre, se ve en esta prueba y no en el picker de una granja.
 */
describe("Vocabulario de row_role en el maestro (dictamen R-8 de la Tarea 5)", () => {
  it("las 132 filas usan solo el vocabulario cerrado de roles", async () => {
    const { rows } = await pool.query(
      `SELECT row_role, count(*)::int AS filas FROM public.feed_master_items
        GROUP BY row_role ORDER BY row_role`,
    );
    // drizzle/0086 purgó las filas condición/referencia: el maestro vivo es 100 % `alimento`. Que el
    // vocabulario siga cerrado lo defienden el CHECK (el insert de 'ingrediente' del primer describe)
    // y el cotejo con `FEED_ROW_ROLE_VALUES` abajo, no un dato que ya no está.
    const roles = rows.map((fila) => fila.row_role);
    expect(roles.every((r) => FEED_ROW_ROLE_VALUES.includes(r))).toBe(true);
    expect(roles).toEqual(["alimento"]);
    expect(rows.reduce((suma, fila) => suma + fila.filas, 0)).toBe(132);
  });
});

/**
 * El spec §6 dice que solo las filas de rol `alimento` se ofrecen como alimento. Hasta la Tarea 6
 * eso se cumplía en la UI y no en el servidor. Medido al escribir este guard: las nueve filas no
 * `alimento` del maestro son además `NO USAR`, así que el check de `isBlocked` ya las rechaza y
 * ninguna de ellas demuestra el guard de rol — IG-027 devuelve 400 por la razón equivocada. Se fija
 * entonces con una fixture que sea `condicion` **sin** estar bloqueada, que es el caso que queda
 * abierto cuando alguien curve una fila de advertencia con estado `CONDICIONAL`.
 */
describe("Guard de rol en el alta y edición de bodega (dictamen R-1 de la Tarea 6)", () => {
  const creados: string[] = [];

  /**
   * Registrar el id antes de aseverar: si el guard no existe, el POST devuelve 201 y la fila
   * quedaría como residuo contaminando las corridas siguientes contra el mismo DB.
   */
  async function alta(body: Record<string, unknown>): Promise<Response> {
    const res = await feedPost(
      new NextRequest("http://localhost:3000/api/produccion/alimentacion", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }),
    );
    if (res.status === 201) {
      const creado = await res.clone().json();
      if (creado?.id) creados.push(creado.id);
    }
    return res;
  }

  beforeAll(async () => {
    await controlDb.execute(
      sql.raw(
        `INSERT INTO feed_master_items (id, "group", name, sanitary_status, target_species_json, regional_names_json, status, base_label, row_role)
         VALUES ('IG-902', 'Balanceados', 'Fixture condicion no bloqueada', 'CONDICIONAL', '[]'::jsonb, '[]'::jsonb, 'published', 'Fixture rol', 'condicion')
         ON CONFLICT (id) DO UPDATE SET sanitary_status = 'CONDICIONAL', row_role = 'condicion', status = 'published'`,
      ),
    );
    invalidateFeedMasterCache();
  });

  afterAll(async () => {
    await controlDb.execute(sql.raw(`DELETE FROM feed_master_items WHERE id = 'IG-902'`));
    invalidateFeedMasterCache();
    if (creados.length > 0) {
      await db.delete(feedMovements).where(inArray(feedMovements.feedId, creados));
      await db.delete(feedInventory).where(inArray(feedInventory.id, creados));
    }
  });

  it("rechaza una fila de rol condicion aunque no esté bloqueada sanitariamente", async () => {
    const rechazado = await alta({ standardCatalogId: "IG-902", currentStock: "0" });
    expect(rechazado.status).toBe(400);
    expect((await rechazado.json()).error).toContain("no se ofrece como alimento");
  });

  it("no deja reasignar una bodega existente a una fila que no es alimento", async () => {
    const admitido = await alta({
      standardCatalogId: "IG-015",
      name: "Maíz Guard de Rol",
      currentStock: "0",
      unit: "kg",
    });
    expect(admitido.status).toBe(201);
    const creado = await admitido.json();

    const reasignado = await feedPut(
      new NextRequest("http://localhost:3000/api/produccion/alimentacion", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: creado.id, standardCatalogId: "IG-902" }),
      }),
    );
    expect(reasignado.status).toBe(400);
    expect((await reasignado.json()).error).toContain("no se ofrece como alimento");
  });

  it("las filas advertidas del maestro siguen rechazadas y el camino feliz no se debilita", async () => {
    for (const id of ["IG-027", "IG-037"]) {
      const res = await alta({ standardCatalogId: id, currentStock: "0" });
      expect(res.status, `alta de ${id}`).toBe(400);
    }

    const admitido = await alta({
      standardCatalogId: "IG-015",
      name: "Maíz Camino Feliz",
      currentStock: "0",
      unit: "kg",
    });
    expect(admitido.status).toBe(201);
    const creado = await admitido.json();
    expect(creado.standardCatalogId).toBe("IG-015");
  });

  /**
   * D-2 (F-I1): `rechazoPorRol` miraba solo el body. Un PUT que no menciona `standardCatalogId`
   * conserva el id guardado sin volver a consultarlo, así que bastaba degradar una fila del maestro
   * (o haberla ligado antes de la degradación) para seguir escribiendo su ficha como alimento.
   */
  it("un PUT que no menciona el vínculo revalida el id que ya estaba guardado", async () => {
    const admitido = await alta({
      standardCatalogId: "IG-015",
      name: "Maíz Vínculo Héritado",
      currentStock: "0",
      unit: "kg",
    });
    expect(admitido.status).toBe(201);
    const creado = await admitido.json();
    const filaId = String(creado.id);

    // El estado que el guard de creación no pudo producir: el vínculo entró antes de que la fila
    // del maestro se degradara. Se escribe por debajo del endpoint porque es justo lo que la
    // edición ya no puede revalidar por su cuenta.
    await db.update(feedInventory).set({ standardCatalogId: "IG-902" }).where(eq(feedInventory.id, filaId));

    const editado = await feedPut(
      new NextRequest("http://localhost:3000/api/produccion/alimentacion", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: filaId, name: "Maíz Vínculo Héritado (renombrado)" }),
      }),
    );
    expect(editado.status).toBe(400);
    expect((await editado.json()).error).toContain("no se ofrece como alimento");

    const [intacta] = await db.select().from(feedInventory).where(eq(feedInventory.id, filaId));
    expect(intacta.name).toBe("Maíz Vínculo Héritado");
  });

  /**
   * D-2 (F-I1): `alinear-catalogo` escribía `standardCatalogId` sin consultar el rol de la fila,
   * y el filtro de sustitutos del validador miraba `isBlocked`, no el rol.
   */
  /**
   * M-2 de la re-revisión: el guard del vínculo heredado revalidaba el rol y no el bloqueo sanitario,
   * así que degradar la fila del maestro *después* del alta dejaba la ficha editable. IG-060 «Follaje
   * de yuca tratado» era `RESTRINGIDO` rol `alimento` —`drizzle/0086` purgó a IG-106, el NO USAR que
   * se usaba acá—: se degrada y se restaura dentro del test para que el guard siga atrapando una
   * degradación real en una fila viva del catálogo.
   */
  it("un PUT que hereda el vínculo rechaza una fila del maestro que pasó a NO USAR", async () => {
    const admitido = await alta({
      standardCatalogId: "IG-015",
      name: "Yuca Bloqueo Héritado",
      currentStock: "0",
      unit: "kg",
    });
    expect(admitido.status).toBe(201);
    const creado = await admitido.json();
    const filaId = String(creado.id);

    await db.update(feedInventory).set({ standardCatalogId: "IG-060" }).where(eq(feedInventory.id, filaId));
    await controlDb.execute(sql.raw(
      `UPDATE feed_master_items SET sanitary_status = 'NO USAR' WHERE id = 'IG-060'`,
    ));
    invalidateFeedMasterCache();

    try {
      const editado = await feedPut(
        new NextRequest("http://localhost:3000/api/produccion/alimentacion", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: filaId, name: "Yuca Bloqueo Héritado (renombrado)" }),
        }),
      );
      expect(editado.status).toBe(400);
      expect((await editado.json()).error).toContain("Ingrediente bloqueado (NO USAR)");

      const [intacta] = await db.select().from(feedInventory).where(eq(feedInventory.id, filaId));
      expect(intacta.name).toBe("Yuca Bloqueo Héritado");
    } finally {
      await controlDb.execute(sql.raw(
        `UPDATE feed_master_items SET sanitary_status = 'RESTRINGIDO' WHERE id = 'IG-060'`,
      ));
      invalidateFeedMasterCache();
    }
  });

  it("la alineación quita un vínculo a una fila que no es alimento", async () => {
    const [fila] = await db
      .insert(feedInventory)
      .values({
        name: "Fixture Alineación Condición",
        category: "suplementario",
        feedType: "maiz_comprado",
        unit: "kg",
        standardCatalogId: "IG-902",
      })
      .returning();
    creados.push(fila.id);

    const resultado = await alignFarmFeedsToStandardCatalog(getCurrentFarmId(), db, {
      seedStarterCalciumAndRoot: false,
    });
    expect(resultado.alignedStandardIds).not.toContain("IG-902");

    const [recargada] = await db.select().from(feedInventory).where(eq(feedInventory.id, fila.id));
    expect(recargada.standardCatalogId).toBeNull();
  });

  it("un sustituto sugerido tiene que ser una fila de alimento, no solo estar sin bloquear", async () => {
    const { items } = await getFeedMasterSnapshot();
    // IG-027 prefiere IG-025, IG-026 y IG-007. Se degrada IG-025 sin bloquearla: es el caso que
    // `isBlocked` no cubre (advertencia curada con estado CONDICIONAL).
    const catalagoDegradado = items.map((item): StandardFeedItem =>
      item.id === "IG-025" ? { ...item, rowRole: "condicion", isBlocked: false } : item,
    );
    const sugeridos = suggestSafeSubstitutesForStandardId("IG-027", catalagoDegradado);
    expect(sugeridos.map((s) => s.standardCatalogId)).not.toContain("IG-025");
    expect(sugeridos.length, "el resto de la lista sigue disponible").toBeGreaterThan(0);

    const conIg902 = items.map((item): StandardFeedItem =>
      item.id === "IG-026" ? { ...item, rowRole: "condicion" } : item,
    );
    expect(
      suggestSafeSubstitutesForStandardId("IG-027", conIg902).map((s) => s.standardCatalogId),
    ).not.toContain("IG-026");
  });
});
