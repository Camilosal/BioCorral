"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Button, Input } from "@/components/ui";
import OnboardingWizardModal from "@/components/OnboardingWizardModal";
import QuickCaptureModal from "@/components/QuickCaptureModal";
import { ACTIVE_FARM_META_STORAGE_KEY, readCachedActiveFarmMeta } from "@/lib/active-farm-client";
import { unlockRecovery } from "@/lib/offline/recovery-access";
import { getRecoveryIdentity, lockRecovery, RECOVERY_GRANT_KEY, type RecoveryIdentity } from "@/lib/offline/recovery-scope";
import { syncManager, type SyncStatusEventDetail } from "@/lib/offline/syncManager";
import { openQuickCapture } from "@/lib/quick-capture-events";
import { useOnboardingState } from "@/lib/useOnboardingState";
import { canPerformAction } from "@/lib/rbac";

const CAPTURE_MODES = ["huevos", "alimentacion", "mortalidad"] as const;

export default function OfflineRecovery() {
  const [identity, setIdentity] = useState<RecoveryIdentity | null>(null);
  const [secret, setSecret] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [wizard, setWizard] = useState(false);
  const [status, setStatus] = useState<SyncStatusEventDetail | null>(null);
  const { state: onboarding, refresh: refreshOnboarding } = useOnboardingState();
  const requiresSetup = Boolean(onboarding?.journeyEnabled && !onboarding.config.onboardingCompleted && !onboarding.metrics.hasExistingOperation);

  useEffect(() => {
    if (identity) void refreshOnboarding();
  }, [identity, refreshOnboarding]);

  useEffect(() => {
    if (!identity) return;
    const lock = () => {
      lockRecovery();
      setIdentity(null);
      setWizard(false);
    };
    const check = () => {
      if (!readCachedActiveFarmMeta() || !getRecoveryIdentity()) lock();
    };
    const onStorage = (event: StorageEvent) => {
      if (!event.key || event.key === ACTIVE_FARM_META_STORAGE_KEY || event.key === RECOVERY_GRANT_KEY) check();
    };
    const stop = syncManager.subscribe((next) => {
      check();
      setStatus(next);
      if (next.syncError) setMessage(next.syncError);
    });
    const expiry = window.setTimeout(lock, Math.max(0, identity.expiresAt - Date.now()));
    window.addEventListener("storage", onStorage);
    window.addEventListener("pagehide", lock);
    document.addEventListener("visibilitychange", check);
    return () => {
      stop();
      window.clearTimeout(expiry);
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("pagehide", lock);
      document.removeEventListener("visibilitychange", check);
    };
  }, [identity]);

  async function unlock(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      setIdentity(await unlockRecovery(secret));
      void syncManager.syncPending();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "No se pudo desbloquear el dispositivo.");
    } finally {
      setSecret("");
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-xl space-y-6 p-5 sm:p-8">
      <h1 className="font-display text-3xl font-semibold">Trabajar sin conexión</h1>
      {identity ? (
        <>
          <p><strong>{identity.farmName}</strong> · {identity.accountName}</p>
          <p role="status">
            {status?.isSyncing ? "Enviando registros…" :
              status?.pendingCount ? `${status.pendingCount} registro(s) pendientes de confirmación.` :
              status?.lastSyncTime ? "Registros confirmados por el servidor." : "Sin registros pendientes en este dispositivo."}
          </p>
          <div className="flex flex-wrap gap-3">
            {onboarding && !onboarding.config.onboardingCompleted && !onboarding.config.wizardDismissed && !onboarding.metrics.hasExistingOperation && canPerformAction(identity.role, "settings:manage") && (
              <Button touchSize="field" onClick={() => setWizard(true)}>Asistente inicial</Button>
            )}
            {onboarding && !requiresSetup && (
              <Button touchSize="field" onClick={() => openQuickCapture({ mode: "huevos" })}>Registro rápido</Button>
            )}
            <Button touchSize="field" variant="secondary" disabled={!status?.isOnline || status.isSyncing} onClick={() => void syncManager.syncPending()}>
              Sincronizar
            </Button>
            <Button touchSize="field" variant="secondary" onClick={() => {
              lockRecovery();
              setIdentity(null);
              setWizard(false);
              setMessage("");
            }}>Bloquear dispositivo</Button>
          </div>
          <OnboardingWizardModal open={wizard} onClose={() => setWizard(false)} />
          <QuickCaptureModal allowedModes={CAPTURE_MODES} recoveryRole={identity.role} />
        </>
      ) : (
        <form onSubmit={unlock} className="max-w-sm space-y-4">
          <p>Usa la frase local que creaste al preparar este dispositivo desde el menú de conexión de BioCorral.</p>
          <Input label="Frase local" touchSize="field" type="password" autoComplete="off" required maxLength={128} value={secret}
            onChange={(event) => setSecret(event.target.value)} />
          <Button touchSize="field" type="submit" disabled={busy}>{busy ? "Comprobando…" : "Desbloquear"}</Button>
        </form>
      )}
      {message && <p role="alert" className="text-[var(--iw-semantic-status-danger)]">{message}</p>}
      <a href="/inicio" className="inline-flex min-h-12 items-center underline">Ir a Inicio con conexión</a>
    </main>
  );
}
