import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import sitemap from "@/app/sitemap";
import { BUYER_PROFILES, getBuyerProfile } from "@/lib/buyer-profiles";
import { guides } from "@/lib/guide-data";
import { MODULE_PAGES } from "@/lib/module-pages";
import { VALID_FARM_PURPOSES } from "@/lib/onboarding";
import { fitSeoDescription, fitSeoTitle, resolveOgImageDimensions } from "@/lib/seo";

const PUBLIC_TOOLS = [
  "/recursos/herramientas/p1",
  "/recursos/herramientas/punto-de-equilibrio",
  "/recursos/herramientas/costo-por-huevo",
  "/recursos/herramientas/presupuesto-seguimiento",
];

/** Techo de la superficie A: el párrafo «qué resuelve» de las páginas de módulo y especie. */
const QUE_RESUELVE_MAX = 549;

describe("perfiles de comprador — los cinco bloques de la superficie A", () => {
  it("los propósitos salen del catálogo de onboarding y no se inventan", () => {
    const keys = BUYER_PROFILES.map((p) => p.purposeKey);
    for (const key of keys) {
      expect(VALID_FARM_PURPOSES, `propósito ${key}`).toContain(key);
    }
    expect(new Set(keys).size, "propósito repetido").toBe(keys.length);
  });

  it("cubre seis de los siete propósitos y el que falta es el documentado", () => {
    expect(BUYER_PROFILES).toHaveLength(6);
    const cubiertos = new Set(BUYER_PROFILES.map((p) => p.purposeKey));
    const faltantes = VALID_FARM_PURPOSES.filter((k) => !cubiertos.has(k));
    expect(faltantes).toEqual(["sostenibilidad"]);
  });

  it("cada perfil trae qué resuelve, captura real, flujo de 3 pasos, módulo, guía y qué no hace", () => {
    for (const p of BUYER_PROFILES) {
      expect(p.queResuelve.trim().length, `${p.slug}: qué resuelve`).toBeGreaterThan(60);
      expect(p.queResuelve.trim().length, `${p.slug}: qué resuelve pasado del techo`).toBeLessThanOrEqual(QUE_RESUELVE_MAX);
      expect(p.captura.alt.trim().length, `${p.slug}: alt de la captura`).toBeGreaterThan(20);

      expect(p.flujo, `${p.slug}: flujo`).toHaveLength(3);
      for (const [i, paso] of p.flujo.entries()) {
        expect(paso.paso.trim().length, `${p.slug}: paso ${i + 1}`).toBeGreaterThan(3);
        expect(paso.detalle.trim().length, `${p.slug}: detalle ${i + 1}`).toBeGreaterThan(30);
      }

      expect(p.queNoHace.length, `${p.slug}: qué no hace`).toBeGreaterThanOrEqual(1);
      for (const limite of p.queNoHace) {
        expect(limite.trim().length, `${p.slug}: límite`).toBeGreaterThan(20);
      }

      expect(p.modulo, `${p.slug}: módulo enlazado`).toBeDefined();
      const moduloSlug = p.modulo!.href.replace("/funcionalidades/", "");
      expect(MODULE_PAGES.some((m) => m.slug === moduloSlug), `${p.slug}: ${p.modulo!.href} no es un módulo`).toBe(true);
    }
  });

  it("la captura existe en public/ y sus medidas declaradas son las medidas reales del activo", () => {
    for (const p of BUYER_PROFILES) {
      const onDisk = path.join(process.cwd(), "public", p.captura.src.replace(/^\//, ""));
      expect(fs.existsSync(onDisk), `${p.slug}: ${p.captura.src}`).toBe(true);
      expect(resolveOgImageDimensions(p.captura.src)).toEqual(p.captura.dims);
    }
  });

  it("la guía enlazada existe y la calculadora, cuando la hay, es una herramienta pública real", () => {
    const guideSlugs = new Set(guides.map((g) => g.slug));
    for (const p of BUYER_PROFILES) {
      expect(guideSlugs.has(p.guiaSlug), `${p.slug}: guía ${p.guiaSlug}`).toBe(true);
      if (p.herramienta) {
        expect(PUBLIC_TOOLS, `${p.slug}: herramienta`).toContain(p.herramienta.href);
        expect(p.herramienta.label.trim().length).toBeGreaterThan(5);
      }
    }
    // Sanidad no tiene calculadora de retiro publicada: se declara omitida, no se sustituye por otra.
    const sinHerramienta = BUYER_PROFILES.filter((p) => !p.herramienta).map((p) => p.slug);
    expect(sinHerramienta).toEqual(["sanidad-bienestar"]);
  });

  it("ninguna captura repite la de una página de módulo o de especie", () => {
    const modulos = fs.readFileSync(path.join(process.cwd(), "src/lib/module-pages.ts"), "utf-8");
    const especies = fs.readFileSync(path.join(process.cwd(), "src/lib/species-pages.ts"), "utf-8");
    const srcs = BUYER_PROFILES.map((p) => p.captura.src);
    expect(new Set(srcs).size, "captura repetida entre perfiles").toBe(srcs.length);

    for (const p of BUYER_PROFILES) {
      expect(p.captura.src, `${p.slug}: ruta de captura`).toMatch(/^\/images\/guia\/perfil-/);
      expect(modulos.includes(p.captura.src), `${p.slug}: captura ya usada por un módulo`).toBe(false);
      expect(especies.includes(p.captura.src), `${p.slug}: captura ya usada por una especie`).toBe(false);
    }
  });
});

describe("perfiles de comprador — descubribilidad y SEO", () => {
  it("el hub y cada perfil tienen ruta canónica en el sitemap", () => {
    const urls = sitemap().map((e) => e.url);
    expect(urls).toContain("https://biocorral.iwage.co/perfiles");
    for (const p of BUYER_PROFILES) {
      expect(urls, `${p.slug}: sitemap`).toContain(`https://biocorral.iwage.co/perfiles/${p.slug}`);
    }
  });

  it("el hub se construye sobre BUYER_PROFILES y el sitio enlaza el hub", () => {
    const hub = fs.readFileSync(path.join(process.cwd(), "src/app/perfiles/page.tsx"), "utf-8");
    expect(hub).toContain("BUYER_PROFILES");
    expect(hub).toContain("/perfiles/${profile.slug}");

    const detalle = fs.readFileSync(path.join(process.cwd(), "src/app/perfiles/[perfil]/page.tsx"), "utf-8");
    expect(detalle).toContain("generateStaticParams");
    expect(detalle).toContain("SurfacePageBody");
    expect(detalle).toContain("modulo={profile.modulo}");

    const footer = fs.readFileSync(path.join(process.cwd(), "src/components/LandingFooter.tsx"), "utf-8");
    expect(footer).toContain('"/perfiles"');
    const nav = fs.readFileSync(path.join(process.cwd(), "src/components/LandingDesktopNav.tsx"), "utf-8");
    expect(nav).toContain('"/perfiles"');

    // Enlazado cruzado desde las otras dos capas de la superficie A.
    expect(fs.readFileSync(path.join(process.cwd(), "src/app/especies/page.tsx"), "utf-8")).toContain('href="/perfiles"');
    expect(fs.readFileSync(path.join(process.cwd(), "src/app/funcionalidades/page.tsx"), "utf-8")).toContain('href="/perfiles"');
  });

  it("el título y el resumen caben en los límites SEO sin recorte con elipsis", () => {
    for (const p of BUYER_PROFILES) {
      expect(fitSeoTitle(p.title), `${p.slug}: título`).toBe(`${p.title} · BioCorral`);
      expect(fitSeoDescription(p.summary), `${p.slug}: resumen`).toBe(p.summary);
    }
  });

  it("los slugs son únicos y navegables", () => {
    const slugs = BUYER_PROFILES.map((p) => p.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const slug of slugs) {
      expect(slug, `${slug}: slug`).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(getBuyerProfile(slug)?.slug).toBe(slug);
    }
    expect(getBuyerProfile("no-existe")).toBeUndefined();
  });
});
