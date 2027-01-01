"use client";

/**
 * «Guardar mi mezcla» en la calculadora pública.
 *
 * El visitante que llega sin cuenta hace un cálculo de dos minutos y se va con la pantalla cerrada: la mezcla se
 * pierde. Este botón la deja en un enlace. No promises lo que no puede cumplir — sin granja no hay inventario que
 * descontar ni programa de etapa que activar—, así que lo que entrega es una dirección que reabre la app con la
 * misma mezcla escrita en el formulario.
 *
 * El token solo viene en la respuesta del POST: el servidor guarda su digesto, no el token. Por eso el enlace se
 * muestra una vez y la pantalla insiste en copiarlo; si se recarga, no hay forma de volver a sacarlo.
 */
import { useState } from "react";
import { ENFOQUE } from "@/components/racion/Campo";

const BOTON = `inline-flex min-h-[var(--iw-size-touch-min)] items-center justify-center rounded-[var(--iw-radius-control)] px-4 text-sm font-bold ${ENFOQUE}`;
const LLENO = `${BOTON} bg-[var(--iw-semantic-action-primary)] text-[var(--iw-semantic-action-primary-text)] hover:bg-[var(--iw-semantic-action-primary-hover)] disabled:bg-[var(--iw-semantic-bg-subtle)] disabled:text-[var(--iw-semantic-text-secondary)]`;
const contorneado = `${BOTON} border-2 border-[var(--iw-semantic-action-primary)] bg-[var(--iw-semantic-bg-surface)] text-[var(--iw-semantic-action-primary)] hover:bg-[var(--iw-semantic-bg-feature)]`;

export default function GuardarBorrador({ consulta }: { consulta: string | null }) {
  const [enlace, setEnlace] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [copiado, setCopiado] = useState(false);

  async function guardar() {
    if (!consulta || enviando) return;
    setEnviando(true);
    setError(null);
    try {
      const res = await fetch("/api/public/racion/guardar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        // Sin nombre: el visitante aún no tiene ninguna mezcla que nombrar, y el formulario lo pide en la app.
        body: JSON.stringify({ consulta }),
      });
      const j = await res.json().catch(() => null);
      if (!res.ok || typeof j?.enlace !== "string") {
        throw new Error(j?.error ?? "No pudimos guardar tu mezcla. Inténtalo de nuevo.");
      }
      setEnlace(`${window.location.origin}${j.enlace}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No pudimos guardar tu mezcla. Inténtalo de nuevo.");
    } finally {
      setEnviando(false);
    }
  }

  async function copiar() {
    if (!enlace) return;
    try {
      await navigator.clipboard.writeText(enlace);
      setCopiado(true);
    } catch {
      // Sin permiso de portapapeles (http, Firefox viejo) el campo sigue seleccionable de un toque.
      setError("Tu navegador no copia solo: selecciona el enlace y cópialo a mano.");
    }
  }

  return (
    <section
      aria-label="Guardar la mezcla"
      className="mt-4 rounded-[var(--iw-radius-card)] border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] p-4"
    >
      {enlace ? (
        <>
          <h3 className="font-display text-lg font-bold text-[var(--iw-semantic-text-primary)]">
            Tu enlace, que se muestra una sola vez
          </h3>
          <p className="mt-1 text-sm text-[var(--iw-semantic-text-secondary)]">
            Guárdalo en tus notas o mándatelo por WhatsApp. Sigue sirviendo 90 días y abre la app con esta misma
            mezcla escrita en el formulario; allí la comparas con tus sacos y la guardas para tu etapa.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <input
              aria-label="Enlace de tu mezcla"
              className={`min-w-0 flex-1 basis-64 rounded-[var(--iw-radius-control)] border border-[var(--iw-semantic-border-strong)] bg-[var(--iw-semantic-bg-subtle)] px-3 py-2 font-mono text-sm text-[var(--iw-semantic-text-primary)] ${ENFOQUE}`}
              readOnly
              value={enlace}
              onFocus={(e) => e.currentTarget.select()}
            />
            <button type="button" className={contorneado} onClick={() => void copiar()}>
              {copiado ? "Copiado" : "Copiar"}
            </button>
          </div>
        </>
      ) : (
        <>
          <h3 className="font-display text-lg font-bold text-[var(--iw-semantic-text-primary)]">
            ¿Te sirve esta mezcla? Guárdate el enlace
          </h3>
          <p className="mt-1 text-sm text-[var(--iw-semantic-text-secondary)]">
            No pedimos correo ni cuenta: el enlace es la mezcla. Dura 90 días.
          </p>
          <button type="button" className={`${LLENO} mt-3`} onClick={() => void guardar()} disabled={!consulta || enviando}>
            {enviando ? "Guardando…" : "Guardar mi mezcla"}
          </button>
          {!consulta && (
            <p className="mt-2 text-sm text-[var(--iw-semantic-text-secondary)]">
              Cuando el panel de arriba muestre la mezcla, este botón se prende.
            </p>
          )}
        </>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm font-semibold text-[var(--iw-semantic-status-danger)]">{error}</p>
      )}
    </section>
  );
}
