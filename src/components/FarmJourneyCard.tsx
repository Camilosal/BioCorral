"use client";

import Link from "next/link";
import { Badge, Button } from "@/components/ui";
import { useEffect, useState } from "react";
import { canAccessAppRoute, canPerformAction } from "@/lib/rbac";
import { apiFetch } from "@/lib/fetch";
import { readCachedActiveFarmMeta } from "@/lib/active-farm-client";
import { loadPrivateEncryptedRecord, savePrivateEncryptedRecord } from "@/lib/offline/db";
import { syncManager, SYNC_COMPLETED_EVENT } from "@/lib/offline/syncManager";
import { openQuickCapture, QUICK_CAPTURE_SAVED_EVENT, type QuickCaptureMode } from "@/lib/quick-capture-events";
import { FARM_PURPOSE_CATALOG, type FarmPurposeKey } from "@/lib/onboarding";

type Route = { label: string; href?: string; capture?: QuickCaptureMode };
const actions: Record<FarmPurposeKey, Route> = {
  hogar: { label: "Registrar huevos y su destino", capture: "huevos" },
  ingresos: { label: "Registrar una venta", capture: "venta" },
  aprendizaje: { label: "Registrar una revisión", href: "/sanidad/control" },
  diversificacion: { label: "Registrar el inicio de una línea", href: "/produccion/adquisiciones" },
  sanidad_bienestar: { label: "Registrar una revisión de salud", href: "/sanidad/control" },
  sostenibilidad: { label: "Registrar alimento servido", capture: "alimentacion" },
  proyecto: { label: "Revisar el trabajo de hoy", href: "/operaciones/cierre" },
};

const outcomes: Record<FarmPurposeKey, Route> = {
  hogar: { label: "Ver el aporte al hogar", href: "/soberania" },
  ingresos: { label: "Revisar ingresos y gastos", href: "/finanzas" },
  aprendizaje: { label: "Ver mis revisiones", href: "/sanidad/control" },
  diversificacion: { label: "Revisar mis líneas productivas", href: "/animales" },
  sanidad_bienestar: { label: "Ver el historial de salud", href: "/sanidad/control" },
  sostenibilidad: { label: "Revisar existencias", href: "/almacen" },
  proyecto: { label: "Ver jornadas cerradas", href: "/operaciones/cierre" },
};

type Progress = { purpose: FarmPurposeKey | "neutral"; confirmedPeriods: number; status: string };
const eligible = (route: Route, species: string[]) =>
  route.capture !== "huevos" || species.some((item) => item === "gallina" || item === "codorniz");

export default function FarmJourneyCard({ purposes, primaryPurpose, species, role, onSavePurpose, onNavigate }: {
  purposes: FarmPurposeKey[]; primaryPurpose: FarmPurposeKey | null | undefined; species: string[]; role: string | null;
  onNavigate: () => void;
  onSavePurpose: (purposes: FarmPurposeKey[], primary: FarmPurposeKey | null) => Promise<unknown>;
}) {
  const actor = readCachedActiveFarmMeta();
  const actorKey = actor ? `${actor.id}:${actor.userId}:${actor.lifecycleEpoch}` : null;
  const [draft, setDraft] = useState<{ purposes: FarmPurposeKey[]; primary: FarmPurposeKey | null }>();
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const purposeKey = purposes.join("|") + ":" + (primaryPurpose ?? "");
  const [pending, setPending] = useState(0);
  const [snooze, setSnooze] = useState<{ actorKey: string; until: number } | null>(null);
  const [progress, setProgress] = useState<{ actorKey: string; entries: Progress[] } | null>(null);
  useEffect(() => {
    if (!actorKey) return;
    const load = () => {
      void apiFetch("/api/analisis/kpis-adopcion")
        .then(async (response) => response.ok ? await response.json() : null)
        .then((body) => {
          if (!active) return;
          setProgress({ actorKey, entries: Array.isArray(body?.adoptionProgress) ? body.adoptionProgress : [] });
        }).catch(() => undefined);
    };
    let active = true;
    load();
    void loadPrivateEncryptedRecord<number>("followup-snoozed-until").then((until) => {
      if (active && until) setSnooze({ actorKey, until });
    }).catch(() => undefined);
    const unsubscribe = syncManager.subscribe((status) => setPending(status.pendingCount || 0));
    window.addEventListener(SYNC_COMPLETED_EVENT, load);
    window.addEventListener(QUICK_CAPTURE_SAVED_EVENT, load);
    return () => {
      active = false;
      unsubscribe();
      window.removeEventListener(SYNC_COMPLETED_EVENT, load);
      window.removeEventListener(QUICK_CAPTURE_SAVED_EVENT, load);
    };
  }, [actorKey, purposeKey]);

  const selected = primaryPurpose ?? purposes[0];
  const fallback: Route = eligible(actions.hogar, species)
    ? { label: "Registrar huevos de hoy", capture: "huevos" }
    : { label: "Registrar alimento servido", capture: "alimentacion" };
  const entries = progress?.actorKey === actorKey ? progress?.entries ?? [] : [];
  const selectedProgress = entries.find((entry) => entry.purpose === selected);
  const activated = selectedProgress?.status === "activated";
  const candidate = selected && activated ? outcomes[selected]
    : selected && eligible(actions[selected], species) ? actions[selected] : fallback;
  const permission = candidate.href ? canAccessAppRoute(role, candidate.href) :
    canPerformAction(role, candidate.capture === "venta" ? "sales:write" : "production:write");
  const paused = snooze?.actorKey === actorKey && snooze.until > Date.now();
  const next = selected && permission && !paused && pending === 0 ? candidate : null;
  const report = selected && selectedProgress?.status === "first_value" ? outcomes[selected] : null;
  const learning = next?.capture === "huevos" ? "/guia/recoger-huevos" :
    next?.capture === "alimentacion" ? "/guia/alimentar-aves" : null;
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
      {(next || report) && <section className="space-y-3 rounded-xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-feature)] p-4" aria-label="Siguiente paso">
        <h3 className="font-semibold">Siguiente paso</h3>
        {next && <p className="text-sm">{activated
          ? "Ya repetiste una actividad de tu propósito. Revisa lo que muestran tus registros."
          : selectedProgress?.status === "first_value"
            ? "Tu primer registro ya cuenta. Repite la actividad en otra jornada o ciclo para ver el avance."
            : "Gina te propone una actividad para convertir tu propósito en un primer registro."}</p>}
        <div className="flex flex-wrap items-center gap-2">
          {next?.href ? <Link onClick={onNavigate} className="inline-flex min-h-12 items-center rounded-lg bg-[var(--iw-semantic-action-primary)] px-4 text-sm font-semibold text-[var(--iw-semantic-action-primary-text)]" href={next.href}>{next.label}</Link>
            : next && <Button type="button" touchSize="field" onClick={() => {
              if (!next.capture) return;
              onNavigate();
              openQuickCapture({ mode: next.capture });
            }}>{next.label}</Button>}
          {next && actorKey && <Button type="button" variant="ghost" onClick={() => {
            const until = Date.now() + 7 * 24 * 60 * 60 * 1000;
            setSnooze({ actorKey, until });
            void savePrivateEncryptedRecord("followup-snoozed-until", until).catch(() => undefined);
          }}>Sugerirme después</Button>}
          {report?.href && canAccessAppRoute(role, report.href) && <Link href={report.href} onClick={onNavigate}
            className="inline-flex min-h-12 items-center text-sm underline">{report.label}</Link>}
          {learning && <Link href={learning} onClick={onNavigate} className="inline-flex min-h-12 items-center text-sm underline">Ver guía breve</Link>}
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
