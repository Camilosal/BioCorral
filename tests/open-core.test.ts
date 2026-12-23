import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import sitemap from "@/app/sitemap";
import {
  ALCANCES,
  APERTURA_VERIFICADO,
  CAPAS_ABIERTAS,
  ENDPOINTS_ABIERTOS,
  ENLACES_ABIERTOS,
  LO_QUE_NO_SE_ABRE,
  PASOS_AUTOHOSPEDAJE,
  PENDIENTES_DECLARADOS,
  PUERTAS_ABIERTAS,
  PISO_DURO,
  PISO_DURO_REGLAS,
  REPOSITORIO,
  REGLAS_DE_TOKEN,
  SERVICIOS_AUTOHOSPEDAJE,
  VIA_COMERCIAL,
  VIA_COMUNITARIA,
  VERSION_API,
  type Afirmacion,
} from "@/lib/open-source";
import { MCP_PROTOCOL_VERSION, MCP_SERVER_INFO } from "@/lib/agent/mcp";
import { HARD_FLOOR_TOOL_NAMES } from "@/lib/agent/delegation";
import { INTEGRATION_SCOPES } from "@/lib/export/auth";
import { STATIC_ROUTE_LAST_MODIFIED } from "@/lib/seo";

const read = (relative: string) => fs.readFileSync(path.join(process.cwd(), relative), "utf-8");
const PAGE = "src/app/open-source/page.tsx";
const LIB = "src/lib/open-source.ts";
const MANIFIESTO = "src/app/api/v1/integrations/manifest/route.ts";

const GRUPOS: Array<[string, readonly Afirmacion[]]> = [
  ["vía comunitaria", VIA_COMUNITARIA],
  ["vía comercial", VIA_COMERCIAL],
  ["reglas de token", REGLAS_DE_TOKEN],
  ["piso duro", PISO_DURO_REGLAS],
  ["auto-hospedaje", PASOS_AUTOHOSPEDAJE],
  ["lo que no se abre", LO_QUE_NO_SE_ABRE],
  ["pendientes declarados", PENDIENTES_DECLARADOS],
];

const CON_EVIDENCIA = [
  ...GRUPOS.flatMap(([, items]) => items),
  ...CAPAS_ABIERTAS,
  ...PUERTAS_ABIERTAS,
  ...ENDPOINTS_ABIERTOS,
];

describe("open-core — cada afirmación de /open-source apunta a un archivo que la sostiene", () => {
  it("los siete bloques de afirmaciones existen y no están vacíos", () => {
    for (const [nombre, items] of GRUPOS) {
      expect(items.length, `${nombre} sin afirmaciones`).toBeGreaterThanOrEqual(3);
    }
  });

  it("cada cita señala un archivo del repositorio que contiene el literal invocado", () => {
    for (const item of CON_EVIDENCIA) {
      expect(fs.existsSync(path.join(process.cwd(), item.evidencia.archivo)), item.evidencia.archivo).toBe(true);
      expect(
        read(item.evidencia.archivo).includes(item.evidencia.texto),
        `${item.evidencia.archivo} no contiene "${item.evidencia.texto}"`,
      ).toBe(true);
    }
  });

  it("las cuatro capas declaran una licencia real y citan dónde está escrita", () => {
    expect(CAPAS_ABIERTAS).toHaveLength(4);
    const licencias = new Set(CAPAS_ABIERTAS.map((c) => c.licencia));
    expect([...licencias].sort()).toEqual(["CC BY-SA 4.0", "GNU AGPLv3"]);
    expect(read("LICENSE")).toContain("GNU AFFERO GENERAL PUBLIC LICENSE");
    expect(read("COMMERCIAL-LICENSE.md")).toContain("Licenciamiento Dual");
  });

  it("la licencia de los datos sigue declarada en documentos y no etiquetada en los archivos", () => {
    const datos = [
      "src/lib/species-params.ts",
      "src/lib/ntc1240.ts",
      "src/lib/configuration/nutrition-master.ts",
      "src/lib/sanitary-locks.ts",
    ];
    for (const archivo of datos) {
      expect(fs.existsSync(path.join(process.cwd(), archivo)), archivo).toBe(true);
      expect(read(archivo), `${archivo} ya etiqueta su licencia: hay que actualizar la página`).not.toMatch(/CC[ -]BY/i);
    }
    expect(read(LIB)).toContain("no figura como cabecera");
  });

  it("los pendientes declarados siguen siendo ciertos el día de la corrida", () => {
    expect(MCP_SERVER_INFO.name, "el identificador MCP cambió: la página ya no debe decir que sigue siendo histórico").toBe(
      "iwagranja",
    );
    expect(MCP_SERVER_INFO.title).toContain("BioCorral");
    expect(APERTURA_VERIFICADO).toMatch(/\d{4}$/);
  });

  it("los enlaces prometidos son rutas públicas que el sitemap ya indexa", () => {
    expect(ENLACES_ABIERTOS.length).toBeGreaterThanOrEqual(4);
    const urls = sitemap().map((e) => e.url);
    for (const enlace of ENLACES_ABIERTOS) {
      expect(enlace.href.startsWith("/"), enlace.href).toBe(true);
      expect(urls, `sitemap sin ${enlace.href}`).toContain(`https://biocorral.iwage.co${enlace.href}`);
    }
  });
});

describe("open-core — los conteos los da el código, no la copia", () => {
  it("los alcances publicados son exactamente los que el sistema sabe emitir", () => {
    expect([...ALCANCES].map((a) => a.nombre).sort()).toEqual([...INTEGRATION_SCOPES].sort());
  });

  it("el piso duro publicado es exactamente la lista no delegable del ejecutor", () => {
    const publicadas = PISO_DURO.flatMap((g) => [...g.herramientas]).sort();
    expect(publicadas).toEqual([...HARD_FLOOR_TOOL_NAMES].sort());
    expect(PISO_DURO.length).toBeGreaterThanOrEqual(3);
    for (const grupo of PISO_DURO) {
      expect(grupo.herramientas.length, grupo.grupo).toBeGreaterThan(0);
    }
  });

  it("la página no escribe a mano ninguno de esos conteos", () => {
    const fuente = read(PAGE);
    expect(fuente).toContain("ENDPOINTS_ABIERTOS.length");
    expect(fuente).toContain("ALCANCES.length");
    expect(fuente).toContain("totalPisoDuro");
    expect(fuente).not.toMatch(/\b1[36]\s*(endpoints|escrituras)\b/);
  });

  it("el manifiesto declara tantos endpoints como la lista publicada", () => {
    const declarados = [...read(MANIFIESTO).matchAll(/^[ \t]+path: ["'`]/gm)].length;
    expect(declarados, "el manifiesto cambió de tamaño sin actualizar la página").toBe(ENDPOINTS_ABIERTOS.length);
    expect(read(MANIFIESTO)).toContain('apiVersion: "v1"');
    expect(VERSION_API).toBe("v1");
  });

  it("cada ruta publicada existe literalmente en el manifiesto", () => {
    const manifiesto = read(MANIFIESTO);
    for (const endpoint of ENDPOINTS_ABIERTOS) {
      expect(
        manifiesto.includes(endpoint.evidencia.texto),
        `el manifiesto ya no menciona ${endpoint.ruta}`,
      ).toBe(true);
      expect(endpoint.metodo, endpoint.ruta).toMatch(/^(GET|POST)$/);
      expect(endpoint.alcance, endpoint.ruta).toBeTruthy();
    }
  });

  it("la versión de protocolo MCP es la que negocia el servidor", () => {
    expect(read(PAGE)).toContain("MCP_PROTOCOLO");
    expect(read(PAGE)).toMatch(/2025-03-26/);
    expect(MCP_PROTOCOL_VERSION).toBe("2025-03-26");
  });

  it("los servicios listados son los que define la composición de Docker", () => {
    const compose = read("docker-compose.yml");
    expect(SERVICIOS_AUTOHOSPEDAJE.length).toBeGreaterThanOrEqual(6);
    for (const item of SERVICIOS_AUTOHOSPEDAJE) {
      expect(compose, `docker-compose.yml no tiene el servicio ${item.servicio}`).toContain(`\n  ${item.servicio}:`);
    }
  });
});

describe("open-core — la página describe, no promete ni filtra", () => {
  it("no publica costos internos, márgenes ni importes", () => {
    const texto = read(PAGE) + read(LIB);
    expect(texto, "apareció un importe literal").not.toMatch(/\$\s?\d/);
    expect(texto, "se publica un porcentaje de margen").not.toMatch(/margen (de |del )?\d+/i);
    expect(texto).not.toMatch(/basis_points[^\n]*\d{3,}/);
    expect(texto, "la superficie importa la política financiera privada").not.toMatch(
      /from\s+"[^"]*pricing\/financial-policy"/,
    );
    expect(texto).toContain("IWAGRANJA_PRICING_FINANCIAL_POLICY_JSON");
  });

  it("no presume adopción, reseñas ni ventajas frente a terceros", () => {
    const texto = read(PAGE) + read(LIB);
    expect(texto).not.toMatch(/\b\d[\d.,]*\s*(clientes|usuarios pag|suscriptores|granjas activas|estrellas|reseñas)/i);
    expect(texto).not.toMatch(/m[áa]s barato que|la competencia|[óo]pen source mejor que/i);
  });

  it("no vende como abierta una capacidad que el catálogo declara no disponible", () => {
    const texto = read(PAGE) + read(LIB);
    expect(texto).toContain("se acuerdan por contrato");
    expect(read(LIB)).toContain("Módulos Institucionales Multi-Predio");
  });

  it("el repositorio citado es el mismo que declaran el resto de las superficies", () => {
    expect(REPOSITORIO).toBe("https://github.com/Camilosal/BioCorral");
    expect(read("src/lib/seo.ts")).toContain(REPOSITORIO);
    expect(read("src/lib/seo.ts")).toContain(`${REPOSITORIO}/blob/main/LICENSE`);
  });
});

describe("open-core — la página es pública, accesible y sin backend propio", () => {
  it("está en el sitemap con su fecha real y descubrible desde el sitio", () => {
    expect(sitemap().map((e) => e.url)).toContain("https://biocorral.iwage.co/open-source");
    expect(Object.keys(STATIC_ROUTE_LAST_MODIFIED)).toContain("/open-source");
    expect(STATIC_ROUTE_LAST_MODIFIED["/open-source"]).toBe("2026-12-23");
    expect(read("src/components/LandingFooter.tsx")).toContain('"/open-source"');
  });

  it("usa el shell público y no llama a ningún backend", () => {
    const fuente = read(PAGE);
    expect(fuente).toContain("PublicPageShell");
    expect(fuente).toContain("buildPageMetadata");
    expect(fuente).toContain('path: "/open-source"');
    expect(fuente).toContain('from "@/lib/open-source"');
    expect(fuente.includes("apiFetch"), "apiFetch en open-source").toBe(false);
    expect(/\bfetch\s*\(/.test(fuente), "fetch en open-source").toBe(false);
  });

  it("declara la fecha de verificación, la versión de API y lo que no está abierto", () => {
    const fuente = read(PAGE);
    expect(fuente).toContain("APERTURA_VERIFICADO");
    expect(fuente).toContain("VERSION_API");
    expect(fuente).toContain("LO_QUE_NO_SE_ABRE");
    expect(fuente).toContain("PENDIENTES_DECLARADOS");
  });

  it("las tablas tienen encabezado accesible y caben en móvil con scroll horizontal", () => {
    const fuente = read(PAGE);
    const tablas = (fuente.match(/<Tabla\b/g) ?? []).length;
    expect(tablas, "la página no pinta tablas").toBeGreaterThanOrEqual(3);
    // Una sola plantilla compartida: si pierde su caption, la pierden todas las tablas.
    expect((fuente.match(/<table/g) ?? []).length).toBe(1);
    expect((fuente.match(/<caption/g) ?? []).length, "la plantilla de tabla no anuncia su contenido").toBe(1);
    expect(fuente).toContain("<caption className=\"sr-only\">{titulo}</caption>");
    expect(fuente).toContain('scope="col"');
    expect((fuente.match(/scope="row"/g) ?? []).length).toBeGreaterThanOrEqual(3);
    expect(fuente).toContain('className="overflow-x-auto');
    expect((fuente.match(/min-w-\[\d+px\]/g) ?? []).length).toBeGreaterThanOrEqual(tablas);
  });

  it("las tablas de cuatro columnas se vuelven tarjetas en el teléfono", () => {
    const fuente = read(PAGE);
    expect(fuente).toContain("<TarjetaMovil");
    // Capas y endpoints no caben en 356 px: si alguien los deja como tabla fija, el teléfono recorta columnas.
    expect((fuente.match(/className="space-y-3 md:hidden"/g) ?? []).length).toBe(2);
    expect((fuente.match(/className="hidden md:block"/g) ?? []).length).toBe(2);
    // Lo que sí queda como tabla en el teléfono tiene que caber en él.
    expect((fuente.match(/min-w-\[340px\]/g) ?? []).length).toBe(2);
  });

  it("los controles táctiles no dependen de enlaces de texto suelto", () => {
    expect((read(PAGE).match(/min-h-11/g) ?? []).length).toBeGreaterThanOrEqual(4);
  });
});
