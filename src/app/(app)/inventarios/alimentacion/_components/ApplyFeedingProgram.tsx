"use client";

/**
 * Aplicar el programa de alimentación y, al lado, de qué mezcla salió.
 *
 * El botón ya existía; lo que faltaba era el origen. Cuando el programa de la etapa lo escribió el formulador,
 * este registro es la consecuencia de una decisión tomada en otra pantalla, y sin decir cuál el productor que
 * mira la bodega no sabe si está aplicando la mezcla nueva o la de la semana pasada. La nota nombra la mezcla y
 * su revisión, y «Deshacer» reactiva la mezcla reemplazada más reciente de esa etapa.
 *
 * Deshacer no es retroceder el reloj: lo ya materializado queda registrado, porque borrar consumos sería borrar
 * alimento que efectivamente se sirvió. Se revierte el programa, no el historial.
 */
import { useEffect, useState } from "react";
import { NUTRITION_STAGES } from "@/lib/configuration/nutrition-master";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui";
import { apiFetch } from "@/lib/fetch";
import type { DietaResumen } from "@/lib/feeding/saved-diets";

/**
 * `gallina_postura` no le sirve a nadie en pantalla: la etapa se dice con su etiqueta, y si la lista maestra no
 * la conoce se muestra la llave antes que inventarse un nombre.
 */
function etapaLegible(stageKey: string): string {
  return NUTRITION_STAGES.find((s) => s.stageKey === stageKey)?.stageLabel ?? stageKey;
}

/** La anterior de una etapa: la reemplazada de mayor revisión, que es la que estaba sirviendo antes de esta. */
function anteriorDe(dietas: DietaResumen[], d: DietaResumen): DietaResumen | null {
  return dietas
    .filter((x) => x.stageKey === d.stageKey && x.estado === "reemplazada")
    .sort((a, b) => b.revision - a.revision)[0] ?? null;
}

export function ApplyFeedingProgram() {
  const router = useRouter();
  const [working, setWorking] = useState(false);
  const [message, setMessage] = useState("");
  const [dietas, setDietas] = useState<DietaResumen[] | null>(null);
  const [deshaciendo, setDeshaciendo] = useState<string | null>(null);
  // Sube tras aplicar y tras deshacer: la nota tiene que decir la mezcla que quedó activa, no la que estaba.
  const [recarga, setRecarga] = useState(0);

  // Se lee una vez al montar y tras cada acción. Si la lista no viene (el rol no tiene `inventory:read`, o la
  // ruta falló) la nota simplemente no se pinta: un origen inventado engaña más que un origen ausente.
  useEffect(() => {
    let vivo = true;
    apiFetch("/api/formulador/dietas")
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { dietas?: DietaResumen[] } | null) => {
        if (vivo) setDietas(j?.dietas ?? null);
      })
      .catch(() => {});
    return () => { vivo = false; };
  }, [recarga]);

  const activas = dietas?.filter((d) => d.estado === "activa") ?? [];

  async function deshacer(d: DietaResumen) {
    const anterior = anteriorDe(dietas ?? [], d);
    if (!anterior) return;
    setDeshaciendo(d.id);
    setMessage("");
    try {
      const res = await apiFetch(`/api/formulador/dietas/${anterior.id}/activar`, { method: "POST" });
      const cuerpo = await res.json().catch(() => null);
      if (!res.ok) {
        setMessage(cuerpo?.error ?? "No se pudo volver a la mezcla anterior.");
        return;
      }
      setMessage(`El programa de ${etapaLegible(d.stageKey)} vuelve a ser «${anterior.nombre}». ` +
        `Esto no borra los consumos ya registrados.`);
      router.refresh();
      setRecarga((n) => n + 1);
    } catch {
      setMessage("No se recibió confirmación: la mezcla sigue siendo la misma.");
    } finally {
      setDeshaciendo(null);
    }
  }

  async function applyProgram() {
    setWorking(true);
    setMessage("");
    try {
      const response = await apiFetch("/api/produccion/alimentacion/programa/ejecutar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      const result = await response.json();
      if (!response.ok) {
        setMessage(result.error || "No se pudo aplicar el programa.");
        return;
      }
      const skipped = result.skippedItems?.length ?? 0;
      setMessage(`Consumos registrados: ${result.movementsCreated}. Procesado hasta ${result.throughDate}.` +
        (skipped ? ` Se omitieron ${skipped} alimentos sin conversión a masa.` : ""));
      router.refresh();
      setRecarga((n) => n + 1);
    } catch {
      setMessage("No se recibió confirmación. Puedes volver a aplicar el programa.");
    } finally {
      setWorking(false);
    }
  }

  return (
    <div className="mb-4">
      <Button onClick={applyProgram} disabled={working} variant="secondary">
        {working ? "Aplicando programa…" : "Aplicar consumos del programa"}
      </Button>
      {message && <p role="status" className="mt-2 text-sm text-slate-700">{message}</p>}

      {dietas !== null && activas.length === 0 && (
        <p className="mt-2 text-sm text-slate-600">
          El programa que se va a aplicar no viene de una mezcla guardada: se escribió a mano en{" "}
          <Link href="/produccion?tab=alimentacion" className="font-semibold underline">Producción › Alimentación</Link>.
        </p>
      )}

      {activas.map((d) => {
        const anterior = anteriorDe(dietas ?? [], d);
        return (
          <div key={d.id} className="mt-2 flex flex-wrap items-center gap-2 text-sm text-slate-700">
            <span>
              {etapaLegible(d.stageKey)}: el programa viene de la mezcla «{d.nombre}» · rev {d.revision}
            </span>
            {anterior ? (
              <Button
                variant="ghost"
                className="h-auto px-2 py-0 text-sm underline"
                disabled={deshaciendo !== null}
                onClick={() => void deshacer(d)}
              >
                {deshaciendo === d.id ? "Deshaciendo…" : `Deshacer (${anterior.nombre})`}
              </Button>
            ) : (
              <Link href="/produccion?tab=alimentacion" className="font-semibold underline">
                No hay mezcla anterior en esta etapa: ajustar el programa a mano
              </Link>
            )}
          </div>
        );
      })}
    </div>
  );
}
