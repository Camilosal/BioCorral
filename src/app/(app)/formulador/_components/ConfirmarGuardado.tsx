"use client";

/**
 * La confirmación de «Guardar y activar».
 *
 * Activar no es guardar un borrador: reemplaza el programa de la etapa, así que lo que el productor está firmando
 * son tres consecuencias que no se ven en el plato. Decirlas antes del clic es el trabajo de esta ventana —un
 * `confirm()` nativo no cabría— y nombrar el día importa porque el descuento no arranca «hoy» sino del último día
 * registrado, que puede ser ayer o hace cuatro días.
 *
 * Va en `<dialog>` (el patrón de `OpcionesModal`): el encuadre de foco, el bloqueo de la página y Esc los hace el
 * navegador, y el botón se destraba hasta escribir el nombre porque una mezcla sin nombre no se encuentra mañana.
 */
import { useEffect, useId, useRef } from "react";
import { Button, Input } from "@/components/ui";

export default function ConfirmarGuardado({
  abierto, nombre, descuento, cargando, onNombre, onCerrar, onConfirmar,
}: {
  abierto: boolean;
  nombre: string;
  /** El día que devolvió el GET, ya formateado. `null` cuando la pantalla aún no lo sabe. */
  descuento: string | null;
  cargando: boolean;
  onNombre: (valor: string) => void;
  onCerrar: () => void;
  onConfirmar: () => void;
}) {
  const caja = useRef<HTMLDialogElement>(null);
  const titulo = useId();
  const listo = nombre.trim().length > 0;

  // Mostrar/ocultar un `<dialog>` es imperativo, no estado de render: `open` como propiedad no agenda ni Esc.
  useEffect(() => {
    const el = caja.current;
    if (!el) return;
    if (abierto && !el.open) el.showModal();
    if (!abierto && el.open) el.close();
  }, [abierto]);

  return (
    <dialog
      ref={caja}
      {...({ closedby: "any" } as Record<string, string>)}
      onClose={onCerrar}
      aria-labelledby={titulo}
      className={[
        "m-auto w-[min(94vw,560px)] p-5",
        "rounded-[var(--iw-radius-card)] border border-[var(--iw-semantic-border-default)]",
        "bg-[var(--iw-semantic-bg-surface)] text-[var(--iw-semantic-text-primary)]",
        "backdrop:bg-[var(--iw-color-ink-strong)]/60",
      ].join(" ")}
    >
      <h2 id={titulo} className="font-display text-xl font-bold">
        Guardar y activar «{nombre.trim() || "esta mezcla"}»
      </h2>
      <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm leading-snug text-[var(--iw-semantic-text-secondary)]">
        <li>
          Reemplaza el programa de la etapa: come esta mezcla <b className="text-[var(--iw-semantic-text-primary)]">
            todos los lotes de esa etapa</b>, no solo el que tienes seleccionado.
        </li>
        <li>
          Descuenta el inventario desde <b className="text-[var(--iw-semantic-text-primary)]">{descuento ?? "el último día registrado"}</b>{" "}
          y, si en la bodega no alcanza, el saldo <b className="text-[var(--iw-semantic-text-primary)]">puede quedar en negativo</b>:
          aparece como deuda que hay que cubrir, no como un error que se deshace solo.
        </li>
        <li>
          Los días que ya tienen <b className="text-[var(--iw-semantic-text-primary)]">consumo manual</b> registrado no se repiten ni se
          sobreescriben: la mezcla nueva cubre desde el primer día libre.
        </li>
      </ul>

      <Input
        className="mt-4"
        label="Nombre de la mezcla"
        help="Como la vas a buscar dentro de un mes: «postura marzo con maíz propio»."
        value={nombre}
        maxLength={120}
        disabled={cargando}
        onChange={(e) => onNombre(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && listo && !cargando) onConfirmar();
        }}
      />

      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <Button variant="ghost" onClick={onCerrar} disabled={cargando}>Cancelar</Button>
        <Button onClick={onConfirmar} disabled={cargando || nombre.trim().length === 0}>
          {cargando ? "Guardando…" : "Guardar y activar"}
        </Button>
      </div>
    </dialog>
  );
}
