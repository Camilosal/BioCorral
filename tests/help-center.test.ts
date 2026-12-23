import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import sitemap from "@/app/sitemap";
import { guides } from "@/lib/guide-data";
import { GLOSARIO_TERMS } from "@/lib/glosario";
import { FAQS } from "@/lib/legal-content";

const read = (relative: string) => fs.readFileSync(path.join(process.cwd(), relative), "utf-8");

describe("glosario técnico — cada término anclado al repositorio", () => {
  it("cubre los ocho términos del plan", () => {
    const terminos = GLOSARIO_TERMS.map((t) => t.termin.toLowerCase());
    for (const esperado of ["fcr", "hd%", "haa%", "peps", "ntc 1240", "gallinaza", "punto de equilibrio", "subsidio cruzado"]) {
      expect(terminos, `falta ${esperado}`).toContain(esperado);
    }
  });

  it("cada código citado existe en el documento de fórmulas y cada archivo existe en disco", () => {
    const formulas = read("docs/formulas-y-calculos.md");
    for (const term of GLOSARIO_TERMS) {
      expect(term.codigos.length, term.termin).toBeGreaterThan(0);
      for (const codigo of term.codigos) {
        expect(formulas.includes(codigo), `${term.termin}: código ${codigo} no está en docs/formulas-y-calculos.md`).toBe(true);
      }
      if (term.archivo) {
        expect(fs.existsSync(path.join(process.cwd(), term.archivo)), `${term.termin}: falta ${term.archivo}`).toBe(true);
      }
    }
  });

  it("las fórmulas citadas son literales del documento de fórmulas", () => {
    const formulas = read("docs/formulas-y-calculos.md");
    for (const term of GLOSARIO_TERMS) {
      if (!term.formula) continue;
      expect(formulas.includes(term.formula), `${term.termin}: la fórmula «${term.formula}» no es literal del documento`).toBe(true);
    }
  });

  it("las definiciones son propias, sin huecos, y los enlaces llevan a rutas que existen", () => {
    for (const term of GLOSARIO_TERMS) {
      expect(term.definicion.length, term.termin).toBeGreaterThan(80);
      expect(term.definicion, term.termin).not.toMatch(/TBD|TODO|por definir/);
      expect(term.enlaces.length, term.termin).toBeGreaterThan(0);
      for (const enlace of term.enlaces) {
        if (enlace.href.startsWith("/guia/")) {
          const slug = enlace.href.slice("/guia/".length);
          expect(guides.some((g) => g.slug === slug), `${term.termin}: sin guía ${slug}`).toBe(true);
        } else if (enlace.href.startsWith("/funcionalidades/")) {
          const slug = enlace.href.slice("/funcionalidades/".length);
          expect(read("src/lib/module-pages.ts").includes(`slug: "${slug}"`), `${term.termin}: sin módulo ${slug}`).toBe(true);
        } else if (enlace.href.startsWith("/recursos/herramientas/")) {
          const slug = enlace.href.slice("/recursos/herramientas/".length);
          expect(fs.existsSync(path.join(process.cwd(), "src", "app", "recursos", "herramientas", slug, "page.tsx")), `${term.termin}: sin herramienta ${slug}`).toBe(true);
        } else {
          expect(enlace.href, term.termin).toMatch(/^\/[a-z0-9-]+$/);
        }
      }
    }
  });
});

describe("faq de soporte — respuestas ancladas al código real", () => {
  const respuesta = (fragmento: string) => {
    const item = FAQS.find((f) => f.a.includes(fragmento));
    expect(item, `sin FAQ con «${fragmento}»`).toBeTruthy();
    return item!.a;
  };

  it("la recuperación de cuenta describe el flujo real de /api/auth/recover", () => {
    const a = respuesta("15 minutos");
    const route = read("src/app/api/auth/recover/route.ts");
    expect(a).toContain("Código de Granja");
    expect(a).toContain("al menos 8 caracteres");
    expect(a).toContain("sesiones");
    expect(route).toContain("15 * 60 * 1000");
    expect(route).toContain("FARM_CODE_REQUIRED");
    expect(route).toContain("newPassword.length < 8");
    expect(route).toContain("delete(sessions)");
  });

  it("el cierre diario cita el bloqueo real de la pantalla de cierre", () => {
    const a = respuesta("ediciones retroactivas");
    const cierre = read("src/app/(app)/operaciones/cierre/page.tsx");
    expect(a).toContain("Admin/Propietario");
    expect(cierre).toContain("ediciones retroactivas");
    expect(cierre).toContain("Admin/Propietario");
  });

  it("el modo offline cita el motor real documentado en la guía", () => {
    const a = respuesta("IndexedDB");
    const guias = read("src/lib/guide-data.ts");
    expect(a).toContain("«Error cargando datos»");
    expect(guias).toContain("«Error cargando datos»");
    expect(guias).toContain("PWA + IndexedDB");
  });

  it("el escáner QR cita el comportamiento real del escáner", () => {
    const a = respuesta("códigos parciales");
    const guias = read("src/lib/guide-data.ts");
    expect(a).toContain("H-20261114-GAL-7K2P");
    expect(guias).toContain("códigos parciales");
    expect(read("docs/formulas-y-calculos.md")).toContain("H-20261114-GAL-7K2P");
  });

  it("cada respuesta de soporte referencia una guía existente por su título", () => {
    const titulos = guides.map((g) => g.title);
    for (const fragmento of ["15 minutos", "ediciones retroactivas", "IndexedDB", "códigos parciales"]) {
      const a = FAQS.find((f) => f.a.includes(fragmento))!.a;
      expect(titulos.some((t) => a.includes(t)), `la FAQ «${fragmento}» no cita ninguna guía`).toBe(true);
    }
  });
});

describe("borrado de cuenta — canales reales, sin prometer auto-servicio", () => {
  it("la página existe, va en el sitemap y declara la ausencia del botón", () => {
    const page = read("src/app/borrar-cuenta/page.tsx");
    expect(page).toContain("No hay botón de auto-borrado");
    expect(page).toContain("PublicPageShell");
    expect(page).toContain("buildPageMetadata");
    expect(sitemap().map((e) => e.url)).toContain("https://biocorral.iwage.co/borrar-cuenta");
    expect(read("src/lib/seo.ts")).toContain('"/borrar-cuenta": "2026-12-23"');
  });

  it("los mecanismos que cita existen en el código", () => {
    const page = read("src/app/borrar-cuenta/page.tsx");
    const usuarios = read("src/app/api/configuracion/usuarios/route.ts");
    const recover = read("src/app/api/auth/recover/route.ts");
    expect(page).toContain("Configuración › Usuarios");
    expect(usuarios).toContain("export const DELETE");
    expect(page).toContain("sesiones");
    expect(recover).toContain("delete(sessions)");
    expect(page).toContain("/privacidad");
    expect(page).toContain("/contacto");
  });

  it("el glosario y el borrado se descubren desde footer, nav y ayuda", () => {
    const footer = read("src/components/LandingFooter.tsx");
    const nav = read("src/components/LandingDesktopNav.tsx");
    const header = read("src/components/PublicNavigation.tsx");
    const ayuda = read("src/app/ayuda/page.tsx");
    expect(header, "el menú desktop debe estar montado en el header público").toContain("<LandingDesktopNav />");
    for (const href of ['"/glosario"', '"/borrar-cuenta"']) {
      expect(footer, `footer ${href}`).toContain(href);
      expect(nav, `nav ${href}`).toContain(href);
      expect(ayuda, `ayuda ${href}`).toContain(href);
    }
    expect(sitemap().map((e) => e.url)).toContain("https://biocorral.iwage.co/glosario");
    expect(read("src/lib/seo.ts")).toContain('"/glosario": "2026-12-23"');
    expect(read("src/app/glosario/page.tsx")).toContain("GLOSARIO_TERMS");
    expect(read("src/app/glosario/page.tsx")).toContain("PublicPageShell");
    expect(read("src/app/glosario/page.tsx")).toContain("buildPageMetadata");
  });

  it("las piezas nuevas de la ola no hablan con ningún backend", () => {
    for (const file of ["src/lib/glosario.ts", "src/app/glosario/page.tsx", "src/app/borrar-cuenta/page.tsx"]) {
      const source = read(file);
      expect(source.includes("apiFetch"), `${file}: apiFetch`).toBe(false);
      expect(/\bfetch\s*\(/.test(source), `${file}: fetch`).toBe(false);
    }
  });
});
