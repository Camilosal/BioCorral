import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  addCsvColumns,
  applyCurationPatch,
  assertCsvShape,
  assertPatchVocabularios,
  decodeCsvBuffer,
  encodeCsvText,
  parseCsv,
  quoteCsvValue,
  splitCsvLine,
} from "@/lib/feeding/feed-master-csv";
import {
  assertCuratedVocabularios,
  dateOrNull,
  fieldSourcesOrNull,
} from "../scripts/load-feed-master-csv";

const CSV_REAL = path.join(process.cwd(), "docs/Catalogos/Catalogo Alimentos.csv");
const SCRIPT_CLI = path.join(process.cwd(), "scripts/apply-feed-master-curation.ts");

/** Fixture con la forma real del archivo: CRLF, comillado mixto, coma decimal. */
const FIXTURE = [
  '"ID","Grupo","MS %","Fecha revisión"',
  '"IG-015","Cereales y semillas","86,30",2026-11-22',
  '"IG-027","Cereales y semillas","",2026-11-22',
].join("\r\n") + "\r\n";

describe("Instrumento de curación del CSV del maestro de alimentos", () => {
  it("divide una línea conservando el texto crudo de cada campo", () => {
    const fields = splitCsvLine('"IG-015","Cereales y semillas","86,30",2026-11-22');
    expect(fields.map((f) => f.value)).toEqual(["IG-015", "Cereales y semillas", "86,30", "2026-11-22"]);
    expect(fields.map((f) => f.raw)).toEqual([
      '"IG-015"',
      '"Cereales y semillas"',
      '"86,30"',
      "2026-11-22",
    ]);
  });

  it("el parcheo reescribe solo las celdas nombradas y deja el resto byte a byte", () => {
    const parcheado = applyCurationPatch(FIXTURE, [
      { id: "IG-015", set: { "MS %": "86.3", "Grupo": "Cereales y semillas" } },
    ]);
    const lineas = parcheado.split("\r\n");
    expect(lineas[0]).toBe('"ID","Grupo","MS %","Fecha revisión"');
    expect(lineas[1]).toBe('"IG-015","Cereales y semillas","86.3",2026-11-22');
    // La fila no parchada queda intacta, incluidos su campo vacío y su fecha desnuda.
    expect(lineas[2]).toBe('"IG-027","Cereales y semillas","",2026-11-22');
  });

  it("rechaza un id desconocido y una columna inexistente en vez de escribir de más", () => {
    expect(() => applyCurationPatch(FIXTURE, [{ id: "IG-999", set: { "MS %": "1" } }])).toThrow(/IG-999/);
    expect(() => applyCurationPatch(FIXTURE, [{ id: "IG-015", set: { "MS": "1" } }])).toThrow(/MS/);
  });

  it("no deja escribir sobre un CSV mal formado", () => {
    // Una línea con menos campos que el header: el instrumento se niega en vez de
    // producir un archivo desalineado.
    const roto = '"ID","Grupo","MS %"\r\n"IG-015","Cereales"\r\n';
    expect(() => applyCurationPatch(roto, [{ id: "IG-015", set: { "MS %": "1" } }])).toThrow(/mal formado/);
    expect(() => addCsvColumns(roto, [{ label: "Rol", defaultValue: "alimento", quoted: false }])).toThrow(
      /mal formado/,
    );
    // Un campo con newline embebido partiría registros al escribir línea a línea.
    const embebido = '"ID","Grupo"\r\n"IG-015","tie\r\npo"\r\n';
    expect(() => assertCsvShape(embebido, 1)).toThrow(/newline embebido/);
    // Sin filas de datos el header no existe: debe decirlo claro, no reventar interno.
    expect(() => assertCsvShape("", 0)).toThrow(/no tiene filas de datos/);
  });

  it("un parche declara cada fila una sola vez: un objeto por fila, sin fusión", () => {
    // Contrato documentado en CurationPatchRow: la curación se autoría por fila y una
    // fila no puede quedar repartida entre objetos, aunque las columnas no choquen
    // (el caso fusionable el código lo resolvería; se prohíbe igual por contrato).
    expect(() =>
      applyCurationPatch(FIXTURE, [
        { id: "IG-015", set: { "MS %": "86.3" } },
        { id: "IG-015", set: { "Grupo": "Forrajes" } },
      ]),
    ).toThrow('El parche declara la fila "IG-015" dos veces; agrupe sus celdas en un solo objeto.');
  });

  it("rechaza un valor de parche con newline embebido nombrando fila y columna", () => {
    expect(() =>
      applyCurationPatch(FIXTURE, [{ id: "IG-015", set: { "MS %": "86\r\n30" } }]),
    ).toThrow(/fila "IG-015" columna "MS %" contiene un salto de línea/);
  });

  it("audita la columna de ids del archivo: etiqueta del header, forma IG-### y unicidad", () => {
    // Defectos ya presentes en el CSV, no introducidos por el parche: el candado de
    // igualdad de ids del CLI no los ve porque compara contra el mismo archivo.
    expect(() => assertCsvShape('"Nombre","Grupo"\r\n"IG-015","x"\r\n', 1)).toThrow(/no "ID"/);
    expect(() => assertCsvShape('"ID","Grupo"\r\n"IGX015","x"\r\n', 1)).toThrow(/forma IG-###/);
    expect(() => assertCsvShape('"ID","Grupo"\r\n"IG-015","x"\r\n"IG-015","y"\r\n', 2)).toThrow(
      /aparece dos veces en el archivo/,
    );
  });

  it("un carácter fuera de cp1252 lanza en vez de escribir UTF-8", () => {
    expect(() => encodeCsvText("maíz")).not.toThrow(); // latin-1 puro
    expect(() => encodeCsvText("ma\u00EDz \u2014 fibra")).not.toThrow(); // í y — vía mapa cp1252
    expect(() => encodeCsvText("pollo con ácaros \u2011 x")).toThrow(/no representable en cp1252/);
  });

  it("añade columnas al final con su estilo y su valor por defecto", () => {
    const conColumnas = addCsvColumns(FIXTURE, [
      { label: "Rol", defaultValue: "alimento", quoted: false },
      { label: "Base", defaultValue: null, quoted: true },
    ]);
    const lineas = conColumnas.split("\r\n");
    expect(lineas[0]).toBe('"ID","Grupo","MS %","Fecha revisión","Rol","Base"');
    expect(lineas[1]).toBe('"IG-015","Cereales y semillas","86,30",2026-11-22,alimento,""');
    expect(lineas[2]).toBe('"IG-027","Cereales y semillas","",2026-11-22,alimento,""');
  });

  it("un valor nuevo sale siempre comillado y parsea al mismo valor", () => {
    expect(quoteCsvValue('con "comillas" y, coma')).toBe('"con ""comillas"" y, coma"');
    expect(splitCsvLine(quoteCsvValue('con "comillas" y, coma'))[0].value).toBe('con "comillas" y, coma');
  });

  it("codificación: el texto sobrevive al viaje Buffer → texto → Buffer", () => {
    const original = fs.readFileSync(CSV_REAL);
    expect(encodeCsvText(decodeCsvBuffer(original)).equals(original)).toBe(true);
  });

  it("el CSV real sigue teniendo 126 filas, 41 columnas y sus ids en orden", () => {
    const texto = decodeCsvBuffer(fs.readFileSync(CSV_REAL));
    const ids = assertCsvShape(texto, 126);
    expect(ids).toHaveLength(126);
    expect(ids[0]).toBe("IG-001");
    expect(ids[125]).toBe("IG-126");
    expect(parseCsv(texto)[0]).toHaveLength(41);
  });
});

/**
 * Los rechazos que hasta ahora solo se ejercitaban por el camino feliz de la
 * carga. Cada uno falla con número de fila o nombrando la celda, que es lo que
 * hace falta cuando el catálogo tiene 126 filas y el error aparece a las 3 de la
 * madrugada sobre una copia parcheada.
 */
describe("Rechazos de la curación: vocabularios, fecha y fuentes", () => {
  const celdas = { rowRole: "alimento", fraction: null, state: null };

  it("Rol acepta los tres valores del spec y rechaza el resto", () => {
    for (const rol of ["alimento", "condicion", "referencia"]) {
      expect(assertCuratedVocabularios(2, { ...celdas, rowRole: rol }).rowRole).toBe(rol);
    }
    // El default heredado antes de curar era un texto libre: no es un rol.
    expect(() => assertCuratedVocabularios(7, { ...celdas, rowRole: "ingrediente" })).toThrow(
      /^Rol de fila inválido en fila 7: "ingrediente"$/,
    );
    expect(() => assertCuratedVocabularios(8, { ...celdas, rowRole: "" })).toThrow(
      /^Rol de fila inválido en fila 8: ""$/,
    );
    // Mayúsculas y espacios no se perdonan: la BD guarda el valor crudo.
    expect(() => assertCuratedVocabularios(9, { ...celdas, rowRole: " Alimento " })).toThrow(
      /^Rol de fila inválido en fila 9:/,
    );
  });

  it("Fracción y Estado admiten vacío pero ninguna palabra fuera del vocabulario", () => {
    // Vacío permitido (el spec lo dice): llega como null desde textOrNull.
    expect(assertCuratedVocabularios(2, celdas)).toEqual({
      rowRole: "alimento",
      fraction: null,
      state: null,
    });
    // La sonda es "mineral": ni fracción botánica ni animal, así que sigue fuera del vocabulario.
    // "insecto" ya no sirve para provocar el rechazo: entró a la lista al cerrar el sub-proyecto A,
    // donde IG-014 (Grillos enteros secos) lo necesita.
    expect(() => assertCuratedVocabularios(15, { ...celdas, fraction: "mineral" })).toThrow(
      /^Fracción fuera del vocabulario cerrado en fila 15: "mineral"$/,
    );
    // La memoria del hecho, ahora al revés: la palabra que borró siete celdas en la oleada D1 carga.
    expect(assertCuratedVocabularios(15, { ...celdas, fraction: "insecto" }).fraction).toBe("insecto");
    expect(() => assertCuratedVocabularios(16, { ...celdas, state: "fresca" })).toThrow(
      /^Estado fuera del vocabulario cerrado en fila 16: "fresca"$/,
    );
    // Un valor válido no estorba a los otros dos.
    expect(
      assertCuratedVocabularios(17, { rowRole: "condicion", fraction: "hoja", state: "fresco" }),
    ).toEqual({ rowRole: "condicion", fraction: "hoja", state: "fresco" });
  });

  it("Fecha consulta: la forma ISO no basta, hay que mirar el rango", () => {
    expect(dateOrNull("2026-12-25", 12)).toBe("2026-12-25");
    expect(dateOrNull("   ", 12)).toBeNull();
    expect(() => dateOrNull("25/12/2026", 12)).toThrow(/fuera de formato ISO en la fila 12 del CSV: "25\/12\/2026"/);
    expect(() => dateOrNull("2026-12", 12)).toThrow(/fuera de formato ISO/);
    // El regex solo fija la forma: estos dos pasaban y Postgres los rechazaba al
    // insertar, sin número de fila.
    expect(() => dateOrNull("2026-13-01", 47)).toThrow(/mes o día fuera de rango en la fila 47 del CSV: "2026-13-01"/);
    expect(() => dateOrNull("2026-00-10", 12)).toThrow(/mes o día fuera de rango/);
    expect(() => dateOrNull("2026-01-32", 12)).toThrow(/mes o día fuera de rango/);
    // El largo real de cada mes lo sigue decidiendo el tipo date de Postgres.
    expect(dateOrNull("2026-02-30", 12)).toBe("2026-02-30");
  });

  it("Fuente por campo exige un objeto campo → texto no vacío", () => {
    expect(fieldSourcesOrNull("")).toBeNull();
    expect(fieldSourcesOrNull('{"energy":"feedtables.com/content/maize"}')).toEqual({
      energy: "feedtables.com/content/maize",
    });
    expect(() => fieldSourcesOrNull("feedtables.com")).toThrow(/no es JSON válido/);
    expect(() => fieldSourcesOrNull('["energy"]')).toThrow(/debe ser un objeto JSON/);
    expect(() => fieldSourcesOrNull("null")).toThrow(/debe ser un objeto JSON/);
    expect(() => fieldSourcesOrNull('{"energy":5}')).toThrow(/La fuente del campo "energy"/);
    expect(() => fieldSourcesOrNull('{"Ca":"  "}')).toThrow(/debe ser texto no vacío/);
  });

  it("el instrumento no escribe un vocabulario imposible y el candado no se puede omitir", () => {
    expect(() => assertPatchVocabularios([{ id: "IG-015", set: { Rol: "" } }])).toThrow(
      /IG-015 escribe Rol="", fuera del vocabulario cerrado/,
    );
    expect(() => assertPatchVocabularios([{ id: "IG-021", set: { Fracción: "mineral" } }])).toThrow(
      /IG-021 escribe Fracción="mineral", fuera del vocabulario cerrado/,
    );
    expect(() => assertPatchVocabularios([{ id: "IG-022", set: { Estado: "fresca" } }])).toThrow(
      /IG-022 escribe Estado="fresca", fuera del vocabulario cerrado/,
    );
    // Vacío en Fracción/Estado no es falta; en Rol sí.
    expect(() =>
      assertPatchVocabularios([{ id: "IG-024", set: { Fracción: "", Estado: "", Rol: "referencia" } }]),
    ).not.toThrow();
    // Cuarto caso: `insecto` entró al vocabulario al cerrar A, así que el instrumento ya no lo
    // rechaza. Sin esta línea, ampliar la lista sería indistinguible de haberla roto.
    expect(() => assertPatchVocabularios([{ id: "IG-014", set: { Fracción: "insecto" } }])).not.toThrow();
    // El candado vive dentro de applyCurationPatch, no en el CLI: cualquier ruta de
    // escritura lo cruza, y lo cruza antes de mirar columnas (la FIXTURE no tiene
    // "Fracción", y el error sigue siendo el del vocabulario).
    expect(() =>
      applyCurationPatch(FIXTURE, [{ id: "IG-015", set: { Fracción: "mineral" } }]),
    ).toThrow(/fuera del vocabulario cerrado/);
  });

  it("el CSV real respeta los tres vocabularios cerrados", () => {
    const texto = decodeCsvBuffer(fs.readFileSync(CSV_REAL));
    const filas = parseCsv(texto);
    const header = filas[0];
    const indice = (label: string) => {
      const i = header.indexOf(label);
      expect(i, `columna "${label}" ausente`).toBeGreaterThan(-1);
      return i;
    };
    const Rol = indice("Rol");
    const Fraccion = indice("Fracción");
    const Estado = indice("Estado");
    const Fecha = indice("Fecha consulta");
    const Fuente = indice("Fuente por campo");
    const datos = filas.slice(1);
    expect(datos).toHaveLength(126);
    datos.forEach((fila, i) => {
      // Mismos rechazos que arriba, ahora sobre las 126 filas reales: si una celda
      // vuelve a salirse del vocabulario, falla aquí y no en la carga.
      expect(() =>
        assertCuratedVocabularios(i + 2, {
          rowRole: fila[Rol].trim(),
          fraction: fila[Fraccion].trim() || null,
          state: fila[Estado].trim() || null,
        }),
      ).not.toThrow();
      expect(() => dateOrNull(fila[Fecha], i + 2)).not.toThrow();
      expect(() => fieldSourcesOrNull(fila[Fuente])).not.toThrow();
    });
    expect(new Set(datos.map((fila) => fila[Rol].trim())).size).toBe(3);
  });
});

/** El único escritor de la fuente de verdad: su ruta de aborto deja la copia byte a byte. */

function runCli(args: string[]): { status: number; stderr: string } {
  try {
    execFileSync("npx", ["tsx", SCRIPT_CLI, ...args], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
    return { status: 0, stderr: "" };
  } catch (err) {
    const e = err as { status?: number; stderr?: string };
    return { status: e.status ?? -1, stderr: String(e.stderr ?? "") };
  }
}

describe("CLI apply-feed-master-curation sobre copia desechable", () => {
  it("aborta sin tocar el archivo: carácter fuera de cp1252 y CSV que no es el maestro", { timeout: 90000 }, () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "curacion-cli-"));
    try {
      // Escenario 1: copia del archivo real + parche con emoji. El aborta ocurre en
      // encodeCsvText, después de los candados y antes del writeFileSync.
      const copia = path.join(dir, "Catalogo Alimentos.csv");
      fs.copyFileSync(CSV_REAL, copia);
      const original = fs.readFileSync(copia);
      const parcheEmoji = path.join(dir, "emoji.json");
      fs.writeFileSync(
        parcheEmoji,
        JSON.stringify([{ id: "IG-015", set: { Grupo: "pollo \u{1F433}" } }]),
        "utf8",
      );
      const falloCodificacion = runCli(["--patch", parcheEmoji, "--csv", copia]);
      expect(falloCodificacion.status).toBe(1);
      expect(falloCodificacion.stderr).toMatch(/no representable en cp1252/);
      expect(fs.readFileSync(copia).equals(original)).toBe(true);

      // Escenario 2: un CSV de 2 filas (el FIXTURE, forma perfecta pero no el maestro
      // de 126): el candado assertCsvShape(texto, 126) aborta antes de escribir.
      const noMaestro = path.join(dir, "no-maestro.csv");
      fs.writeFileSync(noMaestro, FIXTURE, "utf8");
      const antes = fs.readFileSync(noMaestro);
      const parcheOk = path.join(dir, "ok.json");
      fs.writeFileSync(
        parcheOk,
        JSON.stringify([{ id: "IG-015", set: { Grupo: "Forrajes" } }]),
        "utf8",
      );
      const falloCandado = runCli(["--csv", noMaestro, "--patch", parcheOk]);
      expect(falloCandado.status).toBe(1);
      expect(falloCandado.stderr).toMatch(/debe tener 126 filas/);
      // --csv funcionó en cualquier posición (aquí antes de --patch): abortó por el
      // candado de filas, no por una ruta inexistente.
      expect(fs.readFileSync(noMaestro).equals(antes)).toBe(true);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
