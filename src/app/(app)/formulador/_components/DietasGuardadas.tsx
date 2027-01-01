"use client";

/**
 * Las mezclas que la finca ya guardó para esta etapa, y el día desde el que cobran.
 *
 * La pantalla del formulador calcula un plato nuevo cada vez; lo que no mostraba era qué está comiendo la parvada
 * hoy. Una fila por mezcla con su estado, sus gramos y su costo, y «Activar» en las inactivas: reactivar es la vía
 * corta para volver a la receta de la semana pasada sin rehacerla en el buscador.
 *
 * El costo puede no venir: `GET /api/formulador/dietas` retira los campos financieros para quien no lee finanzas,
 * así que la celda se queda en «—» en vez de inventar un cero. El día de descuento se lee acá mismo y se exporta
 * (`useDescontaraDesde`) porque la confirmación necesita prometerlo antes del clic, no después.
 */
import { useEffect, useState } from "react";
import { Badge, Button, Card } from "@/components/ui";
import { apiFetch } from "@/lib/fetch";
import { decimal, entero, moneda } from "@/lib/numeros-es-co";
import { SPECIES_LABELS, isFeedingSpecies } from "@/lib/species";
import type { DietaResumen } from "@/lib/feeding/saved-diets";

/**
 * `2027-01-05` → `5 de feb`. Un `YYYY-MM-DD` se ancla al mediodía a propósito: `new Date("2027-01-05")` se
 * interpreta en UTC y en una zona al oeste del meridiano (Colombia, UTC−5) imprimiría 4 de enero —el día anterior
 * al que la pantalla está prometiendo descontar—. Un sello que ya trae hora (`activatedAt`) llega con su zona,
 * así que se parsea tal cual.
 */
export function diaLegible(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const fecha = new Date(iso.includes("T") ? iso : `${iso.slice(0, 10)}T12:00:00`);
  return Number.isNaN(fecha.getTime()) ? null
    : fecha.toLocaleDateString("es-CO", { day: "numeric", month: "short" });
}

/**
 * El día que la finca va a cobrar si guarda ahora. Va filtrado por etapa, la misma llamada que lista: son dos
 * lectores del mismo `GET` y una sola URL resuelta deja menos margen a que se separen.
 */
export function useDescontaraDesde(etapa: string): string | null {
  const [dia, setDia] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    apiFetch(`/api/formulador/dietas?etapa=${encodeURIComponent(etapa)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { descontaraDesde?: string } | null) => {
        if (vivo && j?.descontaraDesde) setDia(diaLegible(j.descontaraDesde));
      })
      // Sin lectura no hay promesa que hacer: la confirmación dice «el último día registrado» y el POST trae el
      // día exacto en la respuesta. Un día inventado acá sería peor que ninguno.
      .catch(() => {});
    return () => { vivo = false; };
  }, [etapa]);

  return dia;
}

export function DietasGuardadas({ etapa, onActivada }: { etapa: string; onActivada?: () => void }) {
  const [estado, setEstado] = useState<{
    error: string | null; descontaraDesde: string | null; dietas: DietaResumen[];
  }>({ error: null, descontaraDesde: null, dietas: [] });
  /** La mezcla cuyo «Activar» está en vuelo: las demás se apagan mientras, para no mandar dos programas. */
  const [activando, setActivando] = useState<string | null>(null);
  /** Se sube tras activar para volver a leer; sin esto la fila quedaría diciendo «reemplazada» siendo la activa. */
  const [tanda, setTanda] = useState(0);
  // La carga se deriva, no se escribe en el efecto: `react-hooks/set-state-in-effect` es error en este repo, y
  // comparar la tanda leída contra la pedida dice lo mismo sin tocar estado de forma sincrónica.
  const [leida, setLeida] = useState(-1);
  const cargando = leida !== tanda;

  useEffect(() => {
    let vivo = true;
    apiFetch(`/api/formulador/dietas?etapa=${encodeURIComponent(etapa)}`)
      .then(async (r) => {
        const j = await r.json().catch(() => null);
        if (!r.ok) throw new Error(j?.error ?? `El listado no respondió (HTTP ${r.status}).`);
        return j as { dietas: DietaResumen[]; descontaraDesde: string };
      })
      .then((j) => {
        if (vivo) setEstado({ error: null, descontaraDesde: j.descontaraDesde, dietas: j.dietas ?? [] });
      })
      .catch((e: Error) => {
        if (vivo) setEstado({ error: e.message, descontaraDesde: null, dietas: [] });
      })
      .finally(() => { if (vivo) setLeida(tanda); });
    return () => { vivo = false; };
  }, [etapa, tanda]);

  async function reactivar(d: DietaResumen) {
    setActivando(d.id);
    try {
      const res = await apiFetch(`/api/formulador/dietas/${d.id}/activar`, { method: "POST" });
      const cuerpo = await res.json().catch(() => null);
      if (!res.ok) throw new Error(cuerpo?.error ?? `No se pudo activar (HTTP ${res.status}).`);
      // Cruda, sin formatear: el estado guarda el `YYYY-MM-DD` que devolvió la ruta y la única traducción a
      // «5 de feb» se hace al pintar. Formatear acá dos veces imprimiría el día anterior.
      setEstado((e) => ({ ...e, error: null, descontaraDesde: cuerpo?.descontaraDesde ?? e.descontaraDesde }));
      setTanda((t) => t + 1);
      onActivada?.();
    } catch (e) {
      setEstado((prev) => ({ ...prev, error: e instanceof Error ? e.message : "No se pudo activar." }));
    } finally {
      setActivando(null);
    }
  }

  const dia = diaLegible(estado.descontaraDesde) ?? estado.descontaraDesde;

  return (
    <Card>
      <h2 className="text-lg font-semibold text-[var(--iw-semantic-text-primary)]">Tus mezclas de esta etapa</h2>
      {cargando ? (
        <div className="mt-3 grid gap-2">
          {[0, 1].map((i) => (
            <div key={i} className="h-16 animate-pulse rounded-[var(--iw-radius-control)] bg-[var(--iw-semantic-bg-subtle)]" />
          ))}
        </div>
      ) : estado.error ? (
        <p className="mt-2 text-sm text-[var(--iw-semantic-status-warning)]">{estado.error}</p>
      ) : estado.dietas.length === 0 ? (
        <p className="mt-2 text-sm text-[var(--iw-semantic-text-secondary)]">
          Aún no has guardado ninguna mezcla para esta etapa. Guarda la de arriba y queda acá con su día y su costo.
        </p>
      ) : (
        <>
          {dia && (
            <p className="mt-1 text-xs text-[var(--iw-semantic-text-secondary)]">
              La activada empieza a descontar desde {dia}.
            </p>
          )}
          <ul className="mt-3 space-y-2">
            {estado.dietas.map((d) => {
              // El rol que no lee finanzas recibe la fila sin el costo: «sin costo a la vista», no un $0 que se lea
              // como precio. La unidad sale de la especie de la propia fila: la lista puede mezclar gallinas y
              // conejos, y «g/ave/día» sobre una parvada de conejos es un dato falso, no un detalle de redacción.
              const costoAve = Number(d.costoAnimalDia);
              const gramos = Number(d.gramosPorAnimal);
              const bicho = isFeedingSpecies(d.especie) ? SPECIES_LABELS[d.especie].singular : "animal";
              const activa = d.estado === "activa";
              const activada = diaLegible(d.activatedAt);
              return (
                <li
                  key={d.id}
                  className="rounded-[var(--iw-radius-control)] border border-[var(--iw-semantic-border-default)] p-3"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-[var(--iw-semantic-text-primary)]">{d.nombre}</span>
                    <Badge color={activa ? "success" : "neutral"}>{activa ? "alimentando" : d.estado}</Badge>
                    <span className="text-xs text-[var(--iw-semantic-text-secondary)]">rev {entero(d.revision)}</span>
                    {!activa && (
                      <Button
                        variant="secondary"
                        className="ml-auto"
                        disabled={activando !== null}
                        onClick={() => void reactivar(d)}
                      >
                        {activando === d.id ? "Activando…" : "Activar"}
                      </Button>
                    )}
                  </div>
                  <p className="mt-1 text-sm text-[var(--iw-semantic-text-secondary)]">
                    {Number.isFinite(gramos) ? decimal(gramos) : "—"} g/{bicho}/día
                    {" · "}
                    {Number.isFinite(costoAve) ? `${moneda(costoAve)}/${bicho}/día` : "sin costo a la vista"}
                    {activada && <> · activada {activada}</>}
                  </p>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </Card>
  );
}
