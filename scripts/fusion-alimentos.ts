/**
 * Pasa el catálogo de alimentos a la despensa de una granja, fila por fila.
 *
 * Por qué es un comando y no una migración SQL: la fusión (`src/lib/feeding/fusion-catalogo.ts`) necesita leer
 * el catálogo por su ruta de dominio —especie objetivo, tope de uso, sanidad, rol de fila, todas las
 * normalizaciones de `feed-master-repository`— y decide campo por campo si el hueco de la ficha se rellena o se
 * queda vacío. Un `UPDATE ... FROM` replicaría esa regla en SQL y volvería a tener dos implementaciones del
 * mismo número, que es el defecto que se está cerrando.
 *
 * Seguridad del comando:
 * - Sin `--apply` es DRY-RUN: muestra qué escribiría y no toca nada. Es el valor por defecto a propósito.
 * - Escribe solo en `feed_inventory` de la granja nombrada; el `WHERE` lleva el `farm_id` escrito y no se
 *   delega en RLS, para que el comando no dependa de la política para no tocar otra finca.
 * - `--granja` acepta `default`, el slug o el uuid. Sin `--granja` recorre todas las granjas, en seco salvo
 *   que se pida `--apply`, para que la tanda completa se pueda revisar antes de escribirla.
 *
 * Uso:
 *   DATABASE_URL=<url> CONTROL_DATABASE_URL=<url> npx tsx --tsconfig tsconfig.cli.json scripts/fusion-alimentos.ts
 *   ... scripts/fusion-alimentos.ts --granja=default --apply
 */
import { asc, eq, or, type SQL } from "drizzle-orm";
import { controlDb } from "@/db/control";
import { farms } from "@/db/schema";
import { DEFAULT_FARM_ID, runWithFarmContext } from "@/db/tenant-context";
import { fusionarFichasConCatalogo, type ResultadoFusion } from "@/lib/feeding/fusion-catalogo";

function parseArgs(argv: readonly string[]) {
  const granja = argv.find((a) => a.startsWith("--granja="))?.slice("--granja=".length);
  return { granja, apply: argv.includes("--apply") };
}

/**
 * Lista las fincas a fusionar, por el pool de control.
 *
 * No puede ir por `db`: ese `SELECT` filtra por `app.current_farm_id` (la política `runtime_tenant_isolation`),
 * así que barrer "todas las granjas" devolvía la única del contexto y el comando reportaba haber recorrido la
 * tanda completa habiendo tocado una finca. La ruta de control es la convención del repo para enumerar fincas
 * (scripts/apply-reference-to-farms.ts y /api/superadmin/granjas).
 */
export async function listarGranjas(clave?: string): Promise<Array<typeof farms.$inferSelect>> {
  const ordenadas = (dónde?: SQL) => controlDb.select().from(farms).where(dónde).orderBy(asc(farms.name));
  if (!clave) return ordenadas();
  // `default` es la finca de siembra: se toma por su uuid canónico, no por el slug, para que la bandera signifique
  // lo mismo en todas las instancias. Cualquier otra clave se resuelve por slug y, si tiene forma de uuid, también
  // por id — comparar un slug contra `farms.id` sin filtro revienta en Postgres con
  // `invalid input syntax for type uuid`, que es lo que hacía `--granja=<nombre>` antes de este arreglo.
  if (clave === "default") return ordenadas(eq(farms.id, DEFAULT_FARM_ID));
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(clave)) {
    return ordenadas(or(eq(farms.id, clave), eq(farms.slug, clave)));
  }
  return ordenadas(eq(farms.slug, clave));
}

function reportar(nombre: string, r: ResultadoFusion): void {
  const modo = r.dryRun ? "seco" : "aplicado";
  console.log(`${nombre}: ${r.fichas} fichas · ${r.actualizadas} con cambios · ${r.camposEscritos} campos`
    + ` · ${r.sinVinculo} sin vínculo · ${r.igNoPublicado} IG fuera del catálogo (${modo})`);
  for (const fila of r.detalle.filter((f) => Object.keys(f.copias).length > 0)) {
    const copias = Object.entries(fila.copias).map(([campo, valor]) => `${campo}=${valor}`).join(" ");
    console.log(`  · ${fila.ig ?? "ficha propia"} «${fila.nombre}»: ${copias}`);
    if (fila.huecos.length) console.log(`      siguen vacíos: ${fila.huecos.join(", ")}`);
  }
  for (const falla of r.fallidas) console.error(`  ! ${falla.nombre}: ${falla.error}`);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const targets = await listarGranjas(args.granja);

  if (targets.length === 0) {
    console.error(`Ninguna granja se llama «${args.granja}».`);
    process.exit(2);
  }

  let fallidas = 0;
  for (const granja of targets) {
    const r = await runWithFarmContext(granja.id,
      () => fusionarFichasConCatalogo(granja.id, { dryRun: !args.apply }));
    reportar(`${granja.name} (${granja.slug})`, r);
    fallidas += r.fallidas.length;
  }
  if (!args.apply) console.log("DRY-RUN: nada escrito. Repite con --apply para fusionar de verdad.");
  process.exit(fallidas > 0 ? 1 : 0);
}

const isDirectExecution = Boolean(process.argv[1] && process.argv[1].endsWith("fusion-alimentos.ts"));
if (isDirectExecution) main().catch((error) => { console.error(error); process.exit(1); });
