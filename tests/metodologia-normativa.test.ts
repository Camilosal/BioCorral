import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import sitemap from "@/app/sitemap";
import {
  METODOLOGIA_ANCLAS,
  METODOLOGIA_DOC,
  METODOLOGIA_LIMITES,
  METODOLOGIA_MANTENIMIENTO,
  METODOLOGIA_PARAMETROS,
  METODOLOGIA_PREFIJOS,
} from "@/lib/metodologia";
import { NORMATIVE_CATALOG_VERSION } from "@/lib/normative-catalog";
import { resolveOgImageDimensions } from "@/lib/seo";
import { NORMATIVA_ADVERTENCIA, NORMATIVA_IMAGEN, NORMATIVA_ITEMS, NORMATIVA_PANEL, NORMATIVA_RESUMEN, NORMATIVA_VERSION } from "@/lib/normativa";

const read = (relative: string) => fs.readFileSync(path.join(process.cwd(), relative), "utf-8");
const formulas = read("docs/formulas-y-calculos.md");
const catalogSeed = read("db/seed/normative-catalog-canonical.sql");
const seedLine = (file: string, prefix: string) => {
  const lines = read(file).split("\n").filter((line) => line.trimStart().startsWith(prefix));
  expect(lines.length, `${file}: filas con ${prefix}`).toBe(1);
  return lines[0];
};
/** Fila del seed canónico de un ítem, con las comillas escapadas de SQL ya deshechas. */
const seedRow = (id: string) => seedLine("db/seed/normative-catalog-canonical.sql", `('${id}',`).replace(/''/g, "'");

describe("metodología — cada cifra se recalcula del repositorio", () => {
  it("el conteo de fichas, secciones y prefijos coincide con el documento de fórmulas", () => {
    const fichas = formulas.match(/^### [A-Z]{2,4}-\d{2}/gm) ?? [];
    expect(fichas.length, "fichas en docs/formulas-y-calculos.md").toBe(METODOLOGIA_DOC.fichas);

    const secciones = formulas.match(/^## \d+\./gm) ?? [];
    expect(secciones.length, "secciones numeradas del documento").toBe(METODOLOGIA_DOC.secciones);

    const conteo = new Map<string, number>();
    for (const ficha of fichas) {
      const prefijo = ficha.replace("### ", "").split("-")[0];
      conteo.set(prefijo, (conteo.get(prefijo) ?? 0) + 1);
    }
    expect(METODOLOGIA_PREFIJOS, "los prefijos citados no son los del documento").toEqual(
      expect.arrayContaining([...conteo.keys()].map((codigo) => expect.objectContaining({ codigo }))),
    );
    expect(METODOLOGIA_PREFIJOS.length).toBe(conteo.size);
    expect(METODOLOGIA_PREFIJOS.reduce((suma, p) => suma + p.fichas, 0)).toBe(fichas.length);
    for (const prefijo of METODOLOGIA_PREFIJOS) {
      expect(conteo.get(prefijo.codigo), `prefijo ${prefijo.codigo}`).toBe(prefijo.fichas);
    }
  });

  it("los seis campos de la ficha y la fecha de trazabilidad son literales del documento", () => {
    for (const campo of METODOLOGIA_DOC.camposFicha) {
      expect(formulas, `campo de ficha ${campo}`).toContain(`| **${campo}** |`);
    }
    expect(formulas).toContain(`el **${METODOLOGIA_DOC.fechaVerificacion}**`);
    expect(read("src/lib/metodologia.ts")).toContain(METODOLOGIA_DOC.fechaVerificacion);
  });

  it("toda cita textual de la página existe literalmente en el documento de fórmulas", () => {
    for (const [clave, cita] of Object.entries(METODOLOGIA_DOC.citas)) {
      expect(formulas.includes(cita), `la cita «${clave}» no es literal del documento`).toBe(true);
    }
  });

  it("los parámetros de referencia: el número citado es el del dump canónico", () => {
    const dump = read(METODOLOGIA_PARAMETROS.dump);
    expect(dump).toContain(`Contenido: ${METODOLOGIA_PARAMETROS.claves} parámetros de referencia.`);
    expect(dump.match(/^\s*\('/gm) ?? []).toHaveLength(METODOLOGIA_PARAMETROS.claves);
    expect(seedLine(METODOLOGIA_PARAMETROS.dump, "('eggs.storage_temp_max_c',")).toContain("'15'");
    expect(seedLine(METODOLOGIA_PARAMETROS.dump, "('eggs.storage_humidity_min_pct',")).toContain("'75'");
  });

  it("la app se niega a calcular con un valor sin confirmar (HTTP 428) y propaga en seco", () => {
    const settings = read(METODOLOGIA_PARAMETROS.archivo);
    expect(settings).toContain(METODOLOGIA_PARAMETROS.claseError);
    expect(settings).toContain(`statusCode = ${METODOLOGIA_PARAMETROS.http}`);
    expect(read("package.json")).toContain(`"${METODOLOGIA_PARAMETROS.scriptPropagacion}"`);
    expect(METODOLOGIA_DOC.citas.propagacion).toContain(METODOLOGIA_PARAMETROS.scriptPropagacion);
  });

  it("cada ancla de cálculo existe en disco y contiene el símbolo citado", () => {
    expect(METODOLOGIA_ANCLAS.length).toBeGreaterThanOrEqual(8);
    for (const ancla of METODOLOGIA_ANCLAS) {
      expect(fs.existsSync(path.join(process.cwd(), ancla.archivo)), `falta ${ancla.archivo}`).toBe(true);
      expect(read(ancla.archivo).includes(ancla.token), `${ancla.archivo}: sin ${ancla.token}`).toBe(true);
      if (ancla.codigo !== "—" && !ancla.codigo.startsWith("§")) {
        expect(formulas, `${ancla.codigo} no es una ficha del documento`).toContain(`### ${ancla.codigo} ·`);
      }
    }
  });

  it("los siete pasos de mantenimiento son literales de la sección 16", () => {
    expect(METODOLOGIA_MANTENIMIENTO.pasos).toHaveLength(7);
    for (const paso of METODOLOGIA_MANTENIMIENTO.pasos) {
      expect(formulas.includes(paso), `paso no literal: ${paso.slice(0, 40)}`).toBe(true);
    }
  });

  it("los límites declarados no prometen lo que el repositorio no hace", () => {
    const texto = METODOLOGIA_LIMITES.map((l) => `${l.titulo} ${l.texto}`).join(" ");
    expect(texto).toMatch(/no es un motor certificado|no certifica/);
    expect(texto).toMatch(/no sustituye|no reemplaza/i);
    expect(read("src/lib/metodologia.ts"), "no se debe afirmar una licencia de datos no publicada").not.toContain("CC BY-SA");
  });
});

describe("normativa — espejo verificado del catálogo curado de la app", () => {
  it("son exactamente los doce ítems del seed canónico", () => {
    const idsSeed = [...catalogSeed.matchAll(/^\s*\('([a-z0-9-]+)',/gm)].map((m) => m[1]);
    expect(idsSeed).toHaveLength(12);
    expect(NORMATIVA_ITEMS.map((i) => i.id).sort()).toEqual([...idsSeed].sort());
  });

  it("cada campo citado es literal de la fila del catálogo normativo", () => {
    for (const item of NORMATIVA_ITEMS) {
      const fila = seedRow(item.id);
      for (const campo of ["codigo", "autoridad", "jurisdiccion", "etiquetaTipo", "titulo", "alcance", "notaVerificacion", "fuenteEtiqueta", "rutaApp", "moduloEtiqueta"] as const) {
        expect(fila.includes(item[campo]), `${item.id}: «${campo}» no está en el seed`).toBe(true);
      }
      expect(fila, `${item.id}: estado distinto al del seed`).toContain(`'${item.estado}'`);
    }
  });

  it("ningún ítem afirma una implementación sin archivo y símbolo reales", () => {
    for (const item of NORMATIVA_ITEMS) {
      for (const ancla of item.implementa) {
        expect(fs.existsSync(path.join(process.cwd(), ancla.archivo)), `${item.id}: falta ${ancla.archivo}`).toBe(true);
        expect(read(ancla.archivo).includes(ancla.token), `${item.id}: ${ancla.archivo} no contiene ${ancla.token}`).toBe(true);
      }
      expect(item.limite.length, `${item.id}: sin límite declarado`).toBeGreaterThan(30);
    }
  });

  it("la Res. ICA 30292/2017 figura como antecedente reemplazado, no como norma de compostaje", () => {
    const item = NORMATIVA_ITEMS.find((i) => i.id === "norm-ica-30292-agrosavia")!;
    expect(item.estado).toBe("reemplazado");
    expect(item.limite).toContain("094488");
    expect(item.limite).toContain("AGROSAVIA");
    expect(item.implementa.map((a) => a.archivo)).toContain("src/lib/compost-formula.ts");
    expect(seedRow(item.id)).toContain("'reemplazado'");
  });

  it("la NTC 1240 se declara voluntaria, sólo de gallina y con el rango de bodega canónico", () => {
    const item = NORMATIVA_ITEMS.find((i) => i.id === "norm-ntc-1240")!;
    expect(item.alcance).toContain("voluntaria");
    expect(item.alcance).toContain("no aplica por extensión a huevo de codorniz ni de pato");
    expect(item.limite).toContain("10–15 °C");
    expect(item.limite).toContain("75–85 %");
    expect(formulas).toContain("| Temperatura ideal de bodega de huevo | 10–15 °C |");
    expect(formulas).toContain("| Humedad ideal de bodega de huevo | 75–85 % |");
    expect(read("src/lib/normativa.ts"), "no repetir el rango 13–18 °C que el catálogo aún conserva").not.toContain("13 °C");
  });

  it("el bienestar animal no se vende como certificación: la Res. 16409/2024 no está implementada", () => {
    const item = NORMATIVA_ITEMS.find((i) => i.id === "norm-bienestar-205-8452")!;
    expect(item.codigo).toContain("16409/2024");
    expect(item.limite).toMatch(/no emite|no certifica/);
    const app = read("src/app/api/sanidad/bioseguridad/route.ts");
    expect(app).toContain("VALID_WELFARE_SCORES");
    expect(item.implementa.map((a) => a.archivo)).toContain("src/lib/sanitary-locks.ts");
  });

  it("el registro sanitario de predio (Res. 12486/2023) se declara informativo", () => {
    const item = NORMATIVA_ITEMS.find((i) => i.id === "norm-ica-12486")!;
    expect(item.limite).toMatch(/no se tramita|no sustituye el trámite/i);
    expect(item.implementa.map((a) => a.archivo)).toContain("src/lib/bitacora-content.ts");
  });

  it("el recuento por estado y por tipo se recalcula de los ítems", () => {
    const pendientes = NORMATIVA_ITEMS.filter((i) => i.estado === "pendiente").length;
    expect(NORMATIVA_RESUMEN).toEqual({
      total: NORMATIVA_ITEMS.length,
      verificadas: NORMATIVA_ITEMS.filter((i) => i.estado === "verificado").length,
      pendientes,
      reemplazados: NORMATIVA_ITEMS.filter((i) => i.estado === "reemplazado").length,
      porTipo: {
        norma: NORMATIVA_ITEMS.filter((i) => i.tipo === "norma").length,
        estandar: NORMATIVA_ITEMS.filter((i) => i.tipo === "estandar").length,
        guia: NORMATIVA_ITEMS.filter((i) => i.tipo === "guia").length,
      },
    });
    expect(NORMATIVA_RESUMEN.total).toBe(12);
    expect(NORMATIVA_RESUMEN.pendientes).toBe(11);
    expect(NORMATIVA_RESUMEN.reemplazados).toBe(1);
    expect(NORMATIVA_RESUMEN.verificadas).toBe(0);
    expect(NORMATIVA_RESUMEN.porTipo).toEqual({ norma: 5, estandar: 3, guia: 4 });
    expect(NORMATIVA_PANEL.etiquetas.join(" ")).toContain(NORMATIVE_CATALOG_VERSION);
  });

  it("la versión citada es la del módulo del catálogo y la advertencia niega valor legal", () => {
    expect(NORMATIVA_VERSION).toBe(NORMATIVE_CATALOG_VERSION);
    expect(NORMATIVA_ADVERTENCIA.texto).toMatch(/guía operativa, no asesoría legal/);
    expect(NORMATIVA_ADVERTENCIA.texto).toMatch(/ICA/);
    expect(NORMATIVA_ADVERTENCIA.enlaces.map((e) => e.href)).toContain("/contacto");
    for (const item of NORMATIVA_ITEMS) {
      expect(item.alcance.length, `${item.id}: alcance vacío`).toBeGreaterThan(40);
    }
  });

  it("la página se apoya en la captura real de la pantalla de catálogos", () => {
    expect(NORMATIVA_IMAGEN.src).toBe("/images/guia/catalogo-normas.webp");
    expect(fs.existsSync(path.join(process.cwd(), "public", NORMATIVA_IMAGEN.src)), "falta la captura").toBe(true);
    expect(NORMATIVA_IMAGEN.pie.includes("Configuración")).toBe(true);
    expect(read("src/app/normativa/page.tsx")).toContain("NORMATIVA_IMAGEN");
    // La captura mide 1200×820 en disco: sin registro propio, SEO-02 le aplicaría el fallback 1200×750.
    expect(resolveOgImageDimensions(NORMATIVA_IMAGEN.src), "dimensiones OG declaradas").toEqual({ width: 1200, height: 820 });
    expect(read("src/app/normativa/page.tsx")).toContain("ogImage: NORMATIVA_IMAGEN.src");
  });
});

describe("páginas nuevas y descubrimiento", () => {
  const PAGINAS = ["/metodologia", "/normativa"];

  it("existen, usan el shell público y no llaman a ningún backend", () => {
    for (const ruta of ["src/app/metodologia/page.tsx", "src/app/normativa/page.tsx"]) {
      const source = read(ruta);
      expect(source, `${ruta}: PublicPageShell`).toContain("PublicPageShell");
      expect(source, `${ruta}: buildPageMetadata`).toContain("buildPageMetadata");
      expect(source.includes("apiFetch"), `${ruta}: apiFetch`).toBe(false);
      expect(/\bfetch\s*\(/.test(source), `${ruta}: fetch`).toBe(false);
    }
    for (const lib of ["src/lib/metodologia.ts", "src/lib/normativa.ts"]) {
      const source = read(lib);
      expect(/\bfetch\s*\(/.test(source), `${lib}: fetch`).toBe(false);
      expect(source.includes("apiFetch"), `${lib}: apiFetch`).toBe(false);
    }
  });

  it("van en el sitemap y en las fechas de modificación estáticas", () => {
    const urls = sitemap().map((e) => e.url);
    const seo = read("src/lib/seo.ts");
    for (const pagina of PAGINAS) {
      expect(urls, `sitemap sin ${pagina}`).toContain(`https://biocorral.iwage.co${pagina}`);
      expect(seo, `seo.ts sin ${pagina}`).toContain(`"${pagina}": "2026-12-23"`);
    }
  });

  it("se descubren desde el footer, el menú de escritorio y la ayuda", () => {
    const footer = read("src/components/LandingFooter.tsx");
    const nav = read("src/components/LandingDesktopNav.tsx");
    const ayuda = read("src/app/ayuda/page.tsx");
    for (const href of PAGINAS.map((p) => `"${p}"`)) {
      expect(footer, `footer ${href}`).toContain(href);
      expect(nav, `nav ${href}`).toContain(href);
      expect(ayuda, `ayuda ${href}`).toContain(href);
    }
  });
});
