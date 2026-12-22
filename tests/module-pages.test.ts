import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import sitemap from "@/app/sitemap";
import { guides } from "@/lib/guide-data";
import { MODULE_PAGES, getModulePage } from "@/lib/module-pages";
import { fitSeoDescription, fitSeoTitle, resolveOgImageDimensions } from "@/lib/seo";

const PUBLIC_TOOLS = [
  "/recursos/herramientas/p1",
  "/recursos/herramientas/punto-de-equilibrio",
  "/recursos/herramientas/costo-por-huevo",
  "/recursos/herramientas/presupuesto-seguimiento",
];

describe("páginas de módulo — los cinco bloques de la superficie A", () => {
  it("hay páginas de módulo y cada una trae qué resuelve, captura real, flujo de 3 pasos, enlaces y qué no hace", () => {
    expect(MODULE_PAGES.length).toBeGreaterThanOrEqual(2);
    for (const m of MODULE_PAGES) {
      expect(m.queResuelve.trim().length, `${m.slug}: qué resuelve`).toBeGreaterThan(60);

      expect(m.captura.alt.trim().length, `${m.slug}: alt de la captura`).toBeGreaterThan(20);

      expect(m.flujo, `${m.slug}: flujo`).toHaveLength(3);
      for (const [i, paso] of m.flujo.entries()) {
        expect(paso.paso.trim().length, `${m.slug}: paso ${i + 1}`).toBeGreaterThan(3);
        expect(paso.detalle.trim().length, `${m.slug}: detalle ${i + 1}`).toBeGreaterThan(30);
      }

      expect(m.queNoHace.length, `${m.slug}: qué no hace`).toBeGreaterThanOrEqual(1);
      for (const limite of m.queNoHace) {
        expect(limite.trim().length, `${m.slug}: límite`).toBeGreaterThan(20);
      }
    }
  });

  it("la captura existe en public/ y sus medidas declaradas son las medidas reales del activo", () => {
    for (const m of MODULE_PAGES) {
      const onDisk = path.join(process.cwd(), "public", m.captura.src.replace(/^\//, ""));
      expect(fs.existsSync(onDisk), `${m.slug}: ${m.captura.src}`).toBe(true);
      expect(resolveOgImageDimensions(m.captura.src)).toEqual(m.captura.dims);
    }
  });

  it("la guía enlazada existe y la calculadora, cuando hay, es una herramienta pública real", () => {
    const guideSlugs = new Set(guides.map((g) => g.slug));
    for (const m of MODULE_PAGES) {
      expect(guideSlugs.has(m.guiaSlug), `${m.slug}: guía ${m.guiaSlug}`).toBe(true);
      if (m.herramienta) {
        expect(PUBLIC_TOOLS, `${m.slug}: herramienta`).toContain(m.herramienta.href);
        expect(m.herramienta.label.trim().length).toBeGreaterThan(5);
      }
    }
  });
});

describe("páginas de módulo — descubribilidad", () => {
  it("cada módulo tiene ruta canónica en el sitemap y enlace desde el hub de funcionalidades", () => {
    const urls = sitemap().map((e) => e.url);
    const hub = fs.readFileSync(
      path.join(process.cwd(), "src/app/funcionalidades/page.tsx"),
      "utf-8",
    );
    for (const m of MODULE_PAGES) {
      expect(urls, `${m.slug}: sitemap`).toContain(`https://biocorral.iwage.co/funcionalidades/${m.slug}`);
      expect(hub, `${m.slug}: hub sin enlace`).toContain(`/funcionalidades/${m.slug}`);
    }
  });

  it("el título y el resumen caben en los límites SEO sin recorte con elipsis", () => {
    for (const m of MODULE_PAGES) {
      expect(fitSeoTitle(m.title), `${m.slug}: título`).toBe(`${m.title} · BioCorral`);
      expect(fitSeoDescription(m.summary), `${m.slug}: resumen`).toBe(m.summary);
    }
  });

  it("los slugs son únicos y navegables", () => {
    const slugs = MODULE_PAGES.map((m) => m.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const slug of slugs) {
      expect(slug, `${slug}: slug`).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(getModulePage(slug)?.slug).toBe(slug);
    }
  });
});
