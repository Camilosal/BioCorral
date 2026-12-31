// tests/stage-catalog-resolver.test.ts
/**
 * Contrato del resolver `(especie, stageKey) → catalogos.id`.
 *
 * Es la pieza que faltaba para poder guardar una mezcla: la calculadora habla en `stageKey` canónico
 * (`gallina_postura`) y `feed_programs` cuelga de `catalogos.id`, que es una fila que cada finca publicó con su
 * propio nombre y su propia ventana de semanas. Lo que se prueba acá es que la traducción es determinista, que
 * ante un empate real la función **pregunta** en vez de adivinar (adivinar escribiría un programa de
 * alimentación sobre una etapa que el productor no eligió) y que nunca inventa una fila de catálogo.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import crypto from "node:crypto";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { catalogos, farms } from "@/db/schema";
import { resolverEtapaDeStageKey } from "@/lib/feeding/stage-catalog-resolver";
import { purgeTestFarm } from "./helpers";

const GRANJA = crypto.randomUUID();

async function sembrar(
  value: string, tipo: string | null, min: number | null, max: number | null, activa = true,
): Promise<string> {
  const [fila] = await db.insert(catalogos).values({
    farmId: GRANJA, category: "etapa_crecimiento", value, tipo,
    minWeeks: min, maxWeeks: max, isActive: activa,
  }).returning({ id: catalogos.id });
  return fila.id;
}

async function conteoEtapas(): Promise<number> {
  const filas = await db.select({ id: catalogos.id }).from(catalogos)
    .where(and(eq(catalogos.farmId, GRANJA), eq(catalogos.category, "etapa_crecimiento")));
  return filas.length;
}

beforeAll(async () => {
  await db.insert(farms).values({
    id: GRANJA, slug: `resolver-${GRANJA.slice(0, 8)}`, name: "Granja Resolver Test",
  });
  // Las cuatro gallinas de `STARTER_STAGE_PROGRAMS` (`default-tenant-seed.ts:381-436`), con la ventana exacta de
  // `stage-nutrition-references.json`. «Postura» entra con `tipo: null` a propósito: así es una fila legacy real
  // (las etapas se crearon antes de que existiera la columna) y obliga al resolver a usar el nombre.
  await sembrar("Pollito", "gallina", 0, 6);
  await sembrar("Juvenil", "gallina", 6, 18);
  await sembrar("Pre-postura", "gallina", 18, 20);
  await sembrar("Postura", null, 20, null);
}, 120_000);

afterAll(async () => {
  await purgeTestFarm(GRANJA).catch(() => undefined);
});

describe("resolverEtapaDeStageKey", () => {
  it("resuelve las cuatro etapas de gallina sin ambigüedad", async () => {
    for (const stageKey of ["gallina_cria", "gallina_levante", "gallina_prepostura", "gallina_postura"]) {
      const r = await resolverEtapaDeStageKey(GRANJA, "gallina", stageKey);
      expect(r, stageKey).toMatchObject({ ok: true });
    }
    // La fila sin `tipo` resolvió por nombre, que es lo que hacen las fincas creadas antes de la columna.
    const postura = await resolverEtapaDeStageKey(GRANJA, "gallina", "gallina_postura");
    expect(postura.ok && postura.etapa.value).toBe("Postura");
  });

  it("pregunta cuando dos etapas empatan, en vez de adivinar", async () => {
    const intrusa = await sembrar("Levante", "gallina", 6, 20);   // empata con «Juvenil» en gallina_levante
    try {
      const r = await resolverEtapaDeStageKey(GRANJA, "gallina", "gallina_levante");
      expect(r.ok).toBe(false);
      if (!r.ok) {
        expect(r.motivo).toBe("ambigua");
        expect(r.etapas.map((e) => e.value).sort()).toEqual(["Juvenil", "Levante"]);
      }
    } finally {
      await db.delete(catalogos).where(eq(catalogos.id, intrusa));
    }
  });

  it("no inventa una etapa que la finca no publicó, y nombra las que sí tiene", async () => {
    const antes = await conteoEtapas();
    const cuy = await resolverEtapaDeStageKey(GRANJA, "cuy", "cuy_cria");
    expect(cuy).toMatchObject({ ok: false, motivo: "sin_etapa", etapas: [] });

    // Un `stageKey` que pertenece a otra especie tampoco se resuelve a la fuerza contra una fila de gallina.
    expect(await resolverEtapaDeStageKey(GRANJA, "gallina", "cuy_cria"))
      .toMatchObject({ ok: false, motivo: "sin_etapa" });
    expect(await conteoEtapas()).toBe(antes);            // y sobre todo: no creó fila
  });

  it("una etapa despublicada no se ofrece, aunque encaje perfecto", async () => {
    const [postura] = await db.select({ id: catalogos.id }).from(catalogos)
      .where(and(eq(catalogos.farmId, GRANJA), eq(catalogos.value, "Postura")));
    await db.update(catalogos).set({ isActive: false }).where(eq(catalogos.id, postura.id));
    try {
      const r = await resolverEtapaDeStageKey(GRANJA, "gallina", "gallina_postura");
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.etapas.map((e) => e.value)).not.toContain("Postura");
    } finally {
      await db.update(catalogos).set({ isActive: true }).where(eq(catalogos.id, postura.id));
    }
  });
});
