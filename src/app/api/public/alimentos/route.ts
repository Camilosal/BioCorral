/**
 * GET /api/public/alimentos — el picker del maestro para «¿Qué les das?», abierto a quien no tiene cuenta.
 *
 * Especie obligatoria (la lista cambia con ella) y búsqueda opcional sobre `name` y `regionalNames`. Publica
 * identidad y dos sellos (`deLaFinca`, `pendiente`) y **nada más**: sin %MS, proteína, energía, calcio, precios
 * ni fuentes. `deLaFinca` es una DEDUCCIÓN por presentación —usa la MISMA función que define las filas «En Fresco»
 * de la mezcla—, no una afirmación de propiedad: el productor la corrige fila por fila en «Mis alimentos», y su
 * marca es la que llega al motor como `producidos=`/`comprados=`.
 */
import { NextRequest, NextResponse } from "next/server";
import { rateLimitResponse } from "@/lib/rate-limit";
import { getFeedMasterSnapshot } from "@/lib/feeding/feed-master-repository";
import { isFreshFeedCategory } from "@/lib/feed-classification";
import { isFeedCompatibleWithSpecies, type StandardFeedItem } from "@/lib/feeding/standard-feed-catalog";
import { isFeedingSpecies, type FeedingSpecies } from "@/lib/species";

export const dynamic = "force-dynamic";


const sinAcentos = (v: string) =>
  v.trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("es");

function coincide(item: StandardFeedItem, q: string): boolean {
  const busqueda = sinAcentos(q);
  return sinAcentos(item.name).includes(busqueda)
    || (item.regionalNames ?? []).some((n) => sinAcentos(n).includes(busqueda));
}

export async function GET(req: NextRequest): Promise<NextResponse> {
  const limite = await rateLimitResponse(req, {
    namespace: "public-alimentos",
    windowMs: 15 * 60 * 1000,
    maxAttempts: 60,
    message: "Demasiadas consultas al catálogo desde aquí en pocos minutos. Espera un rato e inténtalo de nuevo.",
  });
  if (limite) return limite;
  try {
    const params = req.nextUrl.searchParams;
    const especie = params.get("especie") ?? "";
    if (!isFeedingSpecies(especie)) {
      return NextResponse.json({ error: "Falta la especie o no es una de las formulables." }, { status: 400 });
    }
    const q = params.get("q") ?? "";
    const { items } = await getFeedMasterSnapshot();
    const alimentos = items
      .filter((i) => i.rowRole === "alimento" && !i.isBlocked && isFeedCompatibleWithSpecies(i.targetSpecies, especie))
      .filter((i) => q.trim() === "" || coincide(i, q))
      .map((i) => ({
        id: i.id,
        nombre: i.name,
        alias: i.regionalNames ?? [],
        // Deducción por categoría, no origen: vale hasta que el productor la desmienta en la pantalla.
        deLaFinca: isFreshFeedCategory(i.defaultCategory),
        // «Pendiente» = le falta un dato crítico (missingCriticalFields); se lista y se sella, sin el detalle.
        pendiente: i.missingCriticalFields.length > 0,
      }))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, "es") || a.id.localeCompare(b.id));
    return NextResponse.json({ alimentos }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "No se pudo leer el maestro de alimentos." }, { status: 503 });
  }
}
