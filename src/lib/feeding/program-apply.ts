/**
 * Aplicar un programa de alimentación de etapa: validar y, aparte, reemplazar.
 *
 * Vivía dentro de `POST /api/produccion/etapas/[id]/programa`. Sale a su módulo porque las mezclas guardadas
 * (`POST /api/formulador/dietas`) tienen que escribir el mismo programa **dentro de su propia transacción**,
 * junto con el `feed_diets` y sus `feed_diet_items`. De ahí la separación en dos funciones: la ruta actual
 * responde 400 sin abrir transacción, y fundir validación y escritura obligaría a meter el rechazo dentro de
 * `db.transaction` comunicándolo con un `throw`.
 *
 * Lo que NO hace: no busca la etapa ni marca el programa como revisado. Eso es decisión de quien llama, porque
 * el borrador público todavía no tiene finca donde marcar nada.
 */
import { db } from "@/db";
import { feedPrograms } from "@/db/schema";
import { eq } from "drizzle-orm";
import {
  type NormalizedProgramEntry, findBlockedFeeds, findMissingFeeds, normalizeProgramEntries,
} from "@/lib/feeding/program-validation";

/** Acepta `db` o una transacción. El mismo truco de `program-validation.ts:7`, ampliado a lo que aquí se usa. */
export type ClientePrograma = Pick<typeof db, "select" | "update" | "insert" | "delete">;

export type ProgramaValido =
  | { ok: true; entries: NormalizedProgramEntry[] }
  | { ok: false; status: number; error: string };

/**
 * Los tres rechazos de siempre: lista vacía o dosis fuera de rango, alimento inexistente e ingrediente
 * `NO USAR`. No escribe nada, así que se puede llamar antes de abrir transacción.
 */
export async function validarPrograma(raw: unknown, client: ClientePrograma): Promise<ProgramaValido> {
  const normalized = normalizeProgramEntries(raw);
  if ("error" in normalized) return { ok: false, status: 400, error: normalized.error };
  const entries = normalized.entries;
  const ids = entries.map((e) => e.feedId);

  if ((await findMissingFeeds(client, ids)).length > 0) {
    return { ok: false, status: 400, error: "Alguno de los alimentos del programa no existe" };
  }
  const blocked = await findBlockedFeeds(client, ids);
  if (blocked.length > 0) {
    return {
      ok: false,
      status: 400,
      error: `No se puede formular con ingrediente bloqueado (NO USAR): ${blocked.map((b) => b.name).join(", ")}`,
    };
  }
  return { ok: true, entries };
}

/**
 * Reemplazo total (delete + insert) del programa de una etapa. Llamarlo dentro de una transacción: su
 * atomicidad es lo que evita que un fallo posterior deje la etapa sin programa.
 */
export async function reemplazarPrograma(
  tx: ClientePrograma,
  stageCatalogoId: string,
  entries: NormalizedProgramEntry[],
): Promise<(typeof feedPrograms.$inferSelect)[]> {
  await tx.delete(feedPrograms).where(eq(feedPrograms.stageCatalogoId, stageCatalogoId));
  return tx
    .insert(feedPrograms)
    .values(entries.map((e) => ({
      stageCatalogoId,
      feedId: e.feedId,
      percentage: e.percentage,
      dailyAmountPerHen: e.dailyAmountPerHen,
      updatedAt: new Date(),
    })))
    .returning();
}
