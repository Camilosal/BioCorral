import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import sitemap from "@/app/sitemap";
import { BITACORA_ARTICLES } from "@/lib/bitacora-content";
import { guides } from "@/lib/guide-data";
import { buildPageMetadata, buildSoftwareNode, resolveOgImageDimensions, STATIC_ROUTE_LAST_MODIFIED } from "@/lib/seo";

function readImageDimensions(relPublicPath: string): { width: number; height: number } {
  const fullPath = path.join(process.cwd(), "public", relPublicPath.replace(/^\//, ""));
  const b = fs.readFileSync(fullPath);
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

describe("SEO-01 y SEO-02 — Sitemap granular y dimensiones OG reales", () => {
  it("publica BioCorral como software y enlaza al repositorio renombrado", () => {
    const software = buildSoftwareNode();

    expect(software.name).toBe("BioCorral");
    expect(software.codeRepository).toBe("https://github.com/Camilosal/BioCorral");
    expect(software.license).toBe("https://github.com/Camilosal/BioCorral/blob/main/LICENSE");
  });

  it("sitemap cubre todas las rutas públicas sin duplicados ni rutas privadas", () => {
    const entries = sitemap();
    const expectedCount =
      Object.keys(STATIC_ROUTE_LAST_MODIFIED).length + BITACORA_ARTICLES.length + guides.length;
    expect(entries.length).toBe(expectedCount);

    const urls = entries.map((e) => e.url);
    expect(new Set(urls).size).toBe(expectedCount);
    for (const url of urls) {
      expect(url.startsWith("https://biocorral.iwage.co")).toBe(true);
      expect(url).not.toMatch(/\/(dashboard|api|login)(\/|$)/);
      // F3: ninguna ruta privada de la app (/inicio, /configuracion/*, ...) en el sitemap.
      expect(url).not.toMatch(/\/(inicio|configuracion|exportar|analisis)(\/|$)/);
    }
    expect(urls).toContain("https://biocorral.iwage.co/planes");
    expect(urls.some((url) => /\/planes\/(semilla|ciclo-60d|semestral-ponedora|mediano-mensual)$/.test(url))).toBe(false);

    const uniqueDates = new Set(
      entries.map((e) =>
        e.lastModified instanceof Date
          ? e.lastModified.toISOString().slice(0, 10)
          : String(e.lastModified).slice(0, 10),
      ),
    );
    expect(uniqueDates.size).toBeGreaterThanOrEqual(2);
  });

  it("resolveOgImageDimensions y buildPageMetadata declaran el tamaño real en disco de todos los activos", () => {
    const guiaWebps = fs
      .readdirSync(path.join(process.cwd(), "public/images/guia"))
      .filter((name) => name.endsWith(".webp"))
      .map((name) => `/images/guia/${name}`);

    const pathsToVerify = new Set<string>([
      ...guiaWebps,
      "/images/heroes/inicio-2x.webp",
      "/traceability-flow.png",
      "/hero-illustration.png",
      "/hero-illustration.webp",
      "/modules-diagram.png",
      "/logo-biocorral-horizontal.webp",
      "/logo-biocorral.webp",
      "/logo-biocorral-mark.webp",
      "/icon-192.png",
      "/icon-512.png",
      ...BITACORA_ARTICLES.map((a) => a.image.src),
    ]);

    for (const imgPath of pathsToVerify) {
      const actual = readImageDimensions(imgPath);
      const declared = resolveOgImageDimensions(imgPath);
      expect(declared).toEqual(actual);

      const metadata = buildPageMetadata({
        title: "Prueba",
        description: "Descripción de prueba",
        path: "/prueba",
        ogImage: imgPath,
        ogImageAlt: "Alt de prueba",
      });
      const images = metadata.openGraph?.images;
      const first = Array.isArray(images) ? images[0] : images;
      expect(first && typeof first === "object" && "width" in first ? first.width : null).toBe(
        actual.width,
      );
      expect(first && typeof first === "object" && "height" in first ? first.height : null).toBe(
        actual.height,
      );
    }
  });
});

describe("SEO-03 — el encabezado visible nombra la página, no repite la marca", () => {
  const SHELL = /<PublicPageShell[\s\S]{0,240}?\btitle=(?:"([^"]*)"|\{([A-Za-z_]\w*)\})/;

  /** El encabezado llega como literal o como constante del propio archivo: hay que resolverla. */
  function encabezadoDe(archivo: string, patron: RegExp): string {
    const src = fs.readFileSync(path.join(process.cwd(), archivo), "utf8");
    const m = src.match(patron);
    expect(m, `${archivo} no declara su encabezado`).not.toBeNull();
    const valor = (m![1] ?? m![2] ?? "").trim();
    if (!/^[A-Za-z_]\w*$/.test(valor)) return valor;
    return src.match(new RegExp(`const ${valor} = "([^"]*)"`))?.[1]?.trim() ?? valor;
  }

  const ENCABEZADOS: [string, RegExp][] = [
    ["src/app/planes/page.tsx", SHELL],
    ["src/app/funcionalidades/page.tsx", SHELL],
    ["src/app/recursos/herramientas/punto-de-equilibrio/page.tsx", SHELL],
    ["src/app/recursos/herramientas/costo-por-huevo/page.tsx", SHELL],
    ["src/app/recursos/herramientas/presupuesto-seguimiento/page.tsx", SHELL],
    ["src/components/guide/GuideIndexView.tsx", /<h1[^>]*>([^<]*)<\/h1>/],
  ];

  it("ninguna página pública abre con BioCorral en el <h1>", () => {
    for (const [archivo, patron] of ENCABEZADOS) {
      const encabezado = encabezadoDe(archivo, patron);
      expect(encabezado, `${archivo} quedó sin encabezado reconocible`).not.toHaveLength(0);
      expect(encabezado, `encabezado en ${archivo}`).not.toMatch(/BioCorral/);
    }
  });
});
