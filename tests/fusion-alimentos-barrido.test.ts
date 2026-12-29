// tests/fusion-alimentos-barrido.test.ts
import { describe, it, expect } from "vitest";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { controlDb } from "@/db/control";
import { farms } from "@/db/schema";
import { DEFAULT_FARM_ID, runWithFarmContext } from "@/db/tenant-context";
import { listarGranjas } from "../scripts/fusion-alimentos";

describe("barrido de scripts/fusion-alimentos.ts", () => {
  it("recorre todas las granjas, no solo la del contexto de sesión", async () => {
    // El defecto que esta prueba cierra: el listado se tomaba por la ruta de negocio (`db`), cuyo `SELECT`
    // filtra por `app.current_farm_id`. Barrer "todas las granjas" devolvía UNA fila y el comando anunciaba
    // haber fusionado la finca del contexto, dejando las demás intactas sin decir nada. El total se mide en
    // la misma corrida contra la tabla, sin clavar un número: las instancias tienen conteos distintos
    // (162 en `gallinero_ci`, 186 en `el_gallinero_test`, medido 29-dic-2026) y un literal aquí sería una
    // fuente de más.
    const contexto = await runWithFarmContext(DEFAULT_FARM_ID, () => db.select().from(farms));
    const total = await controlDb.execute(sql.raw("SELECT count(*)::int AS n FROM farms"));
    const barrido = await listarGranjas();
    expect(contexto).toHaveLength(1);
    expect(barrido.length).toBeGreaterThan(1);
    expect(barrido.length).toBe((total.rows as unknown as Array<{ n: number }>)[0].n);
  });

  it("--granja=default sigue resolviendo la finca de siembra y una clave inexistente no devuelve nada", async () => {
    const defaulta = await listarGranjas("default");
    expect(defaulta.map((f) => f.id)).toEqual([DEFAULT_FARM_ID]);
    expect(await listarGranjas("no-existe-ninguna-granja")).toEqual([]);
  });
});
