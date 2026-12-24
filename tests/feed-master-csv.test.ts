import { describe, expect, it } from "vitest";
import fs from "node:fs";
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

  it("rechaza un parche que nombra dos veces la misma fila", () => {
    // La segunda escritura pasaría por encima de la primera y perdería curación sin aviso.
    expect(() =>
      applyCurationPatch(FIXTURE, [
        { id: "IG-015", set: { "MS %": "86.3" } },
        { id: "IG-015", set: { "Grupo": "Forrajes" } },
      ]),
    ).toThrow(/dos veces/);
  });

  it("un carácter fuera de cp1252 lanza en vez de escribir UTF-8", () => {
    expect(() => encodeCsvText("maíz")).not.toThrow(); // latin-1 puro
    expect(() => encodeCsvText("ma\u00EDz \u2014 fibra")).not.toThrow(); // í y – vía mapa cp1252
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
