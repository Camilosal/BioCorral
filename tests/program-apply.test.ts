// tests/program-apply.test.ts
/**
 * Contrato de `program-apply`, el único sitio donde se reemplaza el programa de alimentación de una etapa.
 *
 * Existe separado de la ruta porque Task 4 (guardar una mezcla) necesita llamarlo **dentro de su propia
 * transacción**: validar y escribir son dos llamadas a propósito. Si se fundieran en una, el rechazo de un
 * ingrediente bloqueado obligaría a abrir la transacción y comunicarse con un `throw`, que es exactamente lo
 * que hoy no hace falta. Estas pruebas fijan las dos propiedades que ese uso asume: validar no escribe nada y
 * reemplazar es total y atómico.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { db, pool } from "@/db";
import { catalogos, feedInventory, feedPrograms, farms } from "@/db/schema";
import { runPendingMigrations } from "@/db/migrate-prod";
import { invalidateFeedMasterCache, seedFeedMasterIfEmpty } from "@/lib/feeding/feed-master-repository";
import { reemplazarPrograma, validarPrograma } from "@/lib/feeding/program-apply";
import { purgeTestFarm } from "./helpers";

const GRANJA = crypto.randomUUID();
let etapa = "";
let maiz = "";
let soya = "";
let bloqueado = "";

async function filasDeEtapa(): Promise<{ feedId: string; grams: string; pct: string }[]> {
  const rows = await db
    .select({ feedId: feedPrograms.feedId, grams: feedPrograms.dailyAmountPerHen, pct: feedPrograms.percentage })
    .from(feedPrograms)
    .where(eq(feedPrograms.stageCatalogoId, etapa));
  // Ordena por gramos: el `feedId` lo genera Postgres con `gen_random_uuid()`, así que ordenar por id daría un
  // orden distinto en cada corrida.
  return rows
    .map((r) => ({ feedId: r.feedId, grams: r.grams, pct: r.pct }))
    .sort((a, b) => Number(a.grams) - Number(b.grams));
}

beforeAll(async () => {
  await runPendingMigrations(pool);
  await seedFeedMasterIfEmpty();          // `findBlockedFeeds` lee el maestro para los perfiles vinculados
  invalidateFeedMasterCache();
  await db.insert(farms).values({
    id: GRANJA, slug: `apply-${GRANJA.slice(0, 8)}`, name: "Granja Program Apply Test",
  });
  const [e] = await db.insert(catalogos).values({
    farmId: GRANJA, category: "etapa_crecimiento", value: "Levante Apply", tipo: "gallina", minWeeks: 6, maxWeeks: 18,
  }).returning({ id: catalogos.id });
  etapa = e.id;
  const sembrarAlimento = async (name: string, sanitaryStatus?: string) => {
    const [f] = await db.insert(feedInventory).values({ farmId: GRANJA, name, unit: "kg", sanitaryStatus }).returning({ id: feedInventory.id });
    return f.id;
  };
  maiz = await sembrarAlimento("Maíz apply");
  soya = await sembrarAlimento("Torta de soya apply");
  bloqueado = await sembrarAlimento("Soya cruda apply", "NO USAR");
}, 180_000);

afterAll(async () => {
  await db.delete(feedPrograms).where(eq(feedPrograms.stageCatalogoId, etapa)).catch(() => undefined);
  await purgeTestFarm(GRANJA).catch(() => undefined);
});

describe("validarPrograma", () => {
  it("rechaza una dosis de cero sin tocar la tabla", async () => {
    const res = await validarPrograma([{ feedId: maiz, dailyAmountPerHen: "0" }], db);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.status).toBe(400);
      expect(res.error).toContain("dosis mayor a 0 g");
    }
    expect(await filasDeEtapa()).toEqual([]);
  });

  it("rechaza un alimento que no existe en el inventario", async () => {
    const res = await validarPrograma([{ feedId: crypto.randomUUID(), dailyAmountPerHen: "100" }], db);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toContain("no existe");
  });

  it("rechaza un ingrediente bloqueado y lo nombra en el mensaje", async () => {
    const res = await validarPrograma([
      { feedId: maiz, dailyAmountPerHen: "100" },
      { feedId: bloqueado, dailyAmountPerHen: "20" },
    ], db);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error).toContain("NO USAR");
      expect(res.error).toContain("Soya cruda apply");
      expect(res.error).not.toContain("Maíz apply");   // solo los bloqueados salen nombrados
    }
    expect(await filasDeEtapa()).toEqual([]);
  });

  it("acepta y deriva los porcentajes de los gramos", async () => {
    const res = await validarPrograma([
      { feedId: maiz, dailyAmountPerHen: "60" },
      { feedId: soya, dailyAmountPerHen: "40" },
    ], db);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.entries).toEqual([
        { feedId: maiz, dailyAmountPerHen: "60.00", percentage: "60.00" },
        { feedId: soya, dailyAmountPerHen: "40.00", percentage: "40.00" },
      ]);
    }
  });
});

describe("reemplazarPrograma", () => {
  it("reemplaza por completo: las filas anteriores desaparecen", async () => {
    const primero = await reemplazarPrograma(db, etapa, [
      { feedId: maiz, dailyAmountPerHen: "100.00", percentage: "100.00" },
    ]);
    expect(primero).toHaveLength(1);

    const segundo = await reemplazarPrograma(db, etapa, [
      { feedId: maiz, dailyAmountPerHen: "60.00", percentage: "60.00" },
      { feedId: soya, dailyAmountPerHen: "40.00", percentage: "40.00" },
    ]);
    expect(segundo).toHaveLength(2);
    expect(await filasDeEtapa()).toEqual([
      { feedId: expect.any(String), grams: "40.00", pct: "40.00" },
      { feedId: expect.any(String), grams: "60.00", pct: "60.00" },
    ]);
  });

  it("una transacción revertida deja el programa anterior intacto", async () => {
    const antes = await filasDeEtapa();
    expect(antes.length).toBeGreaterThan(0);

    // Task 4 depende de esto: el reemplazo va dentro de la misma transacción que activa la mezcla, así que un
    // fallo posterior debe devolver también el `delete`, no dejar la etapa sin programa.
    await expect(db.transaction(async (tx) => {
      await reemplazarPrograma(tx, etapa, [{ feedId: soya, dailyAmountPerHen: "120.00", percentage: "100.00" }]);
      throw new Error("fallo simulado después del reemplazo");
    })).rejects.toThrow("fallo simulado");

    expect(await filasDeEtapa()).toEqual(antes);
  });

  it("un programa nuevo de etapa no borra el de otra etapa", async () => {
    const [otra] = await db.insert(catalogos).values({
      farmId: GRANJA, category: "etapa_crecimiento", value: "Postura Apply", tipo: "gallina", minWeeks: 20, maxWeeks: null,
    }).returning({ id: catalogos.id });
    await reemplazarPrograma(db, otra.id, [{ feedId: soya, dailyAmountPerHen: "110.00", percentage: "100.00" }]);
    expect(await filasDeEtapa()).toHaveLength(2);   // `etapa` no se enteró
  });
});
