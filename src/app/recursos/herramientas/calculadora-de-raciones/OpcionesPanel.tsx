"use client";
// OpcionesPanel.tsx — las dos capas de respuesta a lo que no entró (spec §3 y §4).
export function SugerenciasPanel(props: {
  noEntraron: Array<{ nombre: string; motivo: string }>;
  sugerencias: Array<{ id: string; nombre: string; motivo: string }>;
  onAgregar: (id: string) => void;
}) {
  const { noEntraron, sugerencias, onAgregar } = props;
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
          <button type="button" onClick={() => onAgregar(s.id)} className="min-h-[48px] rounded-[var(--iw-radius-card)] border px-4">
            Agregar y recalcular
          </button>
        </div>
      ))}
    </section>
  );
}

export function OpcionesPanel(props: {
  opciones: Array<{
    clave: string; titulo: string; motivo: string;
    mezcla: Array<{ nombre: string; participacionTalCualPct: number; gramosPorAnimalDia: number; deLaFinca: boolean }> | null;
    costo: { bulto40: number; animalDia: number } | null;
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
