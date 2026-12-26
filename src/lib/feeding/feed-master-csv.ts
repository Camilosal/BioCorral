/**
 * Lectura y escritura del CSV de curación del maestro de alimentos
 * (docs/Catalogos/Catalogo Alimentos.csv). El archivo viene de Excel: latin-1 con
 * bytes cp1252 en el rango C1, terminadores CRLF y comillado mixto (el texto va
 * comillado; los enums y las fechas, desnudos; los números usan coma decimal y por
 * eso van comillados).
 *
 * La escritura es por campo, no por reescritura del archivo: conservar el texto
 * crudo de las celdas ajenas al parche es lo que hace revisable el diff de
 * curaduría. Un valor nuevo sale siempre comillado, que parsea al mismo valor.
 */

// El CSV proviene de Excel (cp1252): los bytes 0x80-0x9F son imprimibles
// (p. ej. 0x96 = "–" en "salvado con 5–11 % fibra cruda") y la decodificación
// latin1 los deja como controles C1 invisibles. Se remapean a sus equivalentes
// cp1252 para reproducir exactamente los valores del catálogo quemado.
export const CP1252_C1: Record<number, string> = {
  0x80: "\u20AC", 0x82: "\u201A", 0x83: "\u0192", 0x84: "\u201E", 0x85: "\u2026",
  0x86: "\u2020", 0x87: "\u2021", 0x88: "\u02C6", 0x89: "\u2030", 0x8a: "\u0160",
  0x8b: "\u2039", 0x8c: "\u0152", 0x8e: "\u017D", 0x91: "\u2018", 0x92: "\u2019",
  0x93: "\u201C", 0x94: "\u201D", 0x95: "\u2022", 0x96: "\u2013", 0x97: "\u2014",
  0x98: "\u02DC", 0x99: "\u2122", 0x9a: "\u0161", 0x9b: "\u203A", 0x9c: "\u0153",
  0x9e: "\u017E", 0x9f: "\u0178",
};

/**
 * Los tres vocabularios cerrados de las columnas de agrupación (spec §3), en una
 * sola fuente: el cargador los valida al insertar y el instrumento de curación los
 * valida al escribir el parche, para que un valor imposible se rompa contra quien
 * lo escribe y no contra la carga de las 126 filas. Vacío es válido en `Fracción`
 * y `Estado` (el spec lo permite); en `Rol` no.
 */
export const FEED_ROW_ROLE_VALUES = ["alimento", "condicion", "referencia"] as const;
export type FeedRowRole = (typeof FEED_ROW_ROLE_VALUES)[number];

export const FEED_FRACTION_VALUES = [
  "grano", "plántula", "harina", "torta", "salvado", "semilla", "raíz", "tubérculo",
  "rizoma", "cormo", "hoja", "tallo", "larva", "prepupa", "lombriz", "pulpa", "fruto",
  "insecto", "inflorescencia", "parte aérea",
] as const;
export type FeedFraction = (typeof FEED_FRACTION_VALUES)[number];

export const FEED_STATE_VALUES = [
  "fresco", "seco", "molido", "partido", "germinado", "cocido", "crudo", "deshidratado",
  "desgrasado", "integral", "pelado", "tratado", "sin_tratar", "hidropónico", "ensilado", "peletizado",
] as const;
export type FeedState = (typeof FEED_STATE_VALUES)[number];

const CP1252_C1_INVERSO: Record<string, number> = Object.fromEntries(
  Object.entries(CP1252_C1).map(([byte, caracter]) => [caracter, Number(byte)]),
);

export function decodeCsvBuffer(buffer: Buffer): string {
  return buffer
    .toString("latin1")
    .replace(/[\u0080-\u009F]/g, (ch) => CP1252_C1[ch.charCodeAt(0)] ?? ch);
}

/** Inverso exacto de decodeCsvBuffer: un carácter no representable lanza. */
export function encodeCsvText(text: string): Buffer {
  const bytes = Buffer.alloc(text.length);
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code <= 0xff) {
      bytes[i] = code;
      continue;
    }
    const cp1252 = CP1252_C1_INVERSO[text[i]];
    if (cp1252 === undefined) {
      // codePointAt, no charCodeAt: un par sustituto (p. ej. un emoji) se reporta
      // como su punto de código real, que es un carácter localizable.
      const punto = text.codePointAt(i) ?? code;
      throw new Error(
        `Carácter no representable en cp1252 (posición ${i}): U+${punto.toString(16).toUpperCase()}. ` +
          "El CSV de curación es latin-1; revisar el valor antes de escribirlo.",
      );
    }
    bytes[i] = cp1252;
  }
  return bytes;
}

/** Parser CSV (RFC-4180): campos entrecomillados, comillas escapadas, CRLF/LF. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += c;
      }
    } else if (c === '"') {
      inQuotes = true;
    } else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      field = "";
      if (row.length > 1 || row[0] !== "") rows.push(row);
      row = [];
    } else {
      field += c;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

export interface CsvField {
  /** Texto crudo tal cual está en el archivo, comillas incluidas. */
  raw: string;
  /** Valor ya descomillado y con las comillas escapadas resueltas. */
  value: string;
}

/** Divide una línea física en campos conservando el texto crudo de cada uno. */
export function splitCsvLine(line: string): CsvField[] {
  const fields: CsvField[] = [];
  let i = 0;
  while (true) {
    if (line[i] === '"') {
      let j = i + 1;
      let value = "";
      while (j < line.length) {
        if (line[j] === '"') {
          if (line[j + 1] === '"') {
            value += '"';
            j += 2;
          } else {
            j++;
            break;
          }
        } else {
          value += line[j];
          j++;
        }
      }
      fields.push({ raw: line.slice(i, j), value });
      i = j;
    } else {
      let j = i;
      while (j < line.length && line[j] !== ",") j++;
      fields.push({ raw: line.slice(i, j), value: line.slice(i, j) });
      i = j;
    }
    if (line[i] === ",") {
      i++;
      continue;
    }
    return fields;
  }
}

export function quoteCsvValue(value: string): string {
  return `"${value.replace(/"/g, '""')}"`;
}

function splitLines(text: string): string[] {
  const lines = text.split("\r\n");
  return lines[lines.length - 1] === "" ? lines.slice(0, -1) : lines;
}

/**
 * Verifica la forma del archivo y devuelve los ids de las filas de datos en orden.
 * El instrumento opera línea a línea, así que exige un registro por línea física:
 * si parseCsv cuenta más registros que líneas, hay un campo con newline embebido y
 * escribir por línea partiría un registro.
 *
 * También audita la columna de ids del archivo ya en disco (etiqueta del header,
 * forma IG-###, unicidad): un id duplicado o mal formado en el CSV desviaría un
 * parche en silencio y el candado de igualdad de ids del CLI no puede verlo porque
 * compara contra el mismo archivo defectuoso.
 */
export function assertCsvShape(text: string, expectedRowCount: number): string[] {
  const lines = splitLines(text);
  if (lines.length < 2) {
    throw new Error(
      `El CSV no tiene filas de datos (${lines.length} línea(s) leída(s)): falta el header o el archivo está vacío.`,
    );
  }
  const etiquetaId = splitCsvLine(lines[0])[0].value;
  if (etiquetaId !== "ID") {
    throw new Error(
      `La primera columna del header se llama "${etiquetaId}", no "ID": este instrumento identifica cada fila por la columna 0.`,
    );
  }
  const registros = parseCsv(text);
  if (registros.length !== lines.length) {
    throw new Error(
      `El CSV tiene ${registros.length} registros en ${lines.length} líneas físicas: hay un campo con ` +
        "newline embebido. Este instrumento escribe línea a línea y no puede aplicarse así.",
    );
  }
  const columnas = splitCsvLine(lines[0]).length;
  for (const [indice, linea] of lines.entries()) {
    const campos = splitCsvLine(linea).length;
    if (campos !== columnas) {
      throw new Error(
        `La línea ${indice + 1} tiene ${campos} campos y el header ${columnas}: el CSV está mal formado.`,
      );
    }
  }
  const ids = lines.slice(1).map((linea) => splitCsvLine(linea)[0].value);
  if (ids.length !== expectedRowCount) {
    throw new Error(
      `El CSV debe tener ${expectedRowCount} filas de datos; se leyeron ${ids.length}.`,
    );
  }
  for (const [indice, id] of ids.entries()) {
    if (!/^IG-\d{3}$/.test(id)) {
      throw new Error(
        `La línea ${indice + 2} lleva el id "${id}", que no tiene la forma IG-###: la columna 0 del maestro son ids de fila.`,
      );
    }
    const repetido = ids.indexOf(id);
    if (repetido !== indice) {
      throw new Error(
        `El id "${id}" aparece dos veces en el archivo (líneas ${repetido + 2} y ${indice + 2}): un parche nombraría esa id y no sabría a cuál fila escribir.`,
      );
    }
  }
  return ids;
}

export interface CsvColumnSpec {
  label: string;
  /** Valor con el que se rellenan las 126 filas; null las deja vacías. */
  defaultValue: string | null;
  /** false emite el default de las filas de datos desnudo, como "Fecha revisión" y "Prioridad"; el header va siempre comillado, este flag no lo gobierna. */
  quoted: boolean;
}

/** Forma mínima exigida a cualquier texto que se vaya a escribir: header + filas con el mismo número de campos, sin newline embebido. */
function assertCsvForma(text: string): string[] {
  return assertCsvShape(text, splitLines(text).length - 1);
}

/** Añade columnas al final del CSV sin tocar ninguna celda existente. */
export function addCsvColumns(text: string, specs: readonly CsvColumnSpec[]): string {
  assertCsvForma(text);
  const lines = splitLines(text);
  const columnas = splitCsvLine(lines[0]).length;
  const existentes = splitCsvLine(lines[0]).map((campo) => campo.value);
  for (const spec of specs) {
    if (existentes.includes(spec.label)) {
      throw new Error(`La columna "${spec.label}" ya existe en el CSV.`);
    }
  }
  const añadidas = lines.map((linea, indice) => {
    const trozos = specs.map((spec) => {
      if (indice === 0) return quoteCsvValue(spec.label); // el header del CSV real va 100 % comillado
      const valor = spec.defaultValue ?? "";
      if (valor === "") return spec.quoted ? '""' : "";
      return spec.quoted ? quoteCsvValue(valor) : valor;
    });
    return `${linea},${trozos.join(",")}`;
  });
  const camposHeader = splitCsvLine(añadidas[0]).length;
  if (camposHeader !== columnas + specs.length) {
    throw new Error(
      `El header resultante tiene ${camposHeader} campos, se esperaban ${columnas} + ${specs.length}.`,
    );
  }
  return añadidas.join("\r\n") + "\r\n";
}

export interface CurationPatchRow {
  /**
   * Id de la fila (columna "ID"). Contrato: una fila se declara una sola vez —
   * todas sus celdas van agrupadas en este único objeto `set`. El instrumento no
   * fusiona dos objetos con el mismo id, ni siquiera con columnas disjuntas: la
   * curación se autoría por fila y una fila no puede quedar repartida entre
   * objetos. Ver tests/feed-master-csv.test.ts.
   */
  id: string;
  /** Etiqueta de columna del CSV → valor nuevo. Ningún valor puede contener \r o \n. */
  set: Record<string, string>;
}

/**
 * Los vocabularios cerrados del spec §3 que un parche puede escribir, con su
 * tolerancia al vacío: `Rol` siempre nombra un rol; `Fracción` y `Estado` admiten
 * celda vacía (una raíz sin fracción declarada es curación honesta, no error).
 * Viven aquí, junto a las listas, para que cargador, instrumento y tests compartan
 * una sola fuente en vez de tres copias que se desincronicen.
 */
const VOCABULARIOS_DE_PATCH: ReadonlyArray<{
  readonly etiqueta: string;
  readonly valores: readonly string[];
  readonly permiteVacio: boolean;
}> = [
  { etiqueta: "Rol", valores: FEED_ROW_ROLE_VALUES, permiteVacio: false },
  { etiqueta: "Fracción", valores: FEED_FRACTION_VALUES, permiteVacio: true },
  { etiqueta: "Estado", valores: FEED_STATE_VALUES, permiteVacio: true },
];

/**
 * Rechaza un parche que escriba un valor imposible para esos tres campos. Corre
 * dentro de `applyCurationPatch`, así que ninguna ruta de escritura puede
 * omitirlo: antes el `Fracción` imposible se descubría minutos después, en la
 * carga de las 126 filas, con el catálogo ya tocado.
 */
export function assertPatchVocabularios(parche: readonly CurationPatchRow[]): void {
  for (const fila of parche) {
    for (const { etiqueta, valores, permiteVacio } of VOCABULARIOS_DE_PATCH) {
      if (!(etiqueta in fila.set)) continue;
      const valor = String(fila.set[etiqueta] ?? "").trim();
      const prohibido =
        valor === "" ? !permiteVacio : !valores.includes(valor);
      if (prohibido) {
        throw new Error(
          `${fila.id} escribe ${etiqueta}="${valor}", fuera del vocabulario cerrado (${valores.join(", ")}).`,
        );
      }
    }
  }
}

/** Parcha celdas concretas conservando byte a byte todo lo que no se nombra. */
export function applyCurationPatch(text: string, patch: readonly CurationPatchRow[]): string {
  assertCsvForma(text);
  assertPatchVocabularios(patch);
  const lines = splitLines(text);
  const header = splitCsvLine(lines[0]);
  const indiceDe = (label: string): number => {
    const indice = header.findIndex((campo) => campo.value === label);
    if (indice < 0) throw new Error(`Columna ausente en el header del CSV: "${label}"`);
    return indice;
  };
  const filaDe = (id: string): number => {
    const indice = lines.findIndex(
      (linea, i) => i > 0 && splitCsvLine(linea)[0].value === id,
    );
    if (indice < 0) throw new Error(`El CSV no tiene ninguna fila con id "${id}".`);
    return indice;
  };
  const salida = [...lines];
  const vistas = new Set<string>();
  for (const cambio of patch) {
    if (vistas.has(cambio.id)) {
      throw new Error(
        `El parche declara la fila "${cambio.id}" dos veces; agrupe sus celdas en un solo objeto.`,
      );
    }
    vistas.add(cambio.id);
    const fila = filaDe(cambio.id);
    const campos = splitCsvLine(salida[fila]);
    for (const [label, valor] of Object.entries(cambio.set)) {
      if (/[\r\n]/.test(valor)) {
        throw new Error(
          `El valor para la fila "${cambio.id}" columna "${label}" contiene un salto de línea: ` +
            "el instrumento escribe un registro por línea física y un newline embebido partiría el CSV.",
        );
      }
      campos[indiceDe(label)] = { raw: quoteCsvValue(valor), value: valor };
    }
    salida[fila] = campos.map((campo) => campo.raw).join(",");
  }
  return salida.join("\r\n") + "\r\n";
}
