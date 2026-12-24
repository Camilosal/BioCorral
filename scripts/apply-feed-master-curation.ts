/**
 * Escribe curaduría en docs/Catalogos/Catalogo Alimentos.csv sin romper su
 * codificación ni reescribir las celdas ajenas al parche. Toda la lógica vive en
 * src/lib/feeding/feed-master-csv.ts (probada en tests/feed-master-csv.test.ts);
 * este archivo es el borde: argumentos, disco y verificación posterior.
 *
 * Uso:
 *   npx tsx scripts/apply-feed-master-curation.ts --add-columns
 *   npx tsx scripts/apply-feed-master-curation.ts --patch /tmp/curacion.json
 *
 * --patch recibe un JSON con la forma [{ "id": "IG-015", "set": { "Base": "Maíz" } }].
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
  type CurationPatchRow,
} from "@/lib/feeding/feed-master-csv";

const CSV_PATH = path.resolve(process.cwd(), "docs/Catalogos/Catalogo Alimentos.csv");

/** Las nueve columnas del sub-proyecto A, en el orden del spec §5. */
const COLUMNAS_NUEVAS = [
  { label: "Base", defaultValue: null, quoted: true },
  { label: "Fracción", defaultValue: null, quoted: true },
  { label: "Estado", defaultValue: null, quoted: true },
  { label: "Rol", defaultValue: "alimento", quoted: false },
  { label: "Nota de estado", defaultValue: null, quoted: true },
  { label: "Fecha consulta", defaultValue: null, quoted: false },
  { label: "Rango publicado", defaultValue: null, quoted: true },
  { label: "Veredicto por campo", defaultValue: null, quoted: true },
  { label: "Fuente por campo", defaultValue: null, quoted: true },
] as const;

function main(): void {
  const modo = process.argv[2];
  const original = fs.readFileSync(CSV_PATH);
  const texto = decodeCsvBuffer(original);

  let salida: string;
  if (modo === "--add-columns") {
    salida = addCsvColumns(texto, COLUMNAS_NUEVAS);
  } else if (modo === "--patch") {
    const archivo = process.argv[3];
    if (!archivo) throw new Error("--patch requiere la ruta del JSON de curaduría.");
    const parche = JSON.parse(fs.readFileSync(archivo, "utf8")) as CurationPatchRow[];
    if (!Array.isArray(parche)) throw new Error("El JSON de curaduría debe ser un arreglo de filas.");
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
  fs.writeFileSync(CSV_PATH, bytes);
  console.log(
    JSON.stringify({
      modo,
      filas: idsDespues.length,
      columnas: salida.split("\r\n")[0].split(",").length,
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
