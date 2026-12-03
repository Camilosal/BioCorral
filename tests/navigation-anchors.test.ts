import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { getBitacoraArticleBySlug } from "@/lib/bitacora-content";
import {
  EXTRA_LANDING_MODULES,
  SHOWCASE_GALLERY,
} from "@/lib/landing-showcase";
import {
  guideDetailHref,
  guideModuleAnchorHref,
  guideModules,
  guides,
} from "@/lib/guide-data";

function readRepoFile(relPath: string): string {
  return fs.readFileSync(path.join(process.cwd(), relPath), "utf8");
}

function assertValidGuideHref(href: string, validAnchors: Set<string>, validSlugs: Set<string>) {
  expect(href.startsWith("/guia")).toBe(true);
  if (href.includes("#")) {
    const [, fragment] = href.split("#");
    expect(fragment).toBeTruthy();
    expect(validAnchors.has(fragment)).toBe(true);
    return;
  }
  if (href !== "/guia") {
    const slug = href.replace(/^\/guia\//, "");
    expect(validSlugs.has(slug)).toBe(true);
  }
}

describe("NAV-01 y coherencia de producto", () => {
  const validModuleIds = new Set(guideModules.map((m) => m.id));
  const validAnchors = new Set(guideModules.map((m) => `mod-${m.id}`));
  const validSlugs = new Set(guides.map((g) => g.slug));

  it("los helpers canónicos de enlaces apuntan a anclas mod-* y slugs reales", () => {
    const guideIndexSource = readRepoFile("src/components/guide/GuideIndexView.tsx");
    expect(guideIndexSource).toContain("id={`mod-${mod.id}`}");

    for (const id of validModuleIds) {
      const href = guideModuleAnchorHref(id);
      assertValidGuideHref(href, validAnchors, validSlugs);
    }

    for (const slug of validSlugs) {
      const href = guideDetailHref(slug);
      assertValidGuideHref(href, validAnchors, validSlugs);
    }
  });

  it("EXTRA_LANDING_MODULES apunta 100% a anclas #mod-* o slugs reales de /guia", () => {
    for (const mod of EXTRA_LANDING_MODULES) {
      assertValidGuideHref(mod.guideHash, validAnchors, validSlugs);
    }
  });

  it("realidad-campo enlaza sus 6 dolores a guías o artículos publicados", () => {
    const realidadSource = readRepoFile("src/app/realidad-campo/page.tsx");
    // El dolor 01 (operación sin señal) se cuenta con la escena ilustrada, no con una ficha más.
    const offlineStory = readRepoFile("src/components/landing/IllustratedFieldStory.tsx");
    const matches = [
      ...[...realidadSource.matchAll(/moduleLink:\s*"([^"]+)"/g)].map((m) => m[1]),
      ...[...offlineStory.matchAll(/"(\/guia[^"]*)"/g)].map((m) => m[1]),
    ];
    expect(matches.length).toBeGreaterThanOrEqual(6);
    for (const href of matches) {
      if (href.startsWith("/bitacora/")) {
        const slug = href.slice("/bitacora/".length);
        expect(getBitacoraArticleBySlug(slug), `artículo inexistente ${href}`).toBeTruthy();
        continue;
      }
      assertValidGuideHref(href, validAnchors, validSlugs);
    }
  });

  it("SHOWCASE_GALLERY usa la ruta pública real /lote/[id] y el copy público evita '14 módulos'", () => {
    const traceability = SHOWCASE_GALLERY.find((item) => item.id === "gal-trazabilidad");
    expect(traceability?.routeLabel).toBe("/lote/[id]");

    for (const rel of [
      "src/app/page.tsx",
      "src/app/guia/page.tsx",
      "src/app/llms.txt/route.ts",
      "src/app/not-found.tsx",
      "src/app/realidad-campo/page.tsx",
      "src/lib/landing-showcase.ts",
    ]) {
      const content = readRepoFile(rel);
      expect(content.toLowerCase()).not.toContain("14 módulos");
    }
  });
});
