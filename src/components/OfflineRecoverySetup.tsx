"use client";

import { useState, type FormEvent } from "react";
import { Button, Input } from "@/components/ui";
import { prepareRecovery } from "@/lib/offline/recovery-access";

export default function OfflineRecoverySetup({ isOnline }: { isOnline: boolean }) {
  const [secret, setSecret] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function prepare(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      await prepareRecovery(secret);
      setMessage("Dispositivo preparado durante 24 horas.");
      setSecret("");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "No se pudo preparar el dispositivo.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={prepare} className="space-y-2 rounded-[var(--iw-radius-control)] border border-[var(--iw-semantic-border-default)] p-3">
      <p className="text-sm font-semibold">Reabrir la app sin conexión</p>
      <p className="text-xs text-[var(--iw-semantic-text-secondary)]">
        Crea una frase local distinta de tu contraseña. El acceso dura 24 horas y queda ligado a esta cuenta y granja.
      </p>
      <Input label="Nueva frase local" touchSize="field" type="password" autoComplete="new-password" value={secret} required minLength={12} maxLength={128}
        onChange={(event) => setSecret(event.target.value)} />
      <Button touchSize="field" type="submit" disabled={!isOnline || busy}>{busy ? "Preparando…" : "Preparar dispositivo"}</Button>
      {message && <p role="status" className="text-sm">{message}</p>}
    </form>
  );
}
