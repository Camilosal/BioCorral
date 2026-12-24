import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  addCsvColumns,
  applyCurationPatch,
  assertCsvShape,
  decodeCsvBuffer,
  encodeCsvText,
  parseCsv,
  quoteCsvValue,
  splitCsvLine,
} from "@/lib/feeding/feed-master-csv";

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

  it("el CSV real sigue teniendo 126 filas, 32 columnas y sus ids en orden", () => {
    const texto = decodeCsvBuffer(fs.readFileSync(CSV_REAL));
    const ids = assertCsvShape(texto, 126);
    expect(ids).toHaveLength(126);
    expect(ids[0]).toBe("IG-001");
    expect(ids[125]).toBe("IG-126");
    expect(parseCsv(texto)[0]).toHaveLength(32);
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
