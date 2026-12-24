import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { BITACORA_ARTICLES } from "@/lib/bitacora-content";
import { HARD_FLOOR_TOOL_NAMES } from "@/lib/agent/delegation";
import { EXPORT_DATASETS, EXPORT_PACKAGE_DATASETS } from "@/lib/export/datasets";

const read = (relative: string) => fs.readFileSync(path.join(process.cwd(), relative), "utf-8");
const SLUG = "planilla-de-excel-vs-biocorral";
const article = BITACORA_ARTICLES.find((item) => item.slug === SLUG);

const PROSA = article
  ? [
      article.title,
      article.subtitle,
      article.summary,
      article.realFarmData.fact,
      article.realFarmData.contextAndSample,
      article.realFarmData.unitAndMethod,
      article.realFarmData.limitations,
      ...article.sections.flatMap((seccion) => [seccion.heading, ...seccion.paragraphs]),
    ].join(" ")
  : "";

const LOCKS = "src/lib/sanitary-locks.ts";
const TRIGGER = "drizzle/0030_operational_day_boundary.sql";
const DELEGATION = "src/lib/agent/delegation.ts";
const RLS = "drizzle/0001_roles_constraints_and_rls.sql";
const EXPORT_ROUTE = "src/app/api/export/route.ts";
const DATASETS = "src/lib/export/datasets.ts";
const RECEIPTS = "src/lib/offline/receipts.ts";

describe("bitácora planilla-vs-biocorral — cada comportamiento atribuido al producto está en el código", () => {
  it("el artículo existe y la línea de fuente enlaza los archivos que lo sostienen", () => {
    expect(article, `falta el artículo ${SLUG}`).toBeTruthy();
    for (const archivo of [LOCKS, TRIGGER, DELEGATION, RLS, EXPORT_ROUTE, RECEIPTS]) {
      expect(article!.realFarmData.sourceRef, `la ficha no enlaza ${archivo}`).toContain(path.basename(archivo));
    }
  });

  it("la prosa que lee el productor no tiene rutas de código: eso va solo en la línea de fuente", () => {
    const cuerpo = [
      article!.realFarmData.fact,
      article!.realFarmData.contextAndSample,
      article!.realFarmData.unitAndMethod,
      article!.realFarmData.limitations,
      ...article!.sections.flatMap((seccion) => seccion.paragraphs),
    ].join(" ");
    expect(cuerpo).not.toMatch(/\b(?:src|drizzle|tests|db|docs|public)\//);
    expect(cuerpo).not.toMatch(/\.(ts|tsx|sql|md|json)\b/);
  });

  it("el mensaje de bloqueo por retiro es literal y «venta de huevos» es una etiqueta real", () => {
    expect(read(LOCKS)).toContain(
      "Bloqueo por tiempo de retiro activo (${row.product || row.type}) hasta ${row.withdrawalUntilDate}. No se puede registrar ${opts.operationLabel || \"esta operación\"} por inocuidad alimentaria.",
    );
    expect(read("src/app/api/finanzas/finanzas/ventas/route.ts")).toContain('operationLabel: "venta de huevos"');
    expect(read("src/app/api/finanzas/finanzas/ventas-aves/route.ts")).toContain('operationLabel: "venta de animales"');
    expect(read("src/app/api/ubicaciones/movimientos/route.ts")).toContain('operationLabel: "traslado de animales"');
    expect(read("src/app/api/produccion/sacrificio/route.ts")).toContain('operationLabel: "sacrificio / faena"');
  });

  it("la venta de carne sigue sin chequeo de retiro: si alguien lo agrega, hay que reescribir el artículo", () => {
    const carne = read("src/app/api/produccion/carne/ventas/route.ts");
    expect(carne).toContain("assertDateNotClosed");
    expect(carne, "carne ya se bloquea por retiro: la sección 2 se quedó corta").not.toContain("assertNoActiveWithdrawal");
    expect(PROSA).toContain("venta de carne y la de gallinaza se protegen por la barrera de jornada cerrada");
  });

  it("el disparador de jornada cubre quince tablas antes de cualquier escritura", () => {
    const sql = read(TRIGGER);
    const tablas = sql.slice(sql.indexOf("ARRAY["), sql.indexOf("] LOOP"));
    expect((tablas.match(/'[a-z_]+'/g) ?? []).length, "cambió el número de tablas protegidas").toBe(15);
    expect(sql).toContain("BEFORE INSERT OR UPDATE OR DELETE ON public.%I");
    expect(sql).toContain("MESSAGE = 'La jornada ya está cerrada. Reábrela antes de registrar cambios.'");
    expect(PROSA).toContain("quince hojas");
    expect(read("src/lib/daily-closure.ts")).toContain(
      '.set({ status: "reabierto", reopenedBy: input.actorId, reopenedAt: new Date(), reopenReason: input.reason })',
    );
  });

  it("el piso duro son las dieciséis escrituras del ejecutor, ni una más ni una menos", () => {
    expect(HARD_FLOOR_TOOL_NAMES.length).toBe(16);
    expect(read(DELEGATION)).toContain("Piso duro no delegable");
    expect(PROSA).toContain("dieciséis acciones");
    for (const nombre of ["huevo", "animales", "carne", "gallinaza", "gasto", "ingreso", "pago", "prorrateo", "adquisición", "lugares", "traslado", "sacrificio", "alimento", "cierre diario"]) {
      expect(PROSA, `la lista publicada omitió ${nombre}`).toContain(nombre);
    }
  });

  it("el aislamiento por granja son las cincuenta y ocho tablas de la lista con FORCE y rol sin BYPASS", () => {
    const sql = read(RLS);
    const bloque = sql.slice(sql.indexOf("tenant_tables text[] := ARRAY["), sql.indexOf("];"));
    expect((bloque.match(/'[a-z_]+',?\n/g) ?? []).length, "cambió la lista de tablas con RLS").toBe(58);
    expect(sql).toContain("ALTER TABLE %I FORCE ROW LEVEL SECURITY");
    expect(sql).toContain("CREATE ROLE gallinero_tenant_role NOSUPERUSER NOBYPASSRLS");
    expect(PROSA).toContain("cincuenta y ocho hojas");
  });

  it("la salida es CSV, Excel y JSON sobre las dieciocho hojas reales del libro", () => {
    expect(EXPORT_DATASETS.length, "el artículo fija una cantidad de conjuntos").toBe(18);
    expect(EXPORT_PACKAGE_DATASETS.length, "el libro de Excel cambió de hojas").toBe(EXPORT_DATASETS.length);
    expect(PROSA).toContain("dieciocho hojas");
    expect(read(EXPORT_ROUTE)).toContain("Formato inválido. Usa format=csv, format=xlsx o format=json.");
    expect(read(EXPORT_ROUTE)).toContain('attachment; filename="biocorral-respaldo-${dateStamp}.json"');
    expect(read(DATASETS)).toContain("Se excluyen secretos de autenticación, sesiones, tokens de conector");
    expect(read("src/lib/export/auth.ts")).toContain("set({ revokedAt: new Date() })");
    for (const nombre of ["resumen diario", "postura", "ventas de huevo", "carne", "gallinaza", "lotes", "sanidad", "mortalidad", "pesajes", "movimientos de alimento", "finanzas", "sacrificio", "sensores", "cierres", "activos"]) {
      expect(PROSA, `se promete ${nombre} sin conjuntos que lo respalden`).toContain(nombre);
    }
  });

  it("el reintento devuelve el recibo y el identificador ajeno se rechaza", () => {
    expect(read(RECEIPTS)).toContain("El identificador ya corresponde a otra operación o su origen anterior no es verificable.");
    expect(read(RECEIPTS)).toContain("if (stored.actorId !== intent.actorId || stored.intentHash !== intentHash)");
    expect(read("src/lib/api-handler.ts")).toContain('const replayHeaders = { "X-Idempotent-Replay": "1" };');
  });

  it("los dos sitios que rellenan un dato faltante están declarados, no omitidos", () => {
    expect(read("src/lib/ntc1240.ts")).toContain("if (!Number.isFinite(weightGrams) || weightGrams <= 0)");
    expect(read("src/lib/ntc1240.ts")).toContain('grade.code === "AA"');
    expect(read("src/lib/analytics/payroll-tax-supplies.ts")).toContain(
      "Number.isFinite(currentCostPerUnit) ? currentCostPerUnit : 0",
    );
    expect(PROSA).toContain("cae en la clase AA");
    expect(PROSA).toContain("se toma como cero");
  });

  it("el FCR se corta antes que estimar y el orden de consumo es el declarado", () => {
    const fcr = read("src/lib/analytics/measured-feed-conversion.ts");
    expect(fcr).toContain("return null;");
    expect(fcr).toContain("if (kg.some((value) => value === null)) return null;");
    expect(read("src/lib/inventory.ts")).toContain("// Inventario de huevos con consumo PEPS (FIFO): se vende primero el lote más antiguo");
    expect(read("src/app/api/finanzas/finanzas/route.ts")).toContain("const avgCostPerUnit = (oldTotalValue + newTotalValue) / (oldStock + quantityInBaseUnit);");
    expect(read("src/lib/feeding/feed-movement-service.ts")).toContain("feedCost: Number(feed.costPerUnit) > 0 ? feed.costPerUnit : null");
    expect(PROSA).toContain("costo promedio ponderado");
  });
});

describe("bitácora planilla-vs-biocorral — la comparativa no se pasa de lista", () => {
  it("no publica importes, precios de licencias ni márgenes", () => {
    expect(PROSA).not.toMatch(/\$\s?\d/);
    expect(PROSA).not.toMatch(/colombian?peso|cop \d/i);
    expect(PROSA, "se filtró un costo interno").not.toMatch(/margen (de |del )?\d+/i);
    expect(PROSA).not.toMatch(/costo (de |del )?\d{3,}/i);
  });

  it("no presume adopción ni inventa comparaciones con terceros", () => {
    expect(PROSA).not.toMatch(/\b\d[\d.,]*\s*(clientes|usuarios pag|suscriptores|granjas activas|productores usando|reseñas|estrellas)/i);
    expect(PROSA).not.toMatch(/más barato que|m[áa]s barato que (excel|office|google)/i);
    expect(PROSA).not.toMatch(/la competencia|ning[úu]n otro (sistema|producto) puede/i);
    expect(PROSA).not.toMatch(/(?:n[úu]mero|cantid)ad de (usuarios|granjas)\s+\d/i);
  });

  it("no declara incapacidad absoluta de la hoja de cálculo ni certificación propia", () => {
    expect(PROSA).toContain("Una hoja de cálculo puede imitar casi todo");
    expect(PROSA).toContain("la planilla te alcanza");
    expect(PROSA).not.toMatch(/excel (no puede|es imposible|jamás)/i);
    expect(PROSA).not.toMatch(/(un )?excel no (logra|permite|consigue)/i);
    expect(PROSA).not.toMatch(/certificad[oa] (por|ante) el ICA|te (damos|entregamos) la certificaci[óo]n/i);
    expect(PROSA).toContain("ninguna pantalla de BioCorral");
  });

  it("no promete que la app reemplaza criterio veterinario ni contabilidad legal", () => {
    expect(PROSA).toContain("médico veterinario zootecnista");
    expect(PROSA).toContain("DIAN");
    expect(PROSA).not.toMatch(/reemplaza (al |a )?(veterinario|contador)/i);
  });

  it("mantiene la fecha de verificación y no usa la palabra «nunca» contra la planilla", () => {
    expect(PROSA).toContain("23 de diciembre de 2026");
    expect(article!.realFarmData.reviewedAt).toBe("2026-12-23");
    expect(PROSA).not.toMatch(/\bnunca\b/);
  });
});
