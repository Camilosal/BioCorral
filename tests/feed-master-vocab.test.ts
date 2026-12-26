// tests/feed-master-vocab.test.ts
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  FEED_FRACTION_VALUES,
  FEED_ROW_ROLE_VALUES,
  FEED_STATE_VALUES,
  FEED_STATUS_VALUES,
  esVocabulario,
} from "@/lib/feeding/feed-master-vocab";

const leer = (rel: string) => fs.readFileSync(path.join(process.cwd(), rel), "utf-8");

describe("vocabularios cerrados del maestro de alimentos", () => {
  it("conservan exactamente el contenido que fijó el sub-proyecto A", () => {
    expect(FEED_ROW_ROLE_VALUES).toEqual(["alimento", "condicion", "referencia"]);
    expect(FEED_FRACTION_VALUES).toHaveLength(20);
    expect(FEED_FRACTION_VALUES[0]).toBe("grano");
    expect(FEED_FRACTION_VALUES[19]).toBe("parte aérea");
    expect(FEED_STATE_VALUES).toHaveLength(16);
    expect(FEED_STATE_VALUES[0]).toBe("fresco");
    expect(FEED_STATE_VALUES[15]).toBe("peletizado");
  });

  it("el ciclo de vida tiene dos valores y ningún tercero", () => {
    expect(FEED_STATUS_VALUES).toEqual(["published", "retirada"]);
  });

  it("`esVocabulario` rechaza lo desconocido y el vacío", () => {
    expect(esVocabulario(FEED_ROW_ROLE_VALUES, "alimento")).toBe(true);
    expect(esVocabulario(FEED_ROW_ROLE_VALUES, "alimento ")).toBe(false);
    expect(esVocabulario(FEED_STATE_VALUES, "")).toBe(false);
    expect(esVocabulario(FEED_FRACTION_VALUES, undefined)).toBe(false);
  });

  it("el módulo neutro es la única casa: el cargador del CSV dejó de declarar los vocabularios", () => {
    const cargador = leer("src/lib/feeding/feed-master-csv.ts");
    for (const nombre of ["FEED_ROW_ROLE_VALUES", "FEED_FRACTION_VALUES", "FEED_STATE_VALUES"]) {
      expect(cargador, `${nombre} sigue declarado en el cargador del CSV`).not.toMatch(
        new RegExp(`export const ${nombre}\\s*=`),
      );
    }
  });

  it("`RowRole` del catálogo ya no es una lista duplicada", () => {
    expect(leer("src/lib/feeding/standard-feed-catalog.ts")).not.toMatch(
      /export type RowRole = "alimento"/,
    );
  });
});
