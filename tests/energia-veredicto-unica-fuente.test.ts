// tests/energia-veredicto-unica-fuente.test.ts
import { beforeAll, describe, expect, it } from "vitest";
import { pool } from "@/db";
import { runPendingMigrations } from "@/db/migrate-prod";

/**
 * Una sola fuente para el número de energía.
 *
 * El formulador lee `energy_kcal_kg_dm` y nunca lee `field_verdict` (medido: cero apariciones de `fieldVerdict`
 * o `no_generalizable` en `diet-calculator.ts`, `diet-formulator.ts`, `public-ration.ts` y
 * `rango-publicado.ts`), mientras la ficha del alimento pinta el veredicto de la fila entera en cuanto no queda
 * ninguna celda vacía (`FeedFichaModal.tsx`: `std?.fieldVerdict && !hayCeldaVacia`). Las dos cosas juntas
 * producen el defecto que esta prueba cierra: la mezcla usa un número de energía y, en la misma pantalla, el
 * texto del catálogo dice que ese número no se puede usar.
 *
 * @see drizzle/0071_energia_completada_y_veredicto_coherente.sql
 */

interface FilaMaestro {
  id: string;
  name: string;
  energy_kcal_kg_dm: string | null;
  field_verdict: string | null;
  published_range: string | null;
  field_sources_energy: string | null;
  fat_dm_pct: string | null;
  crude_fiber_dm_pct: string | null;
  evidence_quality: string | null;
  row_role: string | null;
}

const SELECCION = `
  SELECT id, name, energy_kcal_kg_dm::text, field_verdict, published_range,
         field_sources->>'energy' AS field_sources_energy,
         fat_dm_pct::text, crude_fiber_dm_pct::text, evidence_quality, row_role
    FROM public.feed_master_items`;

/** Parte el veredicto en cláusulas cortando solo en los `;` fuera de paréntesis: el contrato de la tanda. */
function clausulas(texto: string | null): string[] {
  const partes: string[] = [];
  let actual = "";
  let profundidad = 0;
  for (const c of texto ?? "") {
    if (c === "(") profundidad++;
    else if (c === ")") profundidad = Math.max(0, profundidad - 1);
    if (c === ";" && profundidad === 0) {
      partes.push(actual);
      actual = "";
      continue;
    }
    actual += c;
  }
  partes.push(actual);
  return partes.map((p) => p.trim()).filter(Boolean);
}

const clausulaEM = (fila: FilaMaestro): string =>
  clausulas(fila.field_verdict).find((c) => /^EM:/i.test(c)) ?? "";

/** «3 585,09», «2.540» y «3585.09» son el mismo número: el catálogo se escribe en notación española. */
const numero = (texto: string): number =>
  Number(texto.replace(/ /g, "").replace(/\.(?=\d{3}(?:\D|$))/g, "").replace(",", "."));

/** La primera cifra en kcal/kg MS que declara una cláusula, o `null` si no cita ninguna (las hay solo en MJ). */
function kcalCitada(clause: string): number | null {
  const m = /([0-9][0-9 .,]{1,12}) *kcal\/kg MS/i.exec(clause);
  return m ? numero(m[1]) : null;
}

/** Wiseman (1987): los mismos coeficientes que transcribe `drizzle/0068`. */
const wiseman = (grasa: number, fibra: number, cenizas: number): number =>
  Math.round((3951 + 54.4 * grasa - 88.7 * fibra - 40.8 * cenizas) * 100) / 100;

/** Las seis filas que `drizzle/0068` dejó declaradamente abiertas. */
const HOYOS = [
  { ig: "IG-070", nombre: "Ramio hojas frescas" },
  { ig: "IG-072", nombre: "Espinaca de agua hojas frescas" },
  { ig: "IG-073", nombre: "Hojas de remolacha" },
  { ig: "IG-074", nombre: "Hojas de zanahoria" },
  { ig: "IG-082", nombre: "Ahuyama / calabaza pulpa fresca" },
  { ig: "IG-101", nombre: "Mango maduro" },
] as const;

describe("la energía tiene una sola fuente: la columna, y el veredicto la describe", () => {
  let filas: FilaMaestro[] = [];

  beforeAll(async () => {
    await runPendingMigrations(pool);
    const { rows } = await pool.query(`${SELECCION} ORDER BY id`);
    filas = rows as FilaMaestro[];
  });

  it("ninguna fila guarda energía mientras su veredicto la declara no generalizable", () => {
    const contradictorias = filas
      .filter((f) => f.energy_kcal_kg_dm !== null && /^EM: *no_generalizable/i.test(clausulaEM(f)))
      .map((f) => f.id);
    expect(
      contradictorias,
      `${contradictorias.length} filas alimentan la mezcla con un número que la ficha desautoriza: ${contradictorias.join(", ")}`,
    ).toEqual([]);
  });

  it("la cifra en kcal/kg MS que escribe una cláusula EM es exactamente la columna guardada", () => {
    const divergentes = filas
      .filter((f) => /^EM: *(tabla|proxy)/i.test(clausulaEM(f)))
      .map((f) => ({ id: f.id, citada: kcalCitada(clausulaEM(f)), guardada: Number(f.energy_kcal_kg_dm) }))
      .filter(({ citada, guardada }) => citada !== null && citada !== guardada);
    expect(divergentes, `la cláusula cita otro número que la columna: ${JSON.stringify(divergentes)}`).toEqual([]);
  });

  it("toda fila de alimento con cláusula EM: proxy (…) está marcada PROXY en su calidad de evidencia", () => {
    // Dos recortes, y cada uno tiene su razón:
    // · `row_role = 'alimento'`: históricamente separaba las filas de condición (IG-059 follaje de yuca sin
    //   tratar, IG-087 tomate bloqueado) que conservaban su marcador de restricción; drizzle/0086 las purgó
    //   junto con las 10 `NO USAR`, pero el recorte se queda: es la política para cualquier condición futura.
    // · Forma parentética `EM: proxy (…)`: es la que dicta la convención de la tanda. IG-116 (cáscara de huevo)
    //   trae redacción anterior al vehículo —`EM: proxy 0 kcal/kg MS (no publicado para aves)`— y su cero no es
    //   una transferencia sino la ausencia real de energía de un mineral de calcio, así que bajar la fila a
    //   PROXY mentiría sobre sus otros cuatro campos, que sí son rango de tabla.
    const fueraDeConvencion = filas
      .filter((f) => f.row_role === "alimento" && /^EM: *proxy \(/i.test(clausulaEM(f)) && f.evidence_quality !== "PROXY")
      .map((f) => `${f.id}=${f.evidence_quality}`);
    expect(
      fueraDeConvencion,
      `convención de la tanda: toda fila proxy lleva evidence_quality = 'PROXY' → ${fueraDeConvencion.join(", ")}`,
    ).toEqual([]);
  });
});

describe("los seis huecos de drizzle/0068 quedaron llenos con ecuación declarada", () => {
  let filas: Record<string, FilaMaestro> = {};

  beforeAll(async () => {
    await runPendingMigrations(pool);
    const { rows } = await pool.query(`${SELECCION} WHERE id = ANY($1) ORDER BY id`, [HOYOS.map((h) => h.ig)]);
    filas = Object.fromEntries((rows as FilaMaestro[]).map((f) => [f.id, f]));
  });

  it.each(HOYOS)("$nombre guarda una energía estimada", ({ ig }) => {
    const fila = filas[ig];
    expect(fila, `${ig} no está en el maestro`).toBeDefined();
    expect(fila.energy_kcal_kg_dm, `${ig} sigue sin energía`).not.toBeNull();
  });

  it.each(HOYOS)("$nombre cita Wiseman 1987 en cláusula, rango y documento", ({ ig }) => {
    const fila = filas[ig];
    const clause = clausulaEM(fila);
    expect(clause, `${ig}: la cláusula EM no declara proxy`).toMatch(/^EM: proxy \(/i);
    expect(clause, `${ig}: la cláusula no dice que es ecuación`).toMatch(/Wiseman/i);
    expect(fila.published_range ?? "", `${ig}: el rango publicado no trae la ecuación`).toMatch(/Wiseman/i);
    expect(fila.field_sources_energy ?? "", `${ig}: sin documento que respalde la estimación`)
      .toMatch(/Wiseman|Getahun|Tamiru/i);
  });

  it.each(HOYOS)("$nombre reproduce su número desde las cenizas, la grasa y la fibra declaradas", ({ ig }) => {
    const fila = filas[ig];
    const clause = clausulaEM(fila);
    const cenizas = /cenizas +([0-9][0-9.,]*) *%/i.exec(clause);
    expect(cenizas, `${ig}: la cláusula no declara las cenizas con que se estimó`).not.toBeNull();
    expect(fila.fat_dm_pct, `${ig}: la fila no tiene grasa para recalcular`).not.toBeNull();
    expect(fila.crude_fiber_dm_pct, `${ig}: la fila no tiene fibra para recalcular`).not.toBeNull();
    const recalculada = wiseman(Number(fila.fat_dm_pct), Number(fila.crude_fiber_dm_pct), numero(cenizas![1]));
    expect(Number(fila.energy_kcal_kg_dm), `${ig}: ${clause}`).toBeCloseTo(recalculada, 1);
    expect(kcalCitada(clause), `${ig}: la cláusula cita otro número`).toBeCloseTo(recalculada, 1);
  });
});
