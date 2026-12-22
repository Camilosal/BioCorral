import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

function readSource(relPath: string): string {
  return readFileSync(path.join(process.cwd(), relPath), "utf8");
}

// Fase 3 (Ruling 17e): módulo de alimentación solo operación; las compras se
// registran únicamente como egreso central (Path B /api/finanzas con feedId).
describe("Fase 3 — feed-movement-service sin egreso automático", () => {
  it("registerFeedMovement ya no inserta transacciones ni resuelve clasificación de 'Compra de alimento'", () => {
    const service = readSource("src/lib/feeding/feed-movement-service.ts");
    expect(service).not.toContain("Compra de alimento");
    expect(service).not.toContain("tx.insert(transactions)");
    expect(service).not.toContain("resolveExpenseClassificationFromDb");
    expect(service).not.toContain("isPurchasedFeedCategory");
  });
});

describe("Fase 3 — AlimentacionTab guía al egreso central", () => {
  const TAB = "src/app/(app)/produccion/_components/AlimentacionTab.tsx";

  it("retira 'compra' de los motivos de entrada y deja producción propia como primera opción", () => {
    const tab = readSource(TAB);
    expect(tab).toContain('const entryMovementTypes = ["produccion_propia", "donacion", "traslado", "ajuste", "otro"]');
    expect(tab).not.toContain('"compra", "donacion"');
  });

  it("conserva el rótulo histórico 'Compra' para movimientos ya registrados (Ruling 29)", () => {
    const tab = readSource(TAB);
    expect(tab).toContain('compra: "Compra"');
  });

  it("ofrece la guía al flujo central de compra con deep-link al egreso", () => {
    const tab = readSource(TAB);
    expect(tab).toContain("Compra de alimento");
    expect(tab).toContain("/finanzas/egresos?nuevo=compra-alimento");
  });
});

describe("Fase 3 — egresos page soporta deep-link de compra de alimento", () => {
  it("mapea ?nuevo=compra-alimento a la apertura del modal pre-seleccionado", () => {
    const page = readSource("src/app/(app)/finanzas/egresos/page.tsx");
    expect(page).toContain("openFeedPurchase");
    expect(page).toContain('"compra-alimento": openFeedPurchase');
  });
});

describe("Fase 3 — seed demo alineado al escritor único (Ruling 28)", () => {
  it("el seed ya no restringe los egresos de compra a la categoría suplementario", () => {
    const seed = readSource("src/db/seed.ts");
    expect(seed).not.toContain('f?.category === "suplementario"');
  });
});
