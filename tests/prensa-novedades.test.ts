import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import sitemap from "@/app/sitemap";
import { SPECIES_PAGES } from "@/lib/species-pages";
import {
  PRENSA_CAPTURAS,
  PRENSA_CIFRAS,
  PRENSA_CONTACTO,
  PRENSA_GRAFICOS,
  PRENSA_LIMITES,
  PRENSA_LOGOS,
  PRENSA_LICENCIA_CODIGO,
  PRENSA_PALETA,
  PRENSA_REPO,
  PRENSA_TEXTOS,
  PRENSA_VERIFICADO,
} from "@/lib/prensa";
import { buildSoftwareNode, STATIC_ROUTE_LAST_MODIFIED } from "@/lib/seo";
import { NOVEDADES_PIEZAS, NOVEDADES_VERSIONES, ultimaVersionPublicada } from "@/lib/novedades";
import { APP_BRAND, APP_DEVELOPER } from "@/lib/branding";
import { LEGAL } from "@/lib/legal";

const read = (relative: string) => fs.readFileSync(path.join(process.cwd(), relative), "utf-8");
const changelog = read("CHANGELOG.md");

/** Lee el tamaño real de un WebP o PNG sin dependencias externas (patrón de seo-sitemap-og). */
function readImageDimensions(relPublicPath: string): { width: number; height: number } {
  const b = fs.readFileSync(path.join(process.cwd(), "public", relPublicPath.replace(/^\//, "")));
  if (relPublicPath.endsWith(".png")) {
    return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
  }
  const chunk = b.toString("ascii", 12, 16);
  if (chunk === "VP8X") {
    return { width: 1 + b.readUIntLE(24, 3), height: 1 + b.readUIntLE(27, 3) };
  }
  if (chunk === "VP8 ") {
    return { width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff };
  }
  const bits = b.readUInt32LE(21);
  return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
}

const cifra = (etiqueta: string) => {
  const encontrada = PRENSA_CIFRAS.find((c) => c.etiqueta === etiqueta);
  expect(encontrada, `falta la cifra "${etiqueta}"`).toBeDefined();
  return encontrada!;
};

describe("novedades — el registro es el changelog, no una copia inventada", () => {
  const headers = [...changelog.matchAll(/^## \[([^\]]+)\](?: - (\d{4}-\d{2}-\d{2}))?/gm)].map((m) => ({
    version: m[1],
    fecha: m[2] ?? "",
  }));

  it("cada versión publicada existe en el changelog con su fecha exacta", () => {
    for (const entrada of NOVEDADES_VERSIONES.filter((v) => v.estado === "publicada")) {
      const header = headers.find((h) => h.version === entrada.version);
      expect(header, `CHANGELOG.md no tiene la versión ${entrada.version}`).toBeTruthy();
      expect(header!.fecha, `fecha de ${entrada.version}`).toBe(entrada.fecha);
    }
  });

  it("la entrada en preparación es el Unreleased del changelog, sin fecha inventada", () => {
    const pendientes = NOVEDADES_VERSIONES.filter((v) => v.estado === "en_preparacion");
    expect(pendientes.length).toBe(1);
    expect(pendientes[0].version).toBe("Sin publicar");
    expect(headers.map((h) => h.version)).toContain("Unreleased");
  });

  it("no se omite ninguna versión publicada del changelog", () => {
    const delChangelog = headers
      .filter((h) => /^\d+\.\d+\.\d+$/.test(h.version))
      .map((h) => h.version)
      .sort();
    const delRegistro = NOVEDADES_VERSIONES.filter((v) => v.estado === "publicada")
      .map((v) => v.version)
      .sort();
    expect(delRegistro).toEqual(delChangelog);
  });

  it("cada cambio cita un archivo del repositorio que contiene literalmente lo afirmado", () => {
    for (const entrada of NOVEDADES_VERSIONES) {
      expect(entrada.cambios.length, `${entrada.version} sin cambios`).toBeGreaterThan(0);
      for (const cambio of entrada.cambios) {
        expect(fs.existsSync(path.join(process.cwd(), cambio.evidencia.archivo)), cambio.evidencia.archivo).toBe(true);
        if (cambio.evidencia.texto) {
          expect(
            read(cambio.evidencia.archivo).includes(cambio.evidencia.texto),
            `${cambio.evidencia.archivo} no contiene "${cambio.evidencia.texto}"`,
          ).toBe(true);
        }
      }
    }
  });

  it("las piezas del sitio enlazan rutas públicas y su evidencia existe", () => {
    const urls = sitemap().map((e) => e.url);
    for (const pieza of NOVEDADES_PIEZAS) {
      expect(pieza.ruta.startsWith("/"), pieza.ruta).toBe(true);
      expect(Object.keys(STATIC_ROUTE_LAST_MODIFIED), `sitemap sin ${pieza.ruta}`).toContain(pieza.ruta);
      expect(urls, `sitemap sin ${pieza.ruta}`).toContain(`https://biocorral.iwage.co${pieza.ruta}`);
      expect(fs.existsSync(path.join(process.cwd(), pieza.evidencia.archivo)), pieza.evidencia.archivo).toBe(true);
      if (pieza.evidencia.texto) {
        expect(read(pieza.evidencia.archivo).includes(pieza.evidencia.texto), pieza.evidencia.archivo).toBe(true);
      }
    }
  });

  it("el JSON-LD del software declara la última versión publicada del changelog", () => {
    const ultima = headers
      .filter((h) => /^\d+\.\d+\.\d+$/.test(h.version))
      .sort((a, b) => (a.fecha < b.fecha ? 1 : -1))[0];
    expect(ultimaVersionPublicada()).toBe(ultima.version);
    expect(buildSoftwareNode().softwareVersion).toBe(ultima.version);
  });

  it("la página usa el shell público y no llama a ningún backend", () => {
    const source = read("src/app/recursos/novedades/page.tsx");
    expect(source).toContain("PublicPageShell");
    expect(source).toContain("buildPageMetadata");
    expect(source.includes("apiFetch"), "apiFetch en novedades").toBe(false);
    expect(/\bfetch\s*\(/.test(source), "fetch en novedades").toBe(false);
  });
});

describe("prensa — cada afirmación se recomputa del repositorio", () => {
  it("las especies son las páginas de especie del sitio", () => {
    expect(cifra("especies gestionadas en un solo modelo").valor).toBe(String(SPECIES_PAGES.length));
  });

  it("las fichas de cálculo se cuentan del documento de fórmulas", () => {
    const fichas = read("docs/formulas-y-calculos.md").match(/^### [A-Z]{2,4}-\d{2}/gm) ?? [];
    expect(cifra("fichas de cálculo publicadas, con su fórmula").valor).toBe(String(fichas.length));
  });

  it("los parámetros de referencia se cuentan del dump canónico", () => {
    const tuplas = read("db/seed/reference-settings-canonical.sql").match(/^\s*\('/gm) ?? [];
    expect(cifra("parámetros de referencia curados").valor).toBe(String(tuplas.length));
  });

  it("el catálogo normativo: doce referencias y cero verificadas", () => {
    const lineas = read("db/seed/normative-catalog-canonical.sql").split("\n");
    const items = lineas.filter((l) => /^\s*\('(norm|std|guia)-/.test(l));
    expect(cifra("referencias normativas cargadas en el catálogo").valor).toBe(String(items.length));
    expect(items.some((l) => /'verificado'/.test(l)), "el seed declara referencias verificadas").toBe(false);
    expect(cifra("de esas referencias verificadas contra el texto vigente").valor).toBe("0");
  });

  it("las capturas, las pruebas, las rutas públicas y las calculadoras se cuentan en disco", () => {
    const webp = fs.readdirSync(path.join(process.cwd(), "public/images/guia")).filter((f) => f.endsWith(".webp"));
    expect(cifra("capturas reales de pantalla publicadas").valor).toBe(String(webp.length));

    const tests = fs.readdirSync(path.join(process.cwd(), "tests")).filter((f) => f.endsWith(".test.ts"));
    expect(cifra("archivos de prueba automatizada").valor).toBe(String(tests.length));

    expect(cifra("páginas públicas indexables del sitio").valor).toBe(String(Object.keys(STATIC_ROUTE_LAST_MODIFIED).length));

    const herramientas = path.join(process.cwd(), "src/app/recursos/herramientas");
    const vivas = fs
      .readdirSync(herramientas)
      .filter((d) => fs.existsSync(path.join(herramientas, d, "page.tsx")));
    expect(cifra("calculadoras abiertas, sin cuenta y sin enviar datos").valor).toBe(String(vivas.length));
  });

  it("cada cifra cita un archivo del repositorio que existe", () => {
    for (const entrada of PRENSA_CIFRAS) {
      expect(fs.existsSync(path.join(process.cwd(), entrada.fuente)), entrada.fuente).toBe(true);
    }
  });

  it("los activos de marca existen y miden lo que la página declara", () => {
    const activos = [...PRENSA_LOGOS, ...PRENSA_GRAFICOS, ...PRENSA_CAPTURAS];
    expect(activos.length, "el kit no tiene suficientes activos").toBeGreaterThanOrEqual(10);
    for (const activo of activos) {
      const ruta = path.join(process.cwd(), "public", activo.ruta.replace(/^\//, ""));
      expect(fs.existsSync(ruta), activo.ruta).toBe(true);
      expect(readImageDimensions(activo.ruta), `${activo.ruta} dimensiones`).toEqual({
        width: activo.ancho,
        height: activo.alto,
      });
    }
  });

  it("la paleta sale de los tokens, no de la memoria", () => {
    const tokens = JSON.parse(read("tokens/tokens.json"));
    expect(PRENSA_PALETA.length).toBeGreaterThanOrEqual(8);
    for (const color of PRENSA_PALETA) {
      const clave = color.token.replace(/^color\./, "");
      expect(tokens.color[clave], `token ${color.token} inexistente`).toBeTruthy();
      expect(color.hex.toLowerCase(), color.token).toBe(String(tokens.color[clave]).toLowerCase());
    }
  });

  it("la licencia declarada es la del archivo LICENSE", () => {
    expect(read("LICENSE").startsWith("GNU AFFERO GENERAL PUBLIC LICENSE")).toBe(true);
    expect(PRENSA_LICENCIA_CODIGO).toContain("AGPL-3.0");
    expect(PRENSA_REPO).toBe("https://github.com/Camilosal/BioCorral");
  });

  it("los textos base caben y no inventan audiencia", () => {
    expect(PRENSA_TEXTOS.corta.length).toBeLessThanOrEqual(160);
    expect(PRENSA_TEXTOS.media.length).toBeLessThanOrEqual(400);
    const conjunto = [PRENSA_TEXTOS.corta, PRENSA_TEXTOS.media, PRENSA_TEXTOS.larga].join(" ");
    expect(conjunto).not.toMatch(/\d[\d.,]*\s*(usuarios|productores|granjas|clientes|ventas)\b/i);
    expect(conjunto).not.toMatch(/l[íi]der|el m[áa]s usado|certificad[oa] por/i);
  });

  it("el contacto es el mismo que usan las páginas legales", () => {
    expect(PRENSA_CONTACTO.email).toBe(LEGAL.email);
    expect(PRENSA_CONTACTO.operado).toBe(LEGAL.razonSocial);
    expect(PRENSA_CONTACTO.nit).toBe(LEGAL.nit);
    expect(PRENSA_CONTACTO.ciudad).toBe(LEGAL.ciudad);
    expect(PRENSA_CONTACTO.marca).toBe(LEGAL.marca);
    expect(PRENSA_CONTACTO.slogan).toBe(APP_BRAND.slogan);
    expect(PRENSA_CONTACTO.desarrollador.nombre).toBe(APP_DEVELOPER.name);
  });

  it("los límites dicen lo que el repositorio aún no puede defender", () => {
    const textos = PRENSA_LIMITES.map((l) => `${l.titulo} ${l.texto}`).join(" ");
    expect(textos).toMatch(/consentimiento|autorizaci/i);
    expect(textos).toMatch(/cero|0 de 12/);
    expect(textos).toMatch(/no certifica|no es un sello/i);
    expect(textos).toMatch(/precios de terceros|no citamos cuánto cuesta/i);
    expect(textos, "los límites no advierten del nombre antiguo en pantalla").toMatch(/El Gallinero/);
    expect(PRENSA_VERIFICADO).toMatch(/\d{4}/);
  });

  it("las capturas declaran que aún muestran el nombre anterior del producto", () => {
    const fuente = read("src/app/prensa/page.tsx");
    expect(fuente).toContain("todavía dice «El Gallinero»");
    expect(PRENSA_LIMITES.map((l) => l.texto).join(" ")).toContain("pendiente de despliegue");
  });

  it("la página usa el shell público, no llama a ningún backend y se descubre desde el sitio", () => {
    const source = read("src/app/prensa/page.tsx");
    expect(source).toContain("PublicPageShell");
    expect(source).toContain("buildPageMetadata");
    expect(source.includes("apiFetch"), "apiFetch en prensa").toBe(false);
    expect(/\bfetch\s*\(/.test(source), "fetch en prensa").toBe(false);

    expect(sitemap().map((e) => e.url)).toContain("https://biocorral.iwage.co/prensa");
    expect(read("src/lib/seo.ts")).toContain('"/prensa": "2026-12-23"');
    expect(read("src/components/LandingFooter.tsx")).toContain('"/prensa"');
    expect(read("src/components/LandingDesktopNav.tsx")).toContain('"/prensa"');
  });
});
