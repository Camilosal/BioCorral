"use client";
// OpcionesPanel.tsx — las dos capas de respuesta a lo que no entró (spec §3 y §4).
import { remediosProbados } from "@/lib/feeding/remedios";

export function SugerenciasPanel(props: {
  noEntraron: Array<{ nombre: string; motivo: string }>;
  sugerencias: Array<{ id: string; nombre: string; motivo: string }>;
  onRemedio?: (id: string, accion: "a_veces" | "quitar") => void;
}) {
  const { noEntraron, sugerencias, onRemedio } = props;
  if (noEntraron.length === 0 && sugerencias.length === 0) return null;
  return (
    <section aria-label="Lo que no entró y qué le falta" className="space-y-3">
      {noEntraron.length > 0 ? (
        <ul>
          {noEntraron.map((n) => (
            <li key={n.nombre}>
              <strong>{n.nombre}</strong>: {n.motivo}
            </li>
          ))}
        </ul>
      ) : null}
      {sugerencias.map((s) => (
        <div key={s.id}>
          <p><strong>{s.nombre}</strong>: {s.motivo}</p>
          {/* Solo el botón que el motor ya probó: la promesa vive en el motivo, el atajo acá. */}
          {remediosProbados(s.motivo).map((accion) => (
            <button
              key={accion}
              type="button"
              onClick={() => onRemedio?.(s.id, accion)}
              className="mt-1 min-h-[48px] rounded-[var(--iw-radius-card)] border border-[var(--iw-semantic-border-default)] px-3 text-sm"
            >
              {accion === "a_veces" ? "Marcar como «a veces»" : "Quitar de mi lista"}
            </button>
          ))}
        </div>
      ))}
    </section>
  );
}

export function OpcionesPanel(props: {
  opciones: Array<{
    clave: string; titulo: string; motivo: string;
    mezcla: Array<{ nombre: string; participacionTalCualPct: number; gramosPorAnimalDia: number; deLaFinca: boolean }> | null;
    costo: { kilo: number; animalDia: number } | null;
  }>;
  onPedir: () => void;
}) {
  return (
    <section aria-label="Otras mezclas posibles" className="space-y-3">
      <button type="button" onClick={props.onPedir} className="min-h-[48px] rounded-[var(--iw-radius-card)] border px-4">
        Ver opciones
      </button>
      {props.opciones.map((o) => (
        <div key={`${o.clave}-${o.titulo}`}>
          <h3>{o.titulo}</h3>
          <p>{o.motivo}</p>
          {o.mezcla ? (
            <ul>
              {o.mezcla.map((l) => (
                <li key={l.nombre}>{l.nombre}: {l.participacionTalCualPct}%</li>
              ))}
            </ul>
          ) : null}
        </div>
      ))}
    </section>
  );
}
