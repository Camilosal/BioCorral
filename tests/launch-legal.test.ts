import fs from "node:fs";
import path from "node:path";
import { and, eq, like } from "drizzle-orm";
import { NextRequest } from "next/server";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { POST as recoverPassword } from "@/app/api/auth/recover/route";
import { POST as registerFarm } from "@/app/api/auth/register/route";
import { POST as submitContact } from "@/app/api/contacto/route";
import { db, pool } from "@/db";
import { getIdentityDb } from "@/db/identity";
import { runPendingMigrations } from "@/db/migrate-prod";
import {
  appSettings,
  billingPayments,
  catalogos,
  farms,
  farmSubscriptions,
  feedInventory,
  feedPrograms,
  sessions,
  users,
} from "@/db/schema";
import { DEFAULT_FARM_ID, runWithFarmContext } from "@/db/tenant-context";
import {
  BITACORA_ARTICLES,
  BITACORA_CTA_LABEL,
  countArticleWords,
} from "@/lib/bitacora-content";
import { LEGAL, LEGAL_LINKS, PLAN_PROMISES, SIC_URL, whatsappLink } from "@/lib/legal";
import {
  FAQS,
  NOSOTROS_TEXT,
  getPrivacidad,
  getRetracto,
  getTerminos,
} from "@/lib/legal-content";
import {
  clearSentNotificationsLog,
  getSentNotificationsLog,
} from "@/lib/notifications";
import { POST as startCheckout } from "@/app/api/billing/checkout/route";

const root = process.cwd();
const read = (rel: string) => fs.readFileSync(path.join(root, rel), "utf8");
const words = (t: string) => t.trim().split(/\s+/).length;
const flat = (d: ReturnType<typeof getTerminos>) =>
  d.sections.flatMap((s) => s.paragraphs).join(" ");

describe("Lanzamiento: legal, confianza, soporte, recuperación y bitácora", () => {
  const createdFarmIds: string[] = [];
  const createdContactMarkers: string[] = [];

  beforeAll(async () => {
    await runPendingMigrations(pool);
  });

  afterEach(async () => {
    clearSentNotificationsLog();

    for (const farmId of createdFarmIds) {
      await runWithFarmContext(farmId, async () => {
        await db.delete(feedPrograms).where(eq(feedPrograms.farmId, farmId));
        await db.delete(feedInventory).where(eq(feedInventory.farmId, farmId));
        await db.delete(catalogos).where(eq(catalogos.farmId, farmId));
        await db.delete(appSettings).where(eq(appSettings.farmId, farmId));
        await db.delete(sessions).where(eq(sessions.farmId, farmId));
        await db.delete(billingPayments).where(eq(billingPayments.farmId, farmId));
        await db.delete(users).where(eq(users.farmId, farmId));
        await db.delete(farmSubscriptions).where(eq(farmSubscriptions.farmId, farmId));
        await db.delete(farms).where(eq(farms.id, farmId));
      });
    }
    createdFarmIds.length = 0;

    if (createdContactMarkers.length > 0) {
      await runWithFarmContext(DEFAULT_FARM_ID, async () => {
        for (const marker of createdContactMarkers) {
          await db
            .delete(appSettings)
            .where(
              and(
                eq(appSettings.farmId, DEFAULT_FARM_ID),
                like(appSettings.value, `%${marker}%`),
              ),
            );
        }
      });
      createdContactMarkers.length = 0;
    }
  });

  it("las preguntas frecuentes tienen máximo 80 palabras, captura real y /nosotros máximo 120", () => {
    expect(FAQS.length).toBeGreaterThanOrEqual(10);
    for (const f of FAQS) {
      expect(words(f.a), f.q).toBeLessThanOrEqual(80);
      expect(f.image?.src, `Imagen faltante en FAQ: ${f.q}`).toBeTruthy();
      const diskPath = path.join(root, "public", f.image!.src.replace(/^\//, ""));
      expect(fs.existsSync(diskPath), `Archivo no existe: ${diskPath}`).toBe(true);
    }
    expect(words(NOSOTROS_TEXT)).toBeLessThanOrEqual(120);
    expect(NOSOTROS_TEXT).toContain("Ambalá");
  });

  it("identidad de contacto usa gallinero@iwage.co y WhatsApp colombiano +573026693366", () => {
    expect(LEGAL.email).toBe("gallinero@iwage.co");
    expect(LEGAL.whatsapp).toBe("3026693366");
    expect(whatsappLink()).toBe("https://wa.me/573026693366");
  });

  it("los términos dejan claro que el cálculo de precio no contrata ni procesa pagos", () => {
    const t = flat(getTerminos());
    expect(t).toContain("no constituye contrato");
    expect(t).toContain("no inicia cobros");
    expect(t).toContain("Las suscripciones pagadas anteriores conservan las condiciones aceptadas");
    for (const needle of [
      "NIT/RUT",
      "COP",
      "IVA",
      "inteligencia artificial",
      "exportar",
      "ICA",
      "INVIMA",
      SIC_URL,
    ]) {
      expect(t, needle).toContain(needle);
    }
    const landing = read("src/app/page.tsx");
    expect(landing).toContain("PLAN_PROMISES.noAutoCharge");
    expect(landing).toContain("PLAN_PROMISES.expiry");
    expect(landing).toContain("priceNote()");
    expect(read("src/lib/legal.ts")).toContain("PLAN_PROMISES.pricesCop");
    expect(landing).toContain("<LandingFooter />");
  });

  it("retracto y privacidad están finalizados, enlazan la SIC y detallan Decreto 090", () => {
    const retracto = flat(getRetracto());
    expect(retracto).toContain(SIC_URL);
    expect(retracto).toContain("5 días hábiles");
    expect(retracto).not.toContain("confirmar la asesoría jurídica");

    const p = flat(getPrivacidad());
    expect(p).toContain("Ley 1581");
    expect(p).toContain("RNBD");
    expect(p).toContain("Decreto 090");
  });

  it("las pantallas de acceso conservan enlaces legales y ya no ofrecen el checkout anterior", () => {
    expect(LEGAL_LINKS.map((l) => l.href)).toEqual([
      "/terminos",
      "/retracto",
      "/privacidad",
    ]);
    expect(read("src/components/LegalFooter.tsx")).not.toContain("SIC_URL");
    expect(read("src/app/login/page.tsx")).toContain("LegalLinksBar");
    expect(read("src/app/(app)/configuracion/plan/page.tsx")).toContain("/planes");
    expect(read("src/app/api/billing/checkout/route.ts")).toContain("CHECKOUT_PROVIDER_NOT_CONFIGURED");
    expect(read("src/app/api/billing/checkout/route.ts")).toContain("createPricingQuote");
    const registro = read("src/app/registro/page.tsx");
    for (const href of ["/terminos", "/retracto", "/privacidad"]) {
      expect(registro).toContain(href);
    }
    expect(registro).toContain("useState(false)");
  });

  it("la bitácora tiene artículos completos (600-900 palabras), datos reales, capturas y CTA", () => {
    expect(BITACORA_ARTICLES.length).toBeGreaterThanOrEqual(5);
    for (const article of BITACORA_ARTICLES) {
      const count = countArticleWords(article);
      const maxWords = article.relatedNormIds.length > 0 ? 1400 : 900;
      expect(count, `${article.slug}: ${count} palabras`).toBeGreaterThanOrEqual(600);
      expect(count, `${article.slug}: ${count} palabras`).toBeLessThanOrEqual(maxWords);
      expect(article.realFarmData.fact.length, article.slug).toBeGreaterThan(20);
      const imgPath = path.join(root, "public", article.image.src.replace(/^\//, ""));
      expect(fs.existsSync(imgPath), `Falta imagen ${imgPath}`).toBe(true);
    }

    const indexPage = read("src/app/bitacora/page.tsx");
    const slugPage = read("src/app/bitacora/[slug]/page.tsx");
    expect(indexPage).toContain("BITACORA_CTA_LABEL");
    expect(indexPage).toContain('href="/registro"');
    expect(slugPage).toContain("BITACORA_CTA_LABEL");
    expect(slugPage).toContain('href="/registro"');
    expect(BITACORA_CTA_LABEL).toBe("Crear mi granja gratis");
  });

  it("las páginas públicas y nuevas rutas SEO pasan el proxy sin sesión", async () => {
    const { proxy } = await import("@/proxy");
    const htmlRoutes = [
      "/terminos",
      "/retracto",
      "/privacidad",
      "/contacto",
      "/ayuda",
      "/nosotros",
      "/bitacora",
      "/bitacora/cuanto-cuesta-producir-un-huevo",
    ];
    for (const route of htmlRoutes) {
      const res = await proxy(
        new NextRequest(`http://localhost:3000${route}`, {
          headers: { accept: "text/html" },
        }),
      );
      expect(res.status, route).toBe(200);
      expect(res.headers.get("location"), route).toBeNull();
    }

    for (const route of ["/api/contacto", "/sitemap.xml", "/robots.txt"]) {
      const res = await proxy(new NextRequest(`http://localhost:3000${route}`));
      expect(res.status, route).toBe(200);
    }
  });

  it("la landing orienta a productor y agregador hacia el cálculo del costo", () => {
    const landing = read("src/app/page.tsx");
    expect(landing).not.toContain("Entrar al sistema");
    expect(landing).toContain("Tu granja");
    const plansCards = read("src/components/LandingSubscriptionPlans.tsx");
    expect(landing).toContain("<LandingSubscriptionPlans");
    expect(landing).toContain("organización y sus proyectos");
    expect(plansCards).toContain("Calcular mi plan");
    expect(plansCards).toContain("Calcular un proyecto");
  });

  it("el registro exige la autorización y guarda constancia", async () => {
    const mk = (extra: Record<string, unknown>) =>
      new NextRequest("http://localhost:3000/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          farmName: "Finca Sin Consentimiento",
          ownerName: "Nadie Prueba",
          username: `legal_${Date.now()}`,
          password: "ClaveSegura123",
          ...extra,
        }),
      });
    const res = await registerFarm(mk({}));
    expect(res.status).toBe(400);
    const res2 = await registerFarm(mk({ acceptLegal: "true" }));
    expect(res2.status).toBe(400);
  });

  it("POST /api/contacto valida campos, guarda ticket PQR y registra notificación", async () => {
    clearSentNotificationsLog();

    const badRes = await submitContact(
      new NextRequest("http://localhost:3000/api/contacto", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reason: "soporte",
          name: "A",
          contactInfo: "123",
          message: "corto",
        }),
      }),
    );
    expect(badRes.status).toBe(400);

    const uniqueMarker = `contacto_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    createdContactMarkers.push(uniqueMarker);

    const okRes = await submitContact(
      new NextRequest("http://localhost:3000/api/contacto", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reason: "implementacion",
          name: "Productor Piloto",
          farm: "Granja Ambalá",
          contactInfo: `${uniqueMarker}@iwage.co`,
          message: "Necesito paquete llave en mano para dos galpones en Tolima.",
        }),
      }),
    );
    expect(okRes.status).toBe(201);
    const payload = await okRes.json();
    expect(payload.ok).toBe(true);
    expect(payload.ticketCode).toMatch(/^PQR-\d{8}-[A-F0-9]{4}$/);

    const savedRows = await runWithFarmContext(DEFAULT_FARM_ID, async () =>
      db
        .select()
        .from(appSettings)
        .where(
          and(
            eq(appSettings.farmId, DEFAULT_FARM_ID),
            like(appSettings.value, `%${payload.ticketCode}%`),
          ),
        ),
    );
    expect(savedRows.length).toBeGreaterThanOrEqual(1);

    const sent = getSentNotificationsLog();
    expect(sent.some((n) => n.subject.includes(payload.ticketCode))).toBe(true);
  });

  it("emits an expiring email recovery code, consumes it once, and keeps checkout validation", async () => {
    clearSentNotificationsLog();
    const suffix = Date.now() + "_" + Math.random().toString(36).slice(2, 6);
    const username = "prop_" + suffix + "@example.test";

    const regRes = await registerFarm(
      new NextRequest("http://localhost:3000/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          farmName: "Recovery Farm " + suffix,
          ownerName: "Rosa Elena Rojas",
          username,
          password: "PasswordInicial9",
          municipality: "Ibague",
          acceptLegal: true,
        }),
      }),
    );
    expect(regRes.status).toBe(201);
    const regBody = await regRes.json();
    const farmId = String(regBody.farmId);
    createdFarmIds.push(farmId);
    expect(regBody.user.role).toBe("propietario");
    expect(regBody.recoveryCode).toBeUndefined();

    const requestCode = (ip: string) => recoverPassword(
      new NextRequest("http://localhost:3000/api/auth/recover", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": ip },
        body: JSON.stringify({ action: "request_code", username }),
      }),
    );
    const requestRes = await requestCode("10.20.1.11");
    expect(requestRes.status).toBe(200);
    const requestBody = await requestRes.json();
    expect(requestBody).toMatchObject({ ok: true });
    expect(JSON.stringify(requestBody)).not.toContain("IWG-");

    const recoveryNotification = () =>
      getSentNotificationsLog().filter((n) => n.subject.includes("para recuperar")).at(-1);
    const firstMail = recoveryNotification();
    expect(firstMail).toBeTruthy();
    const firstCode = firstMail!.text.match(/IWG-[A-F0-9]{32}/)?.[0];
    expect(firstCode).toBeTruthy();

    const [user] = await getIdentityDb().select({
      id: users.id,
      recoveryCodeExpiresAt: users.recoveryCodeExpiresAt,
    }).from(users).where(eq(users.farmId, farmId)).limit(1);
    expect(user?.recoveryCodeExpiresAt).toBeInstanceOf(Date);
    expect(user!.recoveryCodeExpiresAt!.getTime()).toBeGreaterThan(Date.now());
    expect(user!.recoveryCodeExpiresAt!.getTime()).toBeLessThanOrEqual(Date.now() + 16 * 60 * 1000);

    await getIdentityDb().update(users).set({
      recoveryCodeExpiresAt: new Date(Date.now() - 1000),
    }).where(eq(users.id, user.id));
    const expiredRes = await recoverPassword(
      new NextRequest("http://localhost:3000/api/auth/recover", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.20.1.12" },
        body: JSON.stringify({
          username,
          recoveryCode: firstCode,
          newPassword: "NuevaClave88",
        }),
      }),
    );
    expect(expiredRes.status).toBe(400);

    const secondRequest = await requestCode("10.20.1.13");
    expect(secondRequest.status).toBe(200);
    const secondMail = recoveryNotification();
    const secondCode = secondMail!.text.match(/IWG-[A-F0-9]{32}/)?.[0];
    expect(secondCode).toBeTruthy();

    const recoverRes = await recoverPassword(
      new NextRequest("http://localhost:3000/api/auth/recover", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.20.1.14" },
        body: JSON.stringify({ username, recoveryCode: secondCode, newPassword: "NuevaClave88" }),
      }),
    );
    expect(recoverRes.status).toBe(200);
    expect(await recoverRes.json()).toEqual({ ok: true });

    const replayRes = await recoverPassword(
      new NextRequest("http://localhost:3000/api/auth/recover", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.20.1.15" },
        body: JSON.stringify({ username, recoveryCode: secondCode, newPassword: "OtraClave99" }),
      }),
    );
    expect(replayRes.status).toBe(400);

    const checkout = await startCheckout(
      new NextRequest("http://localhost:3000/api/billing/checkout", { method: "POST" }),
    );
    expect(checkout.status).toBe(400);
    const legacyCheckout = await startCheckout(
      new NextRequest("http://localhost:3000/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planCode: "CICLO_60D", method: "nequi" }),
      }),
    );
    expect(legacyCheckout.status).toBe(409);
    expect((await legacyCheckout.json()).code).toBe("AGGREGATOR_CHECKOUT_UNAVAILABLE");
  });
});
