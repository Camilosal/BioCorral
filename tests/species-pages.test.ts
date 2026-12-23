import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import sitemap from "@/app/sitemap";
import { guides } from "@/lib/guide-data";
import { ANIMAL_SPECIES } from "@/lib/species";
import { fitSeoDescription, fitSeoTitle, resolveOgImageDimensions } from "@/lib/seo";
import { SPECIES_PAGES, getSpeciesPage } from "@/lib/species-pages";

const PUBLIC_TOOLS = [
  "/recursos/herramientas/p1",
  "/recursos/herramientas/punto-de-equilibrio",
  "/recursos/herramientas/costo-por-huevo",
  "/recursos/herramientas/presupuesto-seguimiento",
];

describe("páginas por especie — los cinco bloques de la superficie A", () => {
  it("hay una página por cada especie canónica de la app", () => {
    expect(SPECIES_PAGES).toHaveLength(ANIMAL_SPECIES.length);
    for (const species of ANIMAL_SPECIES) {
      expect(SPECIES_PAGES.some((s) => s.slug.startsWith(species)), `sin página de ${species}`).toBe(true);
    }
  });

  it("cada página trae qué resuelve, captura real, flujo de 3 pasos, guía, calculadora y qué no hace", () => {
    for (const s of SPECIES_PAGES) {
      expect(s.queResuelve.trim().length, `${s.slug}: qué resuelve`).toBeGreaterThan(60);
      expect(s.captura.alt.trim().length, `${s.slug}: alt de la captura`).toBeGreaterThan(20);

      expect(s.flujo, `${s.slug}: flujo`).toHaveLength(3);
      for (const [i, paso] of s.flujo.entries()) {
        expect(paso.paso.trim().length, `${s.slug}: paso ${i + 1}`).toBeGreaterThan(3);
        expect(paso.detalle.trim().length, `${s.slug}: detalle ${i + 1}`).toBeGreaterThan(30);
      }

      expect(s.queNoHace.length, `${s.slug}: qué no hace`).toBeGreaterThanOrEqual(1);
      for (const limite of s.queNoHace) {
        expect(limite.trim().length, `${s.slug}: límite`).toBeGreaterThan(20);
      }
    }
  });

  it("la captura existe en public/ y sus medidas declaradas son las medidas reales del activo", () => {
    for (const s of SPECIES_PAGES) {
      const onDisk = path.join(process.cwd(), "public", s.captura.src.replace(/^\//, ""));
      expect(fs.existsSync(onDisk), `${s.slug}: ${s.captura.src}`).toBe(true);
      expect(resolveOgImageDimensions(s.captura.src)).toEqual(s.captura.dims);
    }
  });

  it("la guía enlazada existe y la calculadora es una herramienta pública real", () => {
    const guideSlugs = new Set(guides.map((g) => g.slug));
    for (const s of SPECIES_PAGES) {
      expect(guideSlugs.has(s.guiaSlug), `${s.slug}: guía ${s.guiaSlug}`).toBe(true);
      expect(s.herramienta, `${s.slug}: herramienta`).toBeDefined();
      expect(PUBLIC_TOOLS, `${s.slug}: herramienta`).toContain(s.herramienta!.href);
      expect(s.herramienta!.label.trim().length).toBeGreaterThan(5);
    }
  });
});

describe("páginas por especie — descubribilidad y SEO", () => {
  it("cada especie tiene ruta canónica en el sitemap", () => {
    const urls = sitemap().map((e) => e.url);
    for (const s of SPECIES_PAGES) {
      expect(urls, `${s.slug}: sitemap`).toContain(`https://biocorral.iwage.co/especies/${s.slug}`);
    }
    expect(urls).toContain("https://biocorral.iwage.co/especies");
  });

  it("el hub de especies se construye sobre SPECIES_PAGES y el sitio enlaza el hub", () => {
    const hub = fs.readFileSync(path.join(process.cwd(), "src/app/especies/page.tsx"), "utf-8");
    expect(hub).toContain("SPECIES_PAGES");
    expect(hub).toContain("/especies/${page.slug}");

    const footer = fs.readFileSync(path.join(process.cwd(), "src/components/LandingFooter.tsx"), "utf-8");
    expect(footer).toContain('"/especies"');
  });

  it("el título y el resumen caben en los límites SEO sin recorte con elipsis", () => {
    for (const s of SPECIES_PAGES) {
      expect(fitSeoTitle(s.title), `${s.slug}: título`).toBe(`${s.title} · BioCorral`);
      expect(fitSeoDescription(s.summary), `${s.slug}: resumen`).toBe(s.summary);
    }
  });

  it("los slugs son únicos y navegables", () => {
    const slugs = SPECIES_PAGES.map((s) => s.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const slug of slugs) {
      expect(slug, `${slug}: slug`).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(getSpeciesPage(slug)?.slug).toBe(slug);
    }
  });
});
