import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { resolveDashboardBreadcrumb } from "../src/lib/breadcrumbs";
import { resolveDefaultFieldHelp } from "../src/lib/field-help";
import { Tooltip, clampBubbleShift } from "@/components/ui";

function readSource(relPath: string): string {
  return readFileSync(path.join(process.cwd(), relPath), "utf8");
}

describe("Nudges debajo del Hero y fila única en Inicio", () => {
  it("el layout del dashboard ubica DashboardBreadcrumb arriba y no renderiza BehavioralNudgeBanner sobre los Hero", () => {
    const layout = readSource("src/app/(app)/_client-layout.tsx");
    expect(layout).toContain("<DashboardBreadcrumb />");
    expect(layout).not.toContain("<BehavioralNudgeBanner");
  });

  it("HeroBanner ubica BehavioralNudgeBanner debajo de HeroFrame dentro del contenedor hero", () => {
    const heroBanner = readSource("src/components/HeroBanner.tsx");
    const frameIdx = heroBanner.indexOf("<HeroFrame");
    const nudgeIdx = heroBanner.indexOf("<BehavioralNudgeBanner");
    expect(frameIdx).toBeGreaterThan(-1);
    expect(nudgeIdx).toBeGreaterThan(frameIdx);
    expect(heroBanner).toContain("hideNudge");
    expect(heroBanner).toContain("isAppRoutePath(pathname)");
  });

  it("la hoja de Inicio coloca el nudge y la tarjeta adjunta en una sola fila (lg:grid-cols-2) debajo del Hero", () => {
    const home = readSource("src/app/(app)/inicio/page.tsx");
    const heroIdx = home.indexOf("<HeroBanner");
    const rowIdx = home.indexOf("lg:grid-cols-2");
    const nudgeCompactIdx = home.indexOf("<BehavioralNudgeBanner compact");
    expect(heroIdx).toBeGreaterThan(-1);
    expect(home).toContain("hideNudge");
    expect(rowIdx).toBeGreaterThan(heroIdx);
    expect(nudgeCompactIdx).toBeGreaterThan(rowIdx);
  });
});

describe("Camino de migajas (DashboardBreadcrumb)", () => {
  it("resuelve correctamente rutas de Inicio, módulos, pestañas y páginas dinámicas", () => {
    expect(resolveDashboardBreadcrumb("/inicio")).toEqual([{ label: "Inicio" }]);

    expect(resolveDashboardBreadcrumb("/produccion", "tab=huevos")).toEqual([
      { label: "Inicio", href: "/inicio" },
      { label: "Producción", href: "/produccion" },
      { label: "Huevos" },
    ]);

    expect(
      resolveDashboardBreadcrumb("/produccion", "tab=alimentacion&subtab=etapas"),
    ).toEqual([
      { label: "Inicio", href: "/inicio" },
      { label: "Almacén", href: "/almacen" },
      { label: "Gestión de alimentación", href: "/produccion?tab=alimentacion" },
      { label: "Programas y dietas" },
    ]);

    expect(resolveDashboardBreadcrumb("/ubicaciones/abc-123")).toEqual([
      { label: "Inicio", href: "/inicio" },
      { label: "Animales", href: "/animales" },
      { label: "Lugares de manejo", href: "/ubicaciones" },
      { label: "Detalle del lugar" },
    ]);

    expect(resolveDashboardBreadcrumb("/configuracion/fallas")).toEqual([
      { label: "Inicio", href: "/inicio" },
      { label: "Configuración", href: "/configuracion" },
      { label: "Reportes de fallas" },
    ]);

    const guiaCrumb = resolveDashboardBreadcrumb("/manual/normas-estandares");
    expect(guiaCrumb.map((c) => c.label)).toEqual([
      "Inicio",
      "Guía de Usuario",
      "Análisis",
      "Normas, estándares y guías aplicables con adjuntos",
    ]);
  });

  it("resuelve rutas dinámicas de /escuela usando catálogo personalizado inyectado", () => {
    const items = resolveDashboardBreadcrumb("/escuela/diagnostico_mejora/RM01.L99", "", {
      routes: [
        {
          id: "diagnostico_mejora",
          moduleKey: "RM01",
          legacyRouteSlug: "iwg-ruta-diagnostico-plan",
          title: "Diagnóstico dinámico",
        },
      ],
      lessons: [
        {
          id: "RM01.L99",
          canonicalKey: "RM01.L99",
          legacyKey: null,
          formacionLessonSlug: "leccion-dinamica-prueba",
          title: "Microlección dinámica de prueba",
        },
      ],
    });
    expect(items).toEqual([
      { label: "Inicio", href: "/inicio" },
      { label: "Escuela BioCorral", href: "/escuela" },
      { label: "Diagnóstico dinámico", href: "/escuela" },
      { label: "Microlección dinámica de prueba" },
    ]);
  });

  it("evita doble camino de migajas en las guías vistas dentro del dashboard", () => {
    const guideArticle = readSource("src/components/guide/GuideArticleView.tsx");
    expect(guideArticle).toContain('basePath.startsWith("/manual")');
    expect(guideArticle).toContain("{!isDashboard && (");
  });
});

describe("Tooltips sencillos en campos de formularios de captura", () => {
  it("provee explicaciones claras en español cotidiano para campos comunes", () => {
    const samples = [
      "Fecha",
      "Cantidad",
      "Precio/u ($)",
      "Galpón / ubicación",
      "Vida útil (meses)",
      "Días de retiro",
      "Línea / raza",
    ];
    for (const label of samples) {
      const tip = resolveDefaultFieldHelp(label);
      expect(tip, `Falta tooltip para ${label}`).toBeTruthy();
      expect(tip!.length).toBeGreaterThan(15);
    }
  });

  it("Input, Select y Textarea en ui.tsx usan FieldLabelRow con Tooltip táctil y accesible", () => {
    const ui = readSource("src/components/ui.tsx");
    expect(ui).toContain("resolveDefaultFieldHelp");
    expect(ui).toContain("FieldLabelRow");
    expect(ui).toContain('role="tooltip"');
    expect(ui).toContain("aria-expanded={open}");
  });

  it("QuickCaptureModal y OnboardingWizardModal incluyen tooltips en sus campos", () => {
    const quick = readSource("src/components/QuickCaptureModal.tsx");
    const wizard = readSource("src/components/OnboardingWizardModal.tsx");
    expect(quick).toContain("<Tooltip");
    expect(quick).not.toContain('help=""');
    expect(wizard).toContain("<Tooltip");
  });
});

describe("La ayuda del tooltip cabe en la pantalla del celular", () => {
  // El documento no acepta desplazamiento horizontal en móvil: lo que se sale del ancho no se
  // lee. Y una ayuda montada pero invisible ensancha scrollWidth en todas las páginas.
  it("no mueve la ayuda cuando ya cabe", () => {
    expect(clampBubbleShift(285, 224, 1440)).toBe(0);
    expect(clampBubbleShift(12, 224, 360)).toBe(0);
  });

  it("la empuja hacia adentro cuando el botón está pegado a un borde", () => {
    expect(clampBubbleShift(-28, 224, 360)).toBe(40);
    expect(clampBubbleShift(205, 224, 360)).toBe(-81);
    expect(clampBubbleShift(1329, 224, 1440)).toBe(-125);
  });

  it("no la deja colgando cuando es más ancha que la ventana", () => {
    expect(clampBubbleShift(-40, 400, 320)).toBe(52);
  });

  it("cerrada, la ayuda no está en el documento", () => {
    const html = renderToStaticMarkup(
      createElement(Tooltip, { text: "Explicación larga del campo, más de cuarenta caracteres." }),
    );
    expect(html).not.toContain('role="tooltip"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain("?");
  });
});
