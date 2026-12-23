import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import sitemap from "@/app/sitemap";
import { getRetracto } from "@/lib/legal-content";
import { LEGAL, PLAN_PROMISES } from "@/lib/legal";
import policy from "@/lib/pricing/iwagranja-pricing-v2.3.2.json";
import { getPublicPricingMatrix, getPublicPricingOffer } from "@/lib/pricing/quote";
import { STATIC_ROUTE_LAST_MODIFIED } from "@/lib/seo";
import {
  CONDICIONES_PRUEBA,
  MECANICA_PAGO,
  NO_PUBLICAMOS,
  RETRACTO_PUNTOS,
  REGLA_PRECIO,
  TRANSPARENCIA_ENLACES,
} from "@/lib/transparencia";

const read = (relative: string) => fs.readFileSync(path.join(process.cwd(), relative), "utf-8");
const PAGE = "src/app/transparencia/page.tsx";
const LIB = "src/lib/transparencia.ts";

const GRUPOS = [
  ["regla de precio", REGLA_PRECIO],
  ["mecánica de pago", MECANICA_PAGO],
  ["condiciones de empezar sin pagar", CONDICIONES_PRUEBA],
  ["retracto", RETRACTO_PUNTOS],
] as const;

const oferta = getPublicPricingOffer();

describe("transparencia comercial — cada afirmación apunta a un archivo que la sostiene", () => {
  it("las cuatro familias de afirmaciones existen y no están vacías", () => {
    for (const [nombre, items] of GRUPOS) {
      expect(items.length, `${nombre} sin afirmaciones`).toBeGreaterThanOrEqual(3);
    }
  });

  it("cada cita señala un archivo del repositorio que contiene el literal invocado", () => {
    for (const [, items] of GRUPOS) {
      for (const item of items) {
        expect(fs.existsSync(path.join(process.cwd(), item.evidencia.archivo)), item.evidencia.archivo).toBe(true);
        expect(
          read(item.evidencia.archivo).includes(item.evidencia.texto),
          `${item.evidencia.archivo} no contiene "${item.evidencia.texto}"`,
        ).toBe(true);
      }
    }
    for (const item of NO_PUBLICAMOS) {
      if (!item.evidencia) continue;
      expect(fs.existsSync(path.join(process.cwd(), item.evidencia.archivo)), item.evidencia.archivo).toBe(true);
      expect(
        read(item.evidencia.archivo).includes(item.evidencia.texto),
        `${item.evidencia.archivo} no contiene "${item.evidencia.texto}"`,
      ).toBe(true);
    }
  });

  it("los enlaces prometidos existen como archivo de página", () => {
    expect(TRANSPARENCIA_ENLACES.length).toBeGreaterThanOrEqual(5);
    for (const enlace of TRANSPARENCIA_ENLACES) {
      expect(enlace.href.startsWith("/"), enlace.href).toBe(true);
      expect(sitemap().map((e) => e.url), `sitemap sin ${enlace.href}`).toContain(
        `https://biocorral.iwage.co${enlace.href}`,
      );
    }
  });

  it("las promesas comerciales son las mismas literalmente que usan planes y términos", () => {
    const texto = CONDICIONES_PRUEBA.map((a) => a.texto).join(" ");
    expect(texto).toContain(PLAN_PROMISES.noAutoCharge);
    expect(texto).toContain(PLAN_PROMISES.expiry);
    expect(read(PAGE)).toContain("LEGAL.email");
    expect(read(PAGE)).not.toMatch(/gallinero@iwage\.co/);
  });

  it("el resumen de retracto no contradice el documento legal", () => {
    const doc = getRetracto();
    const legal = doc.sections.map((s) => `${s.title} ${s.paragraphs.join(" ")}`).join(" ");
    const resumen = RETRACTO_PUNTOS.map((a) => `${a.titulo} ${a.texto}`).join(" ");
    expect(legal).toContain("5 días hábiles");
    expect(resumen).toContain("5 días hábiles");
    expect(legal).toContain("100 % del valor pagado");
    expect(resumen).toContain("ciento por ciento");
    expect(resumen).toContain("Ley 1480 de 2011");
    expect(LEGAL.email).toBeTruthy();
  });
});

describe("transparencia comercial — las cifras las calcula el motor, no la página", () => {
  it("la página importa el motor de planes y no re-declara ninguna tarifa", () => {
    const fuente = read(PAGE);
    expect(fuente).toContain('from "@/lib/pricing/quote"');
    expect(fuente).toContain("getPublicPricingOffer()");
    expect(fuente).toContain('getPublicPricingMatrix("producer")');
    expect(fuente).toContain('getPublicPricingMatrix("aggregator")');
    for (const archivo of [PAGE, LIB]) {
      const texto = read(archivo);
      expect(texto, `${archivo} escribe un importe literal`).not.toMatch(/\$\s?\d/);
      for (const cifra of [19900, 18900, 17900, 16900, 15900, 14900, 13900, 15000, 12000, 10500, 120000]) {
        expect(texto, `${archivo} fija ${cifra} a mano`).not.toContain(String(cifra));
      }
    }
  });

  it("los tramos publicados salen del JSON de la política, en orden y sin inventar", () => {
    expect(oferta.policyVersion).toBe(policy.policy_version);
    expect(oferta.producer.userTiers).toHaveLength(policy.producer.seat_tiers.length);
    let desde = 1;
    oferta.producer.userTiers.forEach((tramo, idx) => {
      const fuente = policy.producer.seat_tiers[idx];
      expect(tramo.priceCop, `tramo productor ${idx}`).toBe(fuente.unit_price);
      expect(tramo.from, `tramo productor ${idx} desde`).toBe(desde);
      expect(tramo.to, `tramo productor ${idx} hasta`).toBe(desde + fuente.count - 1);
      desde += fuente.count;
    });
    expect(desde - 1).toBe(policy.producer.max_self_serve_users);
  });

  it("agregar plazas no puede subir el total: cada tramo cuesta igual o menos", () => {
    for (const [nombre, tramos] of [
      ["Productor", oferta.producer.userTiers],
      ["Organización", oferta.aggregator.beneficiaryTiers],
    ] as const) {
      expect(tramos.length, nombre).toBeGreaterThan(1);
      tramos.slice(1).forEach((tramo, idx) => {
        expect(tramo.priceCop, `${nombre} tramo ${idx + 1} sube de precio`).toBeLessThanOrEqual(
          tramos[idx].priceCop,
        );
      });
    }
  });

  it("el descuento por plazo coincide con la política y coincide con lo que muestra la matriz", () => {
    for (const [nombre, tramos] of [
      ["Productor", oferta.producer.terms],
      ["Organización", oferta.aggregator.terms],
    ] as const) {
      const fuente = (nombre === "Productor" ? policy.producer : policy.aggregator)
        .duration_discounts as Record<string, number>;
      for (const plazo of tramos) {
        expect(plazo.discountPct, `${nombre} ${plazo.months} meses`).toBe(
          Math.round((fuente[String(plazo.months)] ?? 0) * 100),
        );
      }
    }
    const matriz = getPublicPricingMatrix("producer");
    for (const plazo of matriz.terms) {
      const celda = matriz.cells.find((c) => c.quantity === 1 && c.months === plazo.months);
      expect(celda, `matriz sin celda 1 usuario / ${plazo.months} meses`).toBeDefined();
      const bruto = policy.producer.seat_tiers[0].unit_price * plazo.months;
      expect(Math.round(celda!.durationSavingsCop)).toBe(Math.round(bruto * (plazo.discountPct / 100)));
    }
  });

  it("la celda de referencia sigue siendo la que usa el flujo de pagos", () => {
    const celda = getPublicPricingMatrix("producer").cells.find(
      (c) => c.quantity === 1 && c.months === 3,
    );
    expect(celda!.subscriptionTotalCop).toBe(56_715);
  });

  it("los cupos de Gina publicados son los de la política, sin acumulación", () => {
    expect(oferta.free.gina.queriesPerUser).toBe(policy.gina.free.messages);
    expect(oferta.producer.gina.queriesPerUser).toBe(policy.gina.paid.messages);
    expect(policy.gina.quotas_rollover).toBe(false);
    expect(policy.gina.audio_and_attachment_also_use_a_message).toBe(true);
    const texto = read(LIB) + read(PAGE);
    expect(texto).toMatch(/no se acumula/);
  });

  it("el IVA declarado es cero y la página lo dice con el texto de la política", () => {
    expect(oferta.taxPolicy.ivaCharged).toBe(false);
    expect(oferta.taxPolicy.amountCop).toBe(0);
    expect(oferta.taxPolicy.publicLabel).toBe(policy.tax_policy.public_label);
  });

  it("la matriz de Organización reporta las activaciones bonificadas", () => {
    const matriz = getPublicPricingMatrix("aggregator");
    expect(matriz.quantityOptions[0]).toBe(policy.aggregator.minimum_paid_beneficiaries);
    const conBono = matriz.cells.filter((c) => (c.bonusActivations ?? 0) > 0);
    expect(conBono.length, "ninguna celda muestra el bono").toBeGreaterThan(0);
    for (const celda of conBono) {
      expect(celda.totalActivated).toBe(celda.quantity + (celda.bonusActivations ?? 0));
    }
  });
});

describe("transparencia comercial — lo que decidimos no publicar sigue sin publicarse", () => {
  it("no inventa días de prueba", () => {
    const texto = [read(PAGE), read(LIB)].join(" ");
    expect(texto, "la página promete un número de días de prueba").not.toMatch(
      /\b\d+\s*(d[íi]as)\s*(de prueba|gratis|de evaluaci[óo]n|de prueba gratis)/i,
    );
    expect(texto).toContain("no existe un período de prueba cronometrado");
  });

  it("no filtra costos internos ni el margen que protege un contrato", () => {
    const texto = [read(PAGE), read(LIB)].join(" ");
    expect(texto, "la página importa la política financiera privada").not.toMatch(
      /from\s+"[^"]*pricing\/financial-policy"/,
    );
    expect(texto, "la página publica un porcentaje de margen").not.toMatch(/margen (de |del )?\d+/i);
    expect(texto, "la página publica cuánto cuesta operar").not.toMatch(/nos cuesta|costo (de )?(imprimir|operar) (es|de )?\$?\d/i);
    expect(texto).toMatch(/Costos internos ni márgenes/);
  });

  it("no cita cifras de adopción ni precios de la competencia", () => {
    const conjunto = [read(PAGE), read(LIB)].join(" ");
    expect(conjunto).not.toMatch(/\b\d[\d.,]*\s*(clientes|usuarios pag|suscriptores|granjas activas|facturaci)/i);
    expect(conjunto).not.toMatch(/m[áa]s barato que|cuesta menos que|la competencia cobra/i);
  });

  it("no vende como disponible lo que el repositorio declara no operativo", () => {
    const catalogo = oferta.catalog.benefits.find((b) => b.id === "tower-control-me");
    expect(catalogo!.availability.state).toBe("not_available");
    expect(read(LIB)).toContain("no está operativo");
  });
});

describe("transparencia comercial — la página es pública, medida y sin backend propio", () => {
  it("está en el sitemap, con su fecha real y descubrible desde el sitio", () => {
    expect(sitemap().map((e) => e.url)).toContain("https://biocorral.iwage.co/transparencia");
    expect(Object.keys(STATIC_ROUTE_LAST_MODIFIED)).toContain("/transparencia");
    expect(read("src/lib/seo.ts")).toContain('"/transparencia": "2026-12-23"');
    expect(read("src/components/LandingFooter.tsx")).toContain('"/transparencia"');
    expect(read("src/components/LandingDesktopNav.tsx")).toContain('"/transparencia"');
  });

  it("usa el shell público y no llama a ningún backend", () => {
    const fuente = read(PAGE);
    expect(fuente).toContain("PublicPageShell");
    expect(fuente).toContain("buildPageMetadata");
    expect(fuente).toContain('path: "/transparencia"');
    expect(fuente.includes("apiFetch"), "apiFetch en transparencia").toBe(false);
    expect(/\bfetch\s*\(/.test(fuente), "fetch en transparencia").toBe(false);
  });

  it("declara la versión de política que usó y la fecha de verificación", () => {
    const fuente = read(PAGE);
    expect(fuente).toContain("oferta.policyVersion");
    expect(fuente).toContain("oferta.taxPolicy.version");
    expect(fuente).toContain("TRANSPARENCIA_VERIFICADO");
  });

  it("las tablas tienen encabezado accesible y caben en móvil con scroll horizontal", () => {
    const fuente = read(PAGE);
    const tablas = (fuente.match(/<table/g) ?? []).length;
    expect(tablas, "la página no pinta tablas").toBeGreaterThanOrEqual(2);
    expect((fuente.match(/<caption/g) ?? []).length, "hay tablas sin caption").toBe(tablas);
    expect((fuente.match(/scope="col"/g) ?? []).length).toBeGreaterThanOrEqual(4);
    expect((fuente.match(/scope="row"/g) ?? []).length).toBeGreaterThanOrEqual(2);
    expect((fuente.match(/overflow-x-auto/g) ?? []).length).toBeGreaterThanOrEqual(2);
    expect(fuente).toMatch(/min-w-\[\d+px\]/);
  });

  it("los controles táctiles de la página no dependen de enlaces de texto suelto", () => {
    const fuente = read(PAGE);
    expect((fuente.match(/min-h-11/g) ?? []).length).toBeGreaterThanOrEqual(1);
  });
});
