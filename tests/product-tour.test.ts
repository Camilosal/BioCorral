import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import sitemap from "@/app/sitemap";
import { GUIDE_WORKFLOWS, guides } from "@/lib/guide-data";
import { TOUR_LIMITS, TOUR_STEPS } from "@/lib/product-tour";
import { resolveOgImageDimensions } from "@/lib/seo";

/** Rutas reales de la app que recorre el tour; cada una debe existir como página. */
const APP_ROUTES = [
  "/inicio",
  "/configuracion/modulos",
  "/planeacion/calendario",
  "/produccion/huevos",
  "/produccion/alimentacion",
  "/operaciones/cierre",
];

describe("tour de la primera semana — seis pantallas medidas en orden", () => {
  it("el orden replica el hilo «Arranque, rutina diaria y cierre» del manual", () => {
    const workflow = GUIDE_WORKFLOWS.find((w) => w.id === "operacion-diaria");
    expect(workflow, "workflow operacion-diaria").toBeDefined();
    expect(TOUR_STEPS.map((s) => s.guiaSlug)).toEqual(workflow!.slugs);
  });

  it("cada paso tiene momento, pantalla, ruta de app real y captura", () => {
    expect(TOUR_STEPS).toHaveLength(6);
    expect(TOUR_STEPS.map((s) => s.ruta)).toEqual(APP_ROUTES);

    for (const step of TOUR_STEPS) {
      expect(["Día 1", "Diario"], `${step.slug}: momento`).toContain(step.momento);
      expect(step.pantalla.trim().length, `${step.slug}: pantalla`).toBeGreaterThan(5);
      expect(step.captura.alt.trim().length, `${step.slug}: alt de la captura`).toBeGreaterThan(20);
    }
    expect(TOUR_STEPS.slice(0, 2).map((s) => s.momento)).toEqual(["Día 1", "Día 1"]);
    expect(TOUR_STEPS.slice(2).every((s) => s.momento === "Diario")).toBe(true);
  });

  it("cada ruta del tour es una página real de la app", () => {
    for (const step of TOUR_STEPS) {
      const pageFile = path.join(process.cwd(), "src", "app", "(app)", step.ruta, "page.tsx");
      expect(fs.existsSync(pageFile), `${step.slug}: ${step.ruta}`).toBe(true);
    }
  });

  it("la captura existe en public/ con las medidas declaradas y el prefijo tour-", () => {
    for (const step of TOUR_STEPS) {
      const onDisk = path.join(process.cwd(), "public", step.captura.src.replace(/^\//, ""));
      expect(fs.existsSync(onDisk), `${step.slug}: ${step.captura.src}`).toBe(true);
      expect(step.captura.src, `${step.slug}: ruta de captura`).toMatch(/^\/images\/guia\/tour-/);
      expect(resolveOgImageDimensions(step.captura.src), `${step.slug}: medidas`).toEqual(step.captura.dims);
    }
    const srcs = TOUR_STEPS.map((s) => s.captura.src);
    expect(new Set(srcs).size, "captura repetida en el tour").toBe(srcs.length);
  });

  it("ninguna captura del tour repite la de un módulo, especie o perfil", () => {
    const fuentes = ["module-pages.ts", "species-pages.ts", "buyer-profiles.ts"]
      .map((file) => fs.readFileSync(path.join(process.cwd(), "src", "lib", file), "utf-8"))
      .join("\n");
    for (const step of TOUR_STEPS) {
      expect(fuentes.includes(step.captura.src), `${step.slug}: captura ya usada`).toBe(false);
    }
  });

  it("la guía enlazada existe y las citas del producto van entrecomilladas", () => {
    const guideSlugs = new Set(guides.map((g) => g.slug));
    for (const step of TOUR_STEPS) {
      expect(guideSlugs.has(step.guiaSlug), `${step.slug}: guía ${step.guiaSlug}`).toBe(true);

      const citas = step.muestra.match(/«[^»]+»/g) ?? [];
      expect(citas.length, `${step.slug}: citas en «muestra»`).toBeGreaterThanOrEqual(2);
      expect(step.muestra.length, `${step.slug}: muestra`).toBeGreaterThan(200);
      expect(step.muestra.length, `${step.slug}: muestra larga`).toBeLessThanOrEqual(760);

      expect(step.acciones.length, `${step.slug}: acciones`).toBeGreaterThanOrEqual(2);
      expect(step.acciones.length, `${step.slug}: acciones muchas`).toBeLessThanOrEqual(4);
      for (const accion of step.acciones) {
        expect(accion.trim().length, `${step.slug}: acción corta`).toBeGreaterThan(20);
      }
    }
  });

  it("los límites declarados existen y no son frases de relleno", () => {
    expect(TOUR_LIMITS.length).toBeGreaterThanOrEqual(3);
    for (const limite of TOUR_LIMITS) {
      expect(limite.trim().length, "límite corto").toBeGreaterThan(60);
    }
  });
});

describe("tour de la primera semana — descubribilidad y SEO", () => {
  it("la ruta del tour está en el sitemap", () => {
    const urls = sitemap().map((e) => e.url);
    expect(urls).toContain("https://biocorral.iwage.co/tour");
  });

  it("el sitio enlaza el tour desde footer, nav y /funcionalidades", () => {
    expect(fs.readFileSync(path.join(process.cwd(), "src/components/LandingFooter.tsx"), "utf-8")).toContain('"/tour"');
    const nav = fs.readFileSync(path.join(process.cwd(), "src/components/LandingDesktopNav.tsx"), "utf-8");
    expect(nav).toContain('"/tour"');
    expect(fs.readFileSync(path.join(process.cwd(), "src/app/funcionalidades/page.tsx"), "utf-8")).toContain('href="/tour"');
  });

  it("la página se construye sobre TOUR_STEPS con fecha en el mapa SEO", () => {
    const page = fs.readFileSync(path.join(process.cwd(), "src/app/tour/page.tsx"), "utf-8");
    expect(page).toContain("TOUR_STEPS");
    expect(page).toContain("TOUR_LIMITS");
    expect(page).toContain("PublicPageShell");
    expect(page).toContain("buildPageMetadata");

    const seo = fs.readFileSync(path.join(process.cwd(), "src/lib/seo.ts"), "utf-8");
    expect(seo).toContain('"/tour": "2026-12-23"');
  });
});
