"use client";

import Link from "next/link";
import { Badge, Button } from "@/components/ui";
import { useEffect, useState } from "react";
import { canAccessAppRoute, canPerformAction } from "@/lib/rbac";
import { apiFetch } from "@/lib/fetch";
import { useActiveFarmMeta } from "@/lib/active-farm-client";
import { loadPrivateEncryptedRecord, savePrivateEncryptedRecord } from "@/lib/offline/db";
import { syncManager, SYNC_COMPLETED_EVENT } from "@/lib/offline/syncManager";
import { openQuickCapture, QUICK_CAPTURE_SAVED_EVENT } from "@/lib/quick-capture-events";
import { FARM_PURPOSE_CATALOG, type FarmPurposeKey } from "@/lib/onboarding";

import type { AdoptionPurposeProgress } from "@/lib/adoption-progress";
import { todayColombiaIso } from "@/lib/date-validation";
import { resolveFarmJourneyNextStep } from "@/lib/farm-journey-next-step";

type PausedStep = { stepKey: string; until: number };
type ProgressState = { key: string; entries: AdoptionPurposeProgress[] | null };

export default function FarmJourneyCard({ purposes, primaryPurpose, species, role, onSavePurpose, onNavigate }: {
  purposes: FarmPurposeKey[]; primaryPurpose: FarmPurposeKey | null | undefined; species: string[]; role: string | null;
  onNavigate: () => void;
  onSavePurpose: (purposes: FarmPurposeKey[], primary: FarmPurposeKey | null) => Promise<unknown>;
}) {
  const actor = useActiveFarmMeta();
  const actorKey = actor?.userId ? `${actor.id}:${actor.userId}:${actor.lifecycleEpoch}` : null;
  const [draft, setDraft] = useState<{ purposes: FarmPurposeKey[]; primary: FarmPurposeKey | null }>();
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const progressKey = actorKey ? `${actorKey}:${purposes.join("|")}:${primaryPurpose ?? ""}` : null;
  const [pending, setPending] = useState(0);
  const [snooze, setSnooze] = useState<{ actorKey: string; value: PausedStep } | null>(null);
  const [progress, setProgress] = useState<ProgressState | null>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!actorKey || !progressKey) return;
    let request: AbortController | null = null;
    const load = () => {
      request?.abort();
      const controller = new AbortController();
      request = controller;
      void apiFetch("/api/analisis/kpis-adopcion", { cache: "no-store", signal: controller.signal })
        .then(async (response) => response.ok ? await response.json() : null)
        .then((body) => {
          if (controller.signal.aborted) return;
          setNow(Date.now());
          setProgress({
            key: progressKey,
            entries: Array.isArray(body?.adoptionProgress) ? body.adoptionProgress : null,
          });
        }).catch(() => {
          if (!controller.signal.aborted) setProgress({ key: progressKey, entries: null });
        });
    };
    let active = true;
    load();
    void loadPrivateEncryptedRecord<PausedStep>("followup-snoozed-until").then((value) => {
      if (active && value?.stepKey) setSnooze({ actorKey, value });
    }).catch(() => undefined);
    const unsubscribe = syncManager.subscribe((status) => setPending(status.pendingCount || 0));
    window.addEventListener("online", load);
    window.addEventListener(SYNC_COMPLETED_EVENT, load);
    window.addEventListener(QUICK_CAPTURE_SAVED_EVENT, load);
    return () => {
      active = false;
      request?.abort();
      unsubscribe();
      window.removeEventListener("online", load);
      window.removeEventListener(SYNC_COMPLETED_EVENT, load);
      window.removeEventListener(QUICK_CAPTURE_SAVED_EVENT, load);
    };
  }, [actorKey, progressKey]);

  const selected = primaryPurpose && purposes.includes(primaryPurpose) ? primaryPurpose : purposes[0];
  const currentProgress = progress?.key === progressKey ? progress : null;
  const entries = currentProgress?.entries ?? [];
  const candidate = currentProgress?.entries
    ? resolveFarmJourneyNextStep({ purposes, primaryPurpose, species, entries, today: todayColombiaIso(new Date(now)) })
    : null;
  const permitted = candidate && (candidate.href ? canAccessAppRoute(role, candidate.href) :
    canPerformAction(role, candidate.capture === "venta" ? "sales:write" : "production:write"));
  const paused = snooze?.actorKey === actorKey && snooze.value.stepKey === candidate?.key && snooze.value.until > now;
  const next = permitted && !paused && pending === 0 ? candidate : null;
  return (
    <div className="space-y-5">
      {!selected && <p className="text-sm">Gina te acompaña desde lo que quieres lograr hasta el primer resultado en tu granja.</p>}
      {purposes.length > 0 && (
        <ul aria-label="Mis propósitos" className="grid gap-2 sm:grid-cols-2">
          {purposes.map((purpose) => {
            const status = entries.find((entry) => entry.purpose === purpose)?.status;
            return <li key={purpose} className="flex flex-col items-start gap-1.5 rounded-xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-subtle)] p-3 text-sm">
              <span className="font-semibold">{FARM_PURPOSE_CATALOG.find((item) => item.key === purpose)?.label}</span>
              {purpose === selected && <Badge>Propósito principal</Badge>}
              {status === "activated" && <span className="text-xs">Actividad repetida</span>}
              {status === "first_value" && <span className="text-xs">Primer registro confirmado</span>}
            </li>;
          })}
        </ul>
      )}
      {purposes.length === 0 && entries.some((entry) => entry.status !== "waiting") && <p className="text-sm">Ya tienes actividad confirmada.</p>}
      {pending > 0 && <p role="status" className="text-sm">Tienes registros pendientes. Su avance aparecerá cuando se confirmen.</p>}
      {selected && pending === 0 && !currentProgress && <p role="status" className="text-sm">Consultando tu avance…</p>}
      {selected && pending === 0 && currentProgress && !currentProgress.entries && (
        <p role="status" className="text-sm">No pudimos consultar tu avance. Vuelve a abrir el plan cuando tengas conexión.</p>
      )}
      {next && <section className="space-y-3 rounded-xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-feature)] p-4" aria-label="Siguiente paso">
        <div>
          <h3 className="font-semibold">Siguiente paso</h3>
          {next.purpose !== selected && <p className="text-xs text-[var(--iw-semantic-text-secondary)]">
            {FARM_PURPOSE_CATALOG.find((item) => item.key === next.purpose)?.label}
          </p>}
        </div>
        <p className="text-sm">{next.description}</p>
        <div className="flex flex-wrap items-center gap-2">
          {next.href ? <Link onClick={onNavigate} className="inline-flex min-h-12 items-center rounded-lg bg-[var(--iw-semantic-action-primary)] px-4 font-semibold text-[var(--iw-semantic-action-primary-text)]" href={next.href}>{next.label}</Link>
            : <Button type="button" touchSize="field" onClick={() => {
              if (!next.capture) return;
              onNavigate();
              openQuickCapture({ mode: next.capture });
            }}>{next.label}</Button>}
          {actorKey && <Button type="button" variant="ghost" onClick={() => {
            const value = { stepKey: next.key, until: Date.now() + 7 * 24 * 60 * 60 * 1000 };
            setSnooze({ actorKey, value });
            void savePrivateEncryptedRecord("followup-snoozed-until", value).catch(() => undefined);
          }}>Sugerirme después</Button>}
        </div>
      </section>}
      {draft ? <form className="space-y-4 border-t border-[var(--iw-semantic-border-default)] pt-4" onSubmit={(event) => {
        event.preventDefault();
        setMessage("");
        setSaving(true);
        void onSavePurpose(draft.purposes, draft.primary).then(() => setDraft(undefined))
          .catch((error) => setMessage(error instanceof Error ? error.message : "Vuelve a intentar con conexión."))
          .finally(() => setSaving(false));
      }}>
        <fieldset disabled={saving} className="grid gap-2 sm:grid-cols-2">
          <legend className="font-semibold">¿Qué quieres lograr ahora?</legend>
          {FARM_PURPOSE_CATALOG.map((item) => (
            <label key={item.key} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border border-[var(--iw-semantic-border-default)] p-3 text-sm has-checked:bg-[var(--iw-semantic-bg-feature)]">
              <input type="checkbox" checked={draft.purposes.includes(item.key)} onChange={(event) => {
                const next = event.target.checked ? [...draft.purposes, item.key] : draft.purposes.filter((purpose) => purpose !== item.key);
                setDraft({ purposes: next, primary: draft.primary && next.includes(draft.primary) ? draft.primary : null });
              }} />{item.label}
            </label>
          ))}
        </fieldset>
        {draft.purposes.length > 1 && <label className="block">¿Cuál quieres atender primero?
          <select className="mt-1 block min-h-12 w-full rounded-lg border border-[var(--iw-semantic-border-input)] bg-[var(--iw-semantic-bg-surface)] px-3 text-sm" disabled={saving} value={draft.primary ?? ""} onChange={(event) =>
            setDraft({ ...draft, primary: event.target.value ? event.target.value as FarmPurposeKey : null })}>
            <option value="">Por decidir</option>
            {FARM_PURPOSE_CATALOG.filter((item) => draft.purposes.includes(item.key)).map((item) =>
              <option key={item.key} value={item.key}>{item.label}</option>)}
          </select>
        </label>}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={saving}>{saving ? "Guardando…" : "Guardar mis propósitos"}</Button>
          <Button type="button" variant="secondary" disabled={saving} onClick={() => setDraft(undefined)}>Cancelar</Button>
        </div>
        {message && <p role="alert">{message}</p>}
      </form> : <Button type="button" variant="secondary" onClick={() => {
        setMessage("");
        setDraft({ purposes, primary: primaryPurpose ?? null });
      }}>{selected ? "Editar mis propósitos" : "Elegir mi propósito"}</Button>}
    </div>
  );
}
