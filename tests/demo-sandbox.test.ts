import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import sitemap from "@/app/sitemap";
import {
  cerrarJornada,
  initialDemoFarmState,
  registrarRacion,
  registrarRecoleccion,
  reiniciarDemo,
} from "@/lib/demo-farm";

describe("demo con datos de ejemplo — el ciclo diario del producto", () => {
  it("arranca con los números de la granja de ejemplo medidos en el tour", () => {
    const state = initialDemoFarmState();
    expect(state.animales).toEqual({ activos: 14, enPostura: 5 });
    expect(state.posturaEsperada).toEqual({ gallinas: 3, huevosDia: 2.6 });
    expect(state.acumulado).toEqual({ huevos: 84, hogar: 27, venta: 55, rotos: 0 });
    expect(state.alimento.diasCobertura).toBe(-48);
    expect(state.dia).toEqual({ hogar: 0, venta: 0, racionKg: 0, cerrado: false });
    expect(state.eventos).toEqual([]);
  });

  it("la recolección separa hogar de venta y suma el acumulado del ejemplo", () => {
    const state = registrarRecoleccion(initialDemoFarmState(), { hogar: 2, venta: 5 });
    expect(state.dia.hogar).toBe(2);
    expect(state.dia.venta).toBe(5);
    expect(state.acumulado.huevos).toBe(84 + 7);
    expect(state.acumulado.hogar).toBe(27 + 2);
    expect(state.acumulado.venta).toBe(55 + 5);
    expect(state.eventos).toEqual([{ tipo: "recoleccion", hogar: 2, venta: 5 }]);
  });

  it("varias recolecciones del día se acumulan y el estado previo no se muta", () => {
    const base = initialDemoFarmState();
    const primero = registrarRecoleccion(base, { hogar: 1, venta: 1 });
    const segundo = registrarRecoleccion(primero, { hogar: 0, venta: 3 });
    expect(segundo.dia).toMatchObject({ hogar: 1, venta: 4 });
    expect(segundo.acumulado.huevos).toBe(84 + 5);
    expect(base.dia.hogar).toBe(0);
    expect(primero.dia.venta).toBe(1);
  });

  it("la ración del día queda registrada en kg sin inventar cobertura", () => {
    const state = registrarRacion(initialDemoFarmState(), 6.5);
    expect(state.dia.racionKg).toBe(6.5);
    expect(state.alimento.diasCobertura).toBe(-48);
    expect(state.eventos).toEqual([{ tipo: "racion", kg: 6.5 }]);
  });

  it("la entrada de datos se sanea en el borde: negativos y no enteros de huevos van a cero", () => {
    const state = registrarRecoleccion(initialDemoFarmState(), { hogar: -3, venta: 2.7 });
    expect(state.dia.hogar).toBe(0);
    expect(state.dia.venta).toBe(2);
    const racion = registrarRacion(initialDemoFarmState(), -1);
    expect(racion.dia.racionKg).toBe(0);
  });

  it("cerrar la jornada audita el día y bloquea registros retroactivos", () => {
    const abierto = registrarRacion(registrarRecoleccion(initialDemoFarmState(), { hogar: 3, venta: 2 }), 4);
    const cerrado = cerrarJornada(abierto);
    expect(cerrado.dia.cerrado).toBe(true);
    expect(cerrado.eventos).toHaveLength(3);
    expect(cerrado.eventos.at(-1)).toEqual({ tipo: "cierre" });

    expect(() => registrarRecoleccion(cerrado, { hogar: 1, venta: 0 })).toThrow(/cerrada/i);
    expect(() => registrarRacion(cerrado, 1)).toThrow(/cerrada/i);
    expect(() => cerrarJornada(cerrado)).toThrow(/cerrada/i);
  });

  it("reiniciar la demo vuelve al estado inicial sin tocar la granja real", () => {
    const usado = cerrarJornada(registrarRecoleccion(initialDemoFarmState(), { hogar: 9, venta: 9 }));
    expect(reiniciarDemo()).toEqual(initialDemoFarmState());
    expect(usado.dia.cerrado).toBe(true);
  });
});

describe("demo con datos de ejemplo — página, descubribilidad y aislamiento", () => {
  it("la ruta /demo existe y está en el sitemap", () => {
    const pageFile = path.join(process.cwd(), "src", "app", "demo", "page.tsx");
    expect(fs.existsSync(pageFile)).toBe(true);
    const urls = sitemap().map((e) => e.url);
    expect(urls).toContain("https://biocorral.iwage.co/demo");
  });

  it("la demo no habla con ningún backend: ni apiFetch ni fetch en su código", () => {
    const files = [
      "src/lib/demo-farm.ts",
      "src/app/demo/page.tsx",
      "src/app/demo/_components/DemoSandbox.tsx",
    ];
    for (const file of files) {
      const source = fs.readFileSync(path.join(process.cwd(), file), "utf-8");
      expect(source.includes("apiFetch"), `${file}: apiFetch`).toBe(false);
      expect(/\bfetch\s*\(/.test(source), `${file}: fetch`).toBe(false);
    }
  });

  it("el sitio enlaza la demo desde footer, nav y el tour", () => {
    expect(fs.readFileSync(path.join(process.cwd(), "src/components/LandingFooter.tsx"), "utf-8")).toContain('"/demo"');
    expect(fs.readFileSync(path.join(process.cwd(), "src/components/LandingDesktopNav.tsx"), "utf-8")).toContain('"/demo"');
    expect(fs.readFileSync(path.join(process.cwd(), "src/app/tour/page.tsx"), "utf-8")).toContain('href="/demo"');
  });

  it("la página declara que los datos son de ejemplo y van con fecha en el mapa SEO", () => {
    const page = fs.readFileSync(path.join(process.cwd(), "src/app/demo/page.tsx"), "utf-8");
    expect(page).toContain("PublicPageShell");
    expect(page).toContain("DemoSandbox");
    expect(page).toContain("buildPageMetadata");

    const seo = fs.readFileSync(path.join(process.cwd(), "src/lib/seo.ts"), "utf-8");
    expect(seo).toContain('"/demo": "2026-12-23"');
  });
});
