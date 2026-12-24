import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { REPOSITORIO, segmentarRutasRepo, urlArchivoRepo } from "@/lib/repositorio";
import { METODOLOGIA_DOC, METODOLOGIA_MANTENIMIENTO, METODOLOGIA_PARAMETROS } from "@/lib/metodologia";

const leer = (relative: string) => fs.readFileSync(path.join(process.cwd(), relative), "utf-8");

describe("repositorio — una cita pública tiene que abrirse", () => {
  it("las carpetas van al árbol y los archivos al blob", () => {
    expect(urlArchivoRepo("src/lib")).toMatch(/\/tree\/[^/]+\/src\/lib$/);
    expect(urlArchivoRepo("src/lib/repositorio.ts")).toContain("/blob/");
    expect(urlArchivoRepo("src/lib/repositorio.ts").startsWith(REPOSITORIO)).toBe(true);
  });

  it("LICENSE es un archivo sin extensión y ./ no cambia el enlace", () => {
    expect(urlArchivoRepo("LICENSE")).toContain("/blob/");
    expect(urlArchivoRepo("./docs/formulas-y-calculos.md")).toBe(urlArchivoRepo("docs/formulas-y-calculos.md"));
  });

  it("el enlace sale anclado a una revisión del repositorio", () => {
    expect(urlArchivoRepo("README.md")).toMatch(new RegExp(`^${REPOSITORIO}/(?:blob|tree)/[^/]+/README\\.md$`));
  });

  it("no hay una segunda URL de repositorio escrita a mano", () => {
    for (const archivo of ["src/lib/metodologia.ts", "src/lib/prensa.ts", "src/lib/open-source.ts", "src/app/llms.txt/route.ts"]) {
      expect(leer(archivo), `${archivo}: URL de repo duplicada`).not.toMatch(/github\.com\/Camilosal\/BioCorral\/(?:blob|tree)/);
    }
  });
});

describe("repositorio — rutas dentro de texto legible", () => {
  it("la ruta se enlaza y la puntuación queda fuera del enlace", () => {
    const segmentos = segmentarRutasRepo("Ver docs/formulas-y-calculos.md.");
    expect(segmentos.map((s) => [s.archivo ?? null, s.texto])).toEqual([
      [null, "Ver "],
      ["docs/formulas-y-calculos.md", "docs/formulas-y-calculos.md"],
      [null, "."],
    ]);
  });

  it("un enlace markdown del documento muestra su etiqueta y enlaza la ruta del repositorio", () => {
    const segmentos = segmentarRutasRepo("Verificar en el [diccionario de datos](data-dictionary.md).", "docs");
    const enlace = segmentos.find((s) => s.archivo);
    expect(enlace?.archivo).toBe("docs/data-dictionary.md");
    expect(enlace?.texto).toBe("diccionario de datos");
    expect(segmentos.filter((s) => !s.archivo).every((s) => !s.texto.includes("]"))).toBe(true);
  });

  it("un destino externo no se disfraza de ruta del repositorio", () => {
    const segmentos = segmentarRutasRepo("Es [abierto](https://github.com/Camilosal/BioCorral).", "docs");
    expect(segmentos.filter((s) => s.archivo)).toEqual([]);
  });

  it("toda ruta que /metodologia enlaza existe en el repositorio", () => {
    const rutas = [
      METODOLOGIA_DOC.ruta,
      METODOLOGIA_PARAMETROS.dump,
      ...METODOLOGIA_MANTENIMIENTO.pasos.flatMap((paso) => segmentarRutasRepo(paso, "docs").filter((s) => s.archivo).map((s) => s.archivo!)),
    ];
    expect(rutas.length).toBeGreaterThan(3);
    for (const ruta of rutas) {
      expect(fs.existsSync(path.join(process.cwd(), ruta)), `falta ${ruta}`).toBe(true);
    }
  });

  it("la página enlaza las rutas en vez de imprimirlas como texto", () => {
    const fuente = leer("src/app/metodologia/page.tsx");
    expect(fuente).toContain("EnlaceArchivoRepo archivo={METODOLOGIA_DOC.ruta}");
    expect(fuente).toContain("EnlaceArchivoRepo archivo={METODOLOGIA_PARAMETROS.dump}");
    expect(fuente).toContain('<TextoConRutas texto={plain(paso)} base="docs"');
  });
});
