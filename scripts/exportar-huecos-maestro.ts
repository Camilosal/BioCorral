/**
 * exportar-huecos-maestro.ts — hoja de trabajo para curar el maestro de alimentos.
 *
 * Saca una fila por alimento de `feed_master_items` con los campos que necesita el optimizador, el valor que
 * tiene cada uno y **la cita con la que se afirmó** (`field_sources`), además de la lista de los que faltan.
 * Para perseguir un dato hay que saber dos cosas: qué falta y contra qué fuente se curó lo de al lado; sin la
 * cita, la búsqueda manual vuelve a empezar de cero en cada fila.
 *
 * El maestro vive en la base de control, no en la de la granja, así que este exportador no pasa por
 * `/api/export` (ese corre dentro de contexto de granja con RLS y scopes de integración). Sí reutiliza su
 * serializador, `src/lib/export/xlsx.ts`, para que el CSV salga con el mismo BOM y escapado que el resto de
 * los libros descargables.
 *
 * Uso:
 *   npx tsx scripts/exportar-huecos-maestro.ts                          # CONTROL_DATABASE_URL, si está
 *   npx tsx scripts/exportar-huecos-maestro.ts --db-url "$URL"          # cualquier base con el maestro
 *   npx tsx scripts/exportar-huecos-maestro.ts --solo-publicadas --xlsx
 *
 * La lista de campos críticos se importa de `standard-feed-catalog.ts`: si mañana el formulador pide otro,
 * esta hoja lo recibe solo, sin reescribir el exportador.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { Pool } from "pg";
import { CAMPOS_CRITICOS } from "@/lib/feeding/standard-feed-catalog";
import { buildXlsxBytes, rowsToCsv } from "@/lib/export/xlsx";

/** Campos que no cierran la ración por sí solos pero sí deciden la estimación de energía y de fibra. */
const CAMPOS_APOYO = [
  { etiqueta: "Grasa % MS", columna: "fat_dm_pct", fuente: "fat" },
  { etiqueta: "Fibra % MS", columna: "crude_fiber_dm_pct", fuente: "crude_fiber" },
  { etiqueta: "P total % MS", columna: "total_phosphorus_dm_pct", fuente: "total_phosphorus" },
] as const;

const TODOS = [...CAMPOS_CRITICOS, ...CAMPOS_APOYO];

function arg(name: string): string | null {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith("--") ? process.argv[i + 1] : null;
}
const flag = (name: string) => process.argv.includes(`--${name}`);

if (flag("ayuda") || flag("help")) {
  console.log(
    "exportar-huecos-maestro.ts [--db-url <url>] [--salida <ruta>] [--solo-publicadas] [--xlsx]\n" +
      "  Sin --db-url usa CONTROL_DATABASE_URL (producción) o DATABASE_URL.\n" +
      "  Las filas «NO USAR» no entran a la hoja (se cuentan en el resumen): no son candidatas a curar.",
  );
  process.exit(0);
}

const connectionString =
  arg("db-url") ?? process.env.CONTROL_DATABASE_URL ?? process.env.DATABASE_URL;
if (!connectionString) {
  console.error("Sin base de datos: pasa --db-url o exporta CONTROL_DATABASE_URL / DATABASE_URL.");
  process.exit(1);
}
// Nombres de columna interpolados en la consulta: vienen de literales del archivo, no de quien ejecuta.
for (const c of TODOS) {
  if (!/^[a-z_]+$/.test(c.columna)) throw new Error(`columna inválida en la lista: ${c.columna}`);
}

type Fila = Record<string, unknown> & { id: string; name: string; group: string; status: string };

function texto(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  return s === "" ? null : s;
}
function numero(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}
/** `jsonb` ya llega parseado; solo defendemos el caso de una columna escrita como texto. */
function objeto(v: unknown): Record<string, unknown> {
  if (typeof v === "string") {
    try {
      return JSON.parse(v) as Record<string, unknown>;
    } catch {
      return {};
    }
  }
  return (v as Record<string, unknown>) ?? {};
}
function lista(v: unknown): string {
  const arr = typeof v === "string" ? (JSON.parse(v) as unknown[]) : (v as unknown[]);
  return Array.isArray(arr) ? arr.map((x) => String(x)).join(" / ") : "";
}

const columnas = TODOS.map((c) => `"${c.columna}"`).join(", ");
const consulta = `
  select "id", "group", "name", "base_label", "fraction", "state", "row_role", "sanitary_status", "status",
         "priority", "access_scale", "default_category", "max_inclusion_pct", "target_species_json", "stage_keys_json",
         "source_url", "evidence_quality", "composition_notes", "field_verdict", "composition_reviewed_at",
         "field_sources", ${columnas}
    from "feed_master_items"
   ${flag("solo-publicadas") ? `where "status" = 'published'` : ""}
   order by "group", "name"
`;

async function main(): Promise<void> {
  const pool = new Pool({ connectionString, max: 1, statement_timeout: 60_000 });
  const { rows } = await pool.query<Fila>(consulta);
  await pool.end();

  // «NO USAR» sale de la hoja: el maestro había publicado esas filas para decir por qué algo no se echa
  // (IG-027 soya cruda, IG-106 aguacate), no para que alguien les busque proteína; drizzle/0086 las purgó,
  // así que hoy este filtro es defensivo: si una fila NO USAR revive en una curación futura, sigue sin
  // ensuciar la hoja pero se cuenta en el resumen para que esta no se encoja en silencio.
  const bloqueadas = rows.filter((r) => texto(r["sanitary_status"]) === "NO USAR");
  const filas = rows.filter((r) => texto(r["sanitary_status"]) !== "NO USAR");

  const encabezados = [
    "id",
    "alimento",
    "grupo",
    "base",
    "fracción",
    "estado",
    "rol",
    "sanitario",
    "publicado",
    "categoría",
    "especies objetivo",
    "etapas",
    "tope %",
    "prioridad",
    // Código vivo del vocabulario (`drizzle/0084`): facil_finca | media_agropecuaria | industrial_bulto.
    // La hoja original usaba etiquetas descriptivas («Fácil / Finca»…); desde 0084 la tabla manda el código.
    "escala_acceso",
    ...TODOS.flatMap((c) => [c.etiqueta, `${c.etiqueta} · fuente citada`]),
    "faltan",
    "nº faltan",
    "cita de la fila",
    "calidad evidencia",
    "revisado el",
    "notas de composición",
    "veredicto",
  ];

  let citaSinValor = 0;
  const porCampo = new Map<string, { falta: number; faltaYSale: number }>(
    CAMPOS_CRITICOS.map((c) => [c.etiqueta, { falta: 0, faltaYSale: 0 }]),
  );

  type Celda = string | number | null;
  const cuerpo: Celda[][] = filas.map((r): Celda[] => {
    const fuentes = objeto(r["field_sources"]);
    const faltan: string[] = [];
    const celdas: (string | number | null)[] = [];
    for (const c of TODOS) {
      const valor = numero(r[c.columna]);
      const cita = texto(fuentes[c.fuente]);
      if (valor === null) {
        if (cita) citaSinValor += 1;
        if ((CAMPOS_CRITICOS as readonly { columna: string }[]).some((k) => k.columna === c.columna)) {
          faltan.push(c.etiqueta);
          const lle = porCampo.get(c.etiqueta)!;
          lle.falta += 1;
          if (r.status === "published") lle.faltaYSale += 1;
        }
      }
      celdas.push(valor, cita);
    }
    return [
      r.id,
      r.name,
      r.group,
      texto(r["base_label"]),
      texto(r["fraction"]),
      texto(r["state"]),
      texto(r["row_role"]),
      texto(r["sanitary_status"]),
      texto(r.status),
      texto(r["default_category"]),
      lista(r["target_species_json"]),
      lista(r["stage_keys_json"]),
      numero(r["max_inclusion_pct"]),
      texto(r["priority"]),
      texto(r["access_scale"]),
      ...celdas,
      faltan.join(" · "),
      faltan.length,
      texto(r["source_url"]),
      texto(r["evidence_quality"]),
      texto(r["composition_reviewed_at"]),
      texto(r["composition_notes"]),
      texto(r["field_verdict"]),
    ];
  });

  const destino =
    arg("salida") ?? path.join("scripts", "output", `huecos-maestro-${new Date().toISOString().slice(0, 10)}.csv`);
  mkdirSync(path.dirname(destino), { recursive: true });
  writeFileSync(destino, rowsToCsv(encabezados, cuerpo), "utf8");

  const conHuecos = cuerpo.filter((r) => (r[encabezados.indexOf("nº faltan")] as number) > 0).length;
  console.log(
    `filas en la hoja: ${filas.length} · con al menos un hueco: ${conHuecos} · completas: ${filas.length - conHuecos}` +
      ` · fuera por NO USAR: ${bloqueadas.length} (leídas ${rows.length})`,
  );
  console.log("huecos por campo (entre las filas que sí se ofrecen al productor):");
  for (const [etiqueta, n] of porCampo) {
    console.log(`  ${etiqueta.padEnd(18)} ${String(n.falta).padStart(3)}   (publicadas: ${n.faltaYSale})`);
  }
  console.log(`filas-campo con cita escrita y valor vacío (revisar, no buscar): ${citaSinValor}`);
  console.log(`→ ${path.resolve(destino)}`);

  if (flag("xlsx")) {
    const libro = path.join(path.dirname(destino), path.basename(destino).replace(/\.csv$/, ".xlsx"));
    writeFileSync(libro, buildXlsxBytes([{ name: "Huecos del maestro", rows: [encabezados, ...cuerpo] }]));
    console.log(`→ ${path.resolve(libro)}`);
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
