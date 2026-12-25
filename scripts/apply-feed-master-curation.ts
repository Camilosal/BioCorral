/**
 * Escribe curaduría en docs/Catalogos/Catalogo Alimentos.csv sin romper su
 * codificación ni reescribir las celdas ajenas al parche. Toda la lógica vive en
 * src/lib/feeding/feed-master-csv.ts (probada en tests/feed-master-csv.test.ts);
 * este archivo es el borde: argumentos, disco y verificación posterior.
 *
 * Uso:
 *   npx tsx scripts/apply-feed-master-curation.ts --add-columns
 *   npx tsx scripts/apply-feed-master-curation.ts --patch /tmp/curacion.json
 *   ... [--csv <ruta>]  # sobrescribe el path del catálogo (pruebas sobre copia)
 *
 * --patch recibe un JSON con la forma [{ "id": "IG-015", "set": { "Base": "Maíz" } }].
 * Contrato del parche: una fila se declara una sola vez, con todas sus celdas
 * agrupadas en un único objeto `set`; el instrumento no fusiona dos objetos con el
 * mismo id, ni con columnas disjuntas, y ningún valor puede llevar \r o \n.
 * El parche es entrada transitoria: la curación queda en el CSV, que es lo que se
 * commitea.
 */
import fs from "node:fs";
import path from "node:path";
import {
  addCsvColumns,
  applyCurationPatch,
  assertCsvShape,
  decodeCsvBuffer,
  encodeCsvText,
  splitCsvLine,
  type CurationPatchRow,
} from "@/lib/feeding/feed-master-csv";

/** --csv <ruta> en cualquier posición; sin él, el catálogo real (camino por defecto). */
function csvPath(argv: string[]): string {
  const indice = argv.indexOf("--csv");
  if (indice < 0) return path.resolve(process.cwd(), "docs/Catalogos/Catalogo Alimentos.csv");
  const ruta = argv[indice + 1];
  if (!ruta) throw new Error("--csv requiere la ruta del archivo.");
  argv.splice(indice, 2);
  return path.resolve(ruta);
}

/**
 * Las nueve columnas del sub-proyecto A, en el orden del spec §5.
 *
 * Un solo criterio de comillado: `--patch` siempre comilla el valor que escribe
 * (es el camino por el que entró la curación de 2026-12-25), así que
 * `--add-columns` comilla también sus defaults. Antes `Rol` y `Fecha consulta`
 * declaraban `quoted: false` y dejaban `alimento` desnudo junto a celdas
 * `"condicion"` comilladas en la misma columna: dos criterios para un mismo
 * campo, que es justo lo que este instrumento existe para no producir.
 */
const COLUMNAS_NUEVAS = [
  { label: "Base", defaultValue: null, quoted: true },
  { label: "Fracción", defaultValue: null, quoted: true },
  { label: "Estado", defaultValue: null, quoted: true },
  { label: "Rol", defaultValue: "alimento", quoted: true },
  { label: "Nota de estado", defaultValue: null, quoted: true },
  { label: "Fecha consulta", defaultValue: null, quoted: true },
  { label: "Rango publicado", defaultValue: null, quoted: true },
  { label: "Veredicto por campo", defaultValue: null, quoted: true },
  { label: "Fuente por campo", defaultValue: null, quoted: true },
] as const;

function main(): void {
  const argv = process.argv.slice(2);
  const csvPathReal = csvPath(argv);
  const modo = argv[0];
  const original = fs.readFileSync(csvPathReal);
  const texto = decodeCsvBuffer(original);

  let salida: string;
  if (modo === "--add-columns") {
    salida = addCsvColumns(texto, COLUMNAS_NUEVAS);
  } else if (modo === "--patch") {
    const archivo = argv[1];
    if (!archivo) throw new Error("--patch requiere la ruta del JSON de curaduría.");
    const parche = JSON.parse(fs.readFileSync(archivo, "utf8")) as CurationPatchRow[];
    if (!Array.isArray(parche)) throw new Error("El JSON de curaduría debe ser un arreglo de filas.");
    // Los tres vocabularios cerrados se validan dentro de `applyCurationPatch`:
    // así no existe ruta de escritura que pueda omitir el candado.
    salida = applyCurationPatch(texto, parche);
  } else {
    throw new Error("Modo desconocido. Uso: --add-columns | --patch <archivo.json>");
  }

  // El archivo se escribe solo si la forma verificada aguanta: mismas 126 filas,
  // mismos ids en el mismo orden.
  const idsAntes = assertCsvShape(texto, 126);
  const idsDespues = assertCsvShape(salida, 126);
  if (idsAntes.join(",") !== idsDespues.join(",")) {
    throw new Error("La escritura cambió los ids o su orden. No se escribe el archivo.");
  }

  const bytes = encodeCsvText(salida);
  fs.writeFileSync(csvPathReal, bytes);
  console.log(
    JSON.stringify({
      modo,
      filas: idsDespues.length,
      // Cotado consciente de comillas, como el módulo: un split(",") contaría mal
      // cualquier etiqueta futura con coma dentro del comillado.
      columnas: splitCsvLine(salida.split("\r\n")[0]).length,
      bytes: bytes.length,
    }),
  );
}

try {
  main();
} catch (err) {
  console.error("[apply-feed-master-curation] Fallo:", err instanceof Error ? err.message : err);
  process.exit(1);
}
