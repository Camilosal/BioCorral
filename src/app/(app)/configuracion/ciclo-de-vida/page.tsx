"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowLeft, CalendarClock, CheckCircle2, Download, RotateCcw, ShieldAlert, ShieldCheck, Trash2 } from "lucide-react";
import { HeroBanner } from "@/components/HeroBanner";
import { apiFetch } from "@/lib/fetch";

type LifecycleState = "active" | "deletion_pending" | "purging" | "purged";

interface LifecycleSnapshot {
  state: LifecycleState;
  deletionRequestedAt: string | null;
  purgeAfter: string | null;
  purgeStartedAt: string | null;
  purgedAt: string | null;
  graceDays: number;
}

interface LifecycleResponse extends Partial<LifecycleSnapshot> {
  error?: string;
  code?: string;
}

function formatDate(value: string | null): string {
  if (!value) return "Fecha no disponible";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Fecha no disponible";
  return new Intl.DateTimeFormat("es-CO", { dateStyle: "long", timeStyle: "short" }).format(date);
}

function isLifecycleState(value: unknown): value is LifecycleState {
  return value === "active" || value === "deletion_pending" || value === "purging" || value === "purged";
}

const buttonClass = "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-5 py-3 text-base font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--iw-semantic-focus-ring)] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-55";

export default function FarmLifecyclePage() {
  const [snapshot, setSnapshot] = useState<LifecycleSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [accessDenied, setAccessDenied] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");
  const [password, setPassword] = useState("");
  const [deletionConfirmed, setDeletionConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const loadStatus = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setLoadError("");
    setAccessDenied(false);
    try {
      const response = await apiFetch("/api/farm/lifecycle");
      const payload = await response.json().catch(() => null) as LifecycleResponse | null;
      if (response.status === 403) {
        setAccessDenied(true);
        return;
      }
      if (!response.ok || !payload || !isLifecycleState(payload.state)) {
        throw new Error(payload?.error || "No se pudo consultar el estado de la granja.");
      }
      setSnapshot({
        state: payload.state,
        deletionRequestedAt: payload.deletionRequestedAt ?? null,
        purgeAfter: payload.purgeAfter ?? null,
        purgeStartedAt: payload.purgeStartedAt ?? null,
        purgedAt: payload.purgedAt ?? null,
        graceDays: payload.graceDays ?? 30,
      });
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "No se pudo consultar el estado de la granja.");
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void loadStatus(), 0);
    return () => window.clearTimeout(timer);
  }, [loadStatus]);

  async function submitAction(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!snapshot || submitting) return;
    if (snapshot.state === "active" && !deletionConfirmed) {
      setActionError("Confirma que entiendes el plazo y los efectos de la baja.");
      return;
    }
    setSubmitting(true);
    setActionError("");
    setNotice("");
    try {
      const action = snapshot.state === "active" ? "request_deletion" : "restore";
      const response = await apiFetch("/api/farm/lifecycle", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, password }),
      });
      const payload = await response.json().catch(() => null) as LifecycleResponse | null;
      if (!response.ok) throw new Error(payload?.error || "No se pudo completar la acción.");
      setPassword("");
      setDeletionConfirmed(false);
      setNotice(action === "request_deletion"
        ? "La baja quedó solicitada. Puedes restaurar la granja antes de la fecha indicada."
        : "La granja quedó restaurada. Revisa las conexiones externas y los cambios pendientes sin conexión.");
      await loadStatus(true);
    } catch (error) {
      setActionError(error instanceof Error
        ? error.message
        : "No se pudo completar la acción. Comprueba la conexión e inténtalo de nuevo.");
      await loadStatus(true);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <HeroBanner
        theme="guia"
        icon={<ShieldCheck className="h-5 w-5 text-[var(--iw-color-white)]" aria-hidden="true" />}
        title="Baja y restauración de la granja"
        description="Controla el cierre de la granja desde una sesión de propietario y conserva una ventana para cambiar de decisión."
        actions={
          <Link href="/configuracion" className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-white/50 px-4 py-2 text-base font-semibold text-white underline-offset-4 hover:bg-white/10 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--iw-color-forest-dark)]">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Configuración
          </Link>
        }
      />

      {loading ? (
        <div className="rounded-2xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-color-white)] p-6 text-base text-[var(--iw-color-muted)]" role="status">
          Consultando el estado de la granja…
        </div>
      ) : accessDenied ? (
        <section className="rounded-2xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-color-white)] p-6 sm:p-8" aria-labelledby="owner-only-title">
          <h2 id="owner-only-title" className="text-xl font-semibold text-[var(--iw-color-graphite)]">Solo el propietario puede ver este apartado</h2>
          <p className="mt-2 max-w-2xl text-base leading-relaxed text-[var(--iw-color-muted)]">Pide al propietario de la granja que consulte la baja, la restauración o la fecha límite.</p>
        </section>
      ) : loadError ? (
        <section className="rounded-2xl border border-[var(--iw-color-danger)] bg-[var(--iw-color-white)] p-6" aria-labelledby="lifecycle-error-title">
          <h2 id="lifecycle-error-title" className="text-lg font-semibold text-[var(--iw-color-graphite)]">No pudimos cargar el estado</h2>
          <p className="mt-2 text-base text-[var(--iw-color-muted)]">{loadError}</p>
          <button type="button" onClick={() => void loadStatus()} className={buttonClass + " mt-4 bg-[var(--iw-color-forest)] text-[var(--iw-color-white)] hover:bg-[var(--iw-color-forest-dark)]"}>Volver a consultar</button>
        </section>
      ) : snapshot ? (
        <div className="space-y-5" aria-live="polite">
          {notice && (
            <p role="status" className="flex items-start gap-3 rounded-xl border border-[var(--iw-color-success)] bg-[var(--iw-color-sage)] p-4 text-base text-[var(--iw-color-graphite)]">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[var(--iw-color-success)]" aria-hidden="true" />
              <span>{notice}</span>
            </p>
          )}

          {snapshot.state === "active" && (
            <>
              <section className="rounded-2xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-color-white)] p-5 sm:p-7">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="mt-1 h-6 w-6 shrink-0 text-[var(--iw-color-success)]" aria-hidden="true" />
                  <div>
                    <p className="text-sm font-semibold uppercase tracking-wide text-[var(--iw-color-muted)]">Estado actual</p>
                    <h2 className="mt-1 text-2xl font-semibold text-[var(--iw-color-graphite)]">Granja activa</h2>
                    <p className="mt-2 max-w-3xl text-base leading-relaxed text-[var(--iw-color-muted)]">La operación continúa normalmente. Antes de solicitar la baja, descarga una copia de la información que quieras conservar.</p>
                    <Link href="/exportar" className="mt-4 inline-flex min-h-12 items-center gap-2 rounded-xl border border-[var(--iw-semantic-border-strong)] px-4 py-2 text-base font-semibold text-[var(--iw-color-forest)] underline-offset-4 hover:bg-[var(--iw-color-sage)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--iw-semantic-focus-ring)] focus-visible:ring-offset-2">
                      <Download className="h-5 w-5" aria-hidden="true" />Exportar información
                    </Link>
                  </div>
                </div>
              </section>

              <section className="rounded-2xl border border-[var(--iw-color-danger)] bg-[var(--iw-color-white)] p-5 sm:p-7" aria-labelledby="request-deletion-title">
                <div className="flex items-start gap-3">
                  <Trash2 className="mt-1 h-6 w-6 shrink-0 text-[var(--iw-color-danger)]" aria-hidden="true" />
                  <div>
                    <h2 id="request-deletion-title" className="text-xl font-semibold text-[var(--iw-color-graphite)]">Solicitar la baja</h2>
                    <p className="mt-2 max-w-3xl text-base leading-relaxed text-[var(--iw-color-muted)]">La solicitud abre un plazo de {snapshot.graceDays} días. Durante ese tiempo podrás restaurar esta misma granja. Se bloquean nuevas operaciones y se revocan los tokens y secretos de integración. Al terminar el plazo se habilita el proceso de eliminación de sus datos.</p>
                    <p className="mt-2 max-w-3xl text-base leading-relaxed text-[var(--iw-color-muted)]">Las integraciones deberán conectarse de nuevo después de restaurar. Los cambios que quedaron guardados sin conexión antes de la baja requieren revisión; no se aplican automáticamente.</p>
                  </div>
                </div>
                <form onSubmit={submitAction} className="mt-6 max-w-2xl space-y-4">
                  {actionError && <p role="alert" className="rounded-lg border border-[var(--iw-color-danger)] bg-[var(--iw-color-white)] p-3 text-base text-[var(--iw-color-danger)]">{actionError}</p>}
                  <div>
                    <label htmlFor="lifecycle-password" className="mb-1.5 block text-base font-medium text-[var(--iw-color-graphite)]">Contraseña actual del propietario</label>
                    <input id="lifecycle-password" type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} className="min-h-12 w-full rounded-xl border border-[var(--iw-semantic-border-input)] px-4 py-3 text-base text-[var(--iw-color-graphite)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--iw-semantic-focus-ring)]" />
                  </div>
                  <label htmlFor="confirm-deletion" className="flex min-h-12 cursor-pointer items-start gap-3 rounded-xl border border-[var(--iw-semantic-border-default)] p-3 text-base leading-relaxed text-[var(--iw-color-graphite)]">
                    <input id="confirm-deletion" type="checkbox" checked={deletionConfirmed} onChange={(event) => setDeletionConfirmed(event.target.checked)} className="mt-1 h-5 w-5 shrink-0 accent-[var(--iw-color-forest)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--iw-semantic-focus-ring)]" />
                    <span>Entiendo que la operación se bloqueará, que debo restaurar antes de la fecha límite y que después comenzará la eliminación de datos.</span>
                  </label>
                  <button type="submit" disabled={submitting || !password || !deletionConfirmed} className={buttonClass + " bg-[var(--iw-color-danger)] text-[var(--iw-color-white)] hover:brightness-90"}>{submitting ? "Enviando solicitud…" : "Solicitar baja de la granja"}</button>
                </form>
              </section>
            </>
          )}

          {snapshot.state === "deletion_pending" && (
            <>
              <section className="rounded-2xl border border-[var(--iw-color-warning)] bg-[var(--iw-color-white)] p-5 sm:p-7">
                <div className="flex items-start gap-3">
                  <CalendarClock className="mt-1 h-6 w-6 shrink-0 text-[var(--iw-color-warning)]" aria-hidden="true" />
                  <div>
                    <p className="text-sm font-semibold uppercase tracking-wide text-[var(--iw-color-warning)]">Baja solicitada</p>
                    <h2 className="mt-1 text-2xl font-semibold text-[var(--iw-color-graphite)]">Puedes restaurar durante el plazo de gracia</h2>
                    <p className="mt-2 text-base leading-relaxed text-[var(--iw-color-muted)]">Fecha límite para restaurar: <strong className="text-[var(--iw-color-graphite)]">{formatDate(snapshot.purgeAfter)}</strong>.</p>
                    <p className="mt-2 max-w-3xl text-base leading-relaxed text-[var(--iw-color-muted)]">La información se conserva durante este plazo y puedes exportarla. Las operaciones normales están pausadas mientras la granja esté pendiente de baja.</p>
                    <Link href="/exportar" className="mt-4 inline-flex min-h-12 items-center gap-2 rounded-xl border border-[var(--iw-semantic-border-strong)] px-4 py-2 text-base font-semibold text-[var(--iw-color-forest)] underline-offset-4 hover:bg-[var(--iw-color-sage)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--iw-semantic-focus-ring)] focus-visible:ring-offset-2">
                      <Download className="h-5 w-5" aria-hidden="true" />Exportar información
                    </Link>
                  </div>
                </div>
              </section>

              <section className="rounded-2xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-color-white)] p-5 sm:p-7" aria-labelledby="restore-farm-title">
                <div className="flex items-start gap-3">
                  <RotateCcw className="mt-1 h-6 w-6 shrink-0 text-[var(--iw-color-forest)]" aria-hidden="true" />
                  <div>
                    <h2 id="restore-farm-title" className="text-xl font-semibold text-[var(--iw-color-graphite)]">Restaurar la granja</h2>
                    <p className="mt-2 max-w-3xl text-base leading-relaxed text-[var(--iw-color-muted)]">Se conserva el identificador de esta granja y vuelven a habilitarse sus operaciones. Por seguridad, conecta otra vez las integraciones y revisa los cambios que quedaron sin sincronizar; la cola anterior no se reproducirá automáticamente.</p>
                  </div>
                </div>
                <form onSubmit={submitAction} className="mt-6 max-w-2xl space-y-4">
                  {actionError && <p role="alert" className="rounded-lg border border-[var(--iw-color-danger)] p-3 text-base text-[var(--iw-color-danger)]">{actionError}</p>}
                  <div>
                    <label htmlFor="lifecycle-password" className="mb-1.5 block text-base font-medium text-[var(--iw-color-graphite)]">Contraseña actual del propietario</label>
                    <input id="lifecycle-password" type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} className="min-h-12 w-full rounded-xl border border-[var(--iw-semantic-border-input)] px-4 py-3 text-base text-[var(--iw-color-graphite)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--iw-semantic-focus-ring)]" />
                  </div>
                  <button type="submit" disabled={submitting || !password} className={buttonClass + " bg-[var(--iw-color-forest)] text-[var(--iw-color-white)] hover:bg-[var(--iw-color-forest-dark)]"}>{submitting ? "Restaurando granja…" : "Restaurar granja"}</button>
                </form>
              </section>
            </>
          )}

          {(snapshot.state === "purging" || snapshot.state === "purged") && (
            <section className="rounded-2xl border border-[var(--iw-color-danger)] bg-[var(--iw-color-white)] p-5 sm:p-7" aria-labelledby="lifecycle-terminal-title">
              <div className="flex items-start gap-3">
                <ShieldAlert className="mt-1 h-6 w-6 shrink-0 text-[var(--iw-color-danger)]" aria-hidden="true" />
                <div>
                  <p className="text-sm font-semibold uppercase tracking-wide text-[var(--iw-color-danger)]">{snapshot.state === "purging" ? "Eliminación en curso" : "Granja eliminada"}</p>
                  <h2 id="lifecycle-terminal-title" className="mt-1 text-2xl font-semibold text-[var(--iw-color-graphite)]">{snapshot.state === "purging" ? "La restauración ya no está disponible" : "La información operativa fue eliminada"}</h2>
                  <p className="mt-2 max-w-3xl text-base leading-relaxed text-[var(--iw-color-muted)]">
                    {snapshot.state === "purging"
                      ? "La solicitud superó el plazo de " + snapshot.graceDays + " días y el proceso de eliminación comenzó."
                      : "La granja superó el plazo de " + snapshot.graceDays + " días y ya no se puede restaurar."}
                  </p>
                  {snapshot.state === "purging" && snapshot.purgeStartedAt && <p className="mt-2 text-base text-[var(--iw-color-muted)]">Proceso iniciado: {formatDate(snapshot.purgeStartedAt)}.</p>}
                  {snapshot.state === "purged" && snapshot.purgedAt && <p className="mt-2 text-base text-[var(--iw-color-muted)]">Eliminación completada: {formatDate(snapshot.purgedAt)}.</p>}
                </div>
              </div>
            </section>
          )}
        </div>
      ) : null}
    </div>
  );
}
