/**
 * El borrador de quien todavía no tiene cuenta.
 *
 * La calculadora pública convence pero no retiene: el visitante arma su plato, lo mira y lo pierde al cerrar la
 * pestaña. Un enlace con token guarda SU mezcla —no un resultado cualquiera— para que vuelva con ella hecha y
 * encuentre la app con el trabajo adelantado. `docs/plan-dietas-guardadas.md` §2.3 y §4.5.
 *
 * Tres decisiones que no son decorado:
 * - Se guarda la **cadena de consulta** tal cual la arma la pantalla, no un objeto: `ConsultaRacion.precios` es
 *   un `ReadonlyMap` y serializado da `{}`, con lo que el precio que el visitante editó fila por fila se perdería.
 * - Se guarda el **resultado que calculó el servidor**, no el que vino en el cuerpo: un enlace no puede mostrar
 *   números que alguien escribió a mano.
 * - No hay `farm_id` ni contexto de tenant: la tabla es pública y anónima por diseño. Por eso escribe por el pool
 *   de control y no por `@/db`, que en producción rechaza cualquier conexión sin `runWithFarmContext` (la ruta
 *   pública no lo tiene, y sin esta línea el enlace anónimo caería con 500 apenas se desplegara).
 */
import crypto from "node:crypto";
import { eq, lt, sql } from "drizzle-orm";
import { controlDb } from "@/db/control";
import { publicRationDrafts } from "@/db/schema";
import { argsPublicosDesde, calcularRacionPublica } from "@/lib/feeding/public-ration";
import { leerConsultaRacion } from "@/lib/feeding/diet-query";
import { idsDelMaestro } from "@/lib/feeding/feed-master-repository";
import { hashExportToken } from "@/lib/export/auth";

/** Tres meses: lo que tarda un productor mediano en decidir una receta y contratar la cuenta. */
export const VIGENCIA_DIAS = 90;

/** 24 bytes en base64url sin relleno = 32 caracteres, el espacio de búsqueda del enlace. */
const PATRON_TOKEN = /^[A-Za-z0-9_-]{32}$/;

export async function crearBorrador(a: { consulta: string; nombre: string | null; ip: string }): Promise<
  { ok: true; token: string; enlace: string; expiraEn: string } | { ok: false; error: string }
> {
  // Fuera de la app no hay bodega que consulte: sin precio declarado no hay costo posible, y por eso acá la
  // validación sí lo exige (en la ruta de la app es opcional porque manda el precio del saco).
  const leida = leerConsultaRacion(new URLSearchParams(a.consulta), {
    precioObligatorio: true, idsDelMaestro: await idsDelMaestro(),
  });
  if (!leida.ok) return { ok: false, error: leida.mensaje };

  // El servidor recalcula: el enlace tiene que mostrar la mezcla que el motor cierra con esa consulta, no la que
  // el navegador dice que vio.
  const resultado = await calcularRacionPublica(argsPublicosDesde(leida.consulta));

  const token = crypto.randomBytes(24).toString("base64url");
  const expiraEn = new Date(Date.now() + VIGENCIA_DIAS * 86_400_000);
  await controlDb.insert(publicRationDrafts).values({
    // El token viaja por URL, así que queda en logs y en el historial del navegador: se guarda solo su digest, y
    // el prefijo permite buscar una fila sin calcular hashes candidatos.
    tokenHash: hashExportToken(token),
    tokenPrefix: token.slice(0, 12),
    consulta: a.consulta,
    resultado,
    nombre: a.nombre,
    // Hash y no IP: la tabla es pública y no tiene por qué listar quién la llenó. No es seudonimización fuerte
    // (un IPv4 se enumera), es no duplicar en la BD lo que ya está en el log de acceso.
    ipHash: hashExportToken(a.ip),
    expiresAt: expiraEn,
  });

  // Purga de paso, sin cron: la tabla la escribe quien no tiene cuenta y sin esto crece para siempre. Va al
  // final para que el enlace recién creado no dependa de que la purga haya funcionado.
  await controlDb.delete(publicRationDrafts).where(lt(publicRationDrafts.expiresAt, sql`now()`));

  return { ok: true, token, enlace: `/formulador?borrador=${token}`, expiraEn: expiraEn.toISOString() };
}

export async function leerBorrador(token: string): Promise<
  | { ok: true; borrador: { nombre: string | null; consulta: string; resultado: unknown; reclamada: boolean } }
  | { ok: false; status: 404 | 410 }
> {
  // Formato antes de tocar la tabla: el lookup va por `token_hash`, así que un token imposible es indistinguible
  // de uno que no existe y responde lo mismo, sin darle a nadie un 500 de Postgres ni un oráculo.
  if (!PATRON_TOKEN.test(token)) return { ok: false, status: 404 };
  const [fila] = await controlDb.select().from(publicRationDrafts).where(eq(publicRationDrafts.tokenHash, hashExportToken(token)));
  if (!fila) return { ok: false, status: 404 };
  if (fila.expiresAt.getTime() < Date.now()) return { ok: false, status: 410 };
  return {
    ok: true,
    borrador: {
      nombre: fila.nombre, consulta: fila.consulta, resultado: fila.resultado,
      reclamada: fila.claimedFarmId !== null,
    },
  };
}
