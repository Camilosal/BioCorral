"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { BrandLogo } from "@/components/BrandLogo";
import { HeroFrame } from "@/components/HeroFrame";
import { DeveloperCredit } from "@/components/DeveloperCredit";
import { LegalLinksBar } from "@/components/LegalLinksBar";
import { LAST_FARM_CODE_STORAGE_KEY } from "@/lib/active-farm-client";
import { describeFarmCodeError, isValidFarmCode, normalizeFarmCode } from "@/lib/farm-code";

export default function RecoverAccessPage() {
  const farmCodeInputRef = useRef<HTMLInputElement>(null);
  const [farmCode, setFarmCode] = useState("");
  const [farmCodeRequired, setFarmCodeRequired] = useState(false);
  const [username, setUsername] = useState("");
  const [recoveryCode, setRecoveryCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [statusMessage, setStatusMessage] = useState("");
  const [codeRequested, setCodeRequested] = useState(false);
  const [complete, setComplete] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      const params = new URLSearchParams(window.location.search);
      const fromUrl = params.get("granja") || params.get("f") || "";
      const normalizedUrl = normalizeFarmCode(fromUrl);
      if (normalizedUrl) {
        setFarmCode(normalizedUrl);
        return;
      }
      try {
        const remembered = window.localStorage.getItem(LAST_FARM_CODE_STORAGE_KEY) || "";
        const normalized = normalizeFarmCode(remembered);
        if (normalized) setFarmCode(normalized);
      } catch {
        // Ignore storage restrictions
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const normalizedFarmCode = normalizeFarmCode(farmCode);

  function validateIdentity() {
    setError("");
    if (!username.trim()) {
      setError("Ingresa tu usuario, celular o correo.");
      return false;
    }
    if (normalizedFarmCode.length > 0 && !isValidFarmCode(normalizedFarmCode)) {
      setError(describeFarmCodeError(normalizedFarmCode) || "Código de granja inválido.");
      farmCodeInputRef.current?.focus();
      return false;
    }
    return true;
  }

  const requestCode = async () => {
    if (!validateIdentity()) return;
    setLoading(true);
    try {
      const response = await fetch("/api/auth/recover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "request_code",
          username,
          ...(normalizedFarmCode ? { farmCode: normalizedFarmCode } : {}),
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (response.status === 409 && result.code === "FARM_CODE_REQUIRED") {
        setFarmCodeRequired(true);
        setError(result.error || "Ingresa el Código de Granja para identificar tu cuenta.");
        setTimeout(() => farmCodeInputRef.current?.focus(), 0);
        return;
      }
      if (!response.ok) {
        setError(result.error || "No se pudo procesar la solicitud.");
        return;
      }
      setCodeRequested(true);
      setStatusMessage(result.message || "Si la cuenta usa correo, enviaremos un código temporal.");
    } catch {
      setError("No se pudo conectar con el servidor.");
    } finally {
      setLoading(false);
    }
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!validateIdentity()) return;
    if (!recoveryCode.trim()) return setError("Ingresa el código de recuperación.");
    if (newPassword.length < 8) return setError("La nueva contraseña debe tener al menos 8 caracteres.");
    if (newPassword !== confirmation) return setError("Las contraseñas no coinciden.");
    setLoading(true);
    try {
      const response = await fetch("/api/auth/recover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username,
          ...(normalizedFarmCode ? { farmCode: normalizedFarmCode } : {}),
          recoveryCode,
          newPassword,
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (response.status === 409 && result.code === "FARM_CODE_REQUIRED") {
          setFarmCodeRequired(true);
          setTimeout(() => farmCodeInputRef.current?.focus(), 0);
        }
        setError(result.error || "No se pudo restablecer el acceso.");
        return;
      }
      setComplete(true);
    } catch {
      setError("No se pudo conectar con el servidor.");
    } finally {
      setLoading(false);
    }
  };

  const identityFields = (
    <>
      <label className="block text-sm font-semibold text-[var(--iw-semantic-text-primary)]">
        Código de granja {farmCodeRequired ? "(obligatorio)" : "(opcional)"}
        <input
          ref={farmCodeInputRef}
          type="text"
          required={farmCodeRequired}
          aria-invalid={farmCodeRequired && !isValidFarmCode(normalizedFarmCode)}
          autoComplete="organization"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={12}
          placeholder="Ej. 7K4M2P (si tienes varias fincas)"
          value={farmCode}
          onChange={(event) => setFarmCode(event.target.value.toUpperCase())}
          className="mt-1 min-h-[48px] w-full rounded-[var(--iw-radius-control)] border border-[var(--iw-semantic-border-input)] bg-[var(--iw-semantic-bg-surface)] px-3 py-2 font-mono uppercase tracking-widest font-normal text-[var(--iw-semantic-text-primary)] placeholder:font-sans placeholder:normal-case placeholder:tracking-normal focus:outline-none focus:ring-2 focus:ring-[var(--iw-semantic-focus-ring)]"
        />
      </label>
      <label className="block text-sm font-semibold text-[var(--iw-semantic-text-primary)]">
        Usuario, celular o correo
        <input
          required
          autoComplete="username"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          value={username}
          onChange={(event) => setUsername(event.target.value)}
          className="mt-1 min-h-[48px] w-full rounded-[var(--iw-radius-control)] border border-[var(--iw-semantic-border-input)] bg-[var(--iw-semantic-bg-surface)] px-3 py-2 font-normal text-[var(--iw-semantic-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--iw-semantic-focus-ring)]"
        />
      </label>
    </>
  );

  return (
    <main className="flex min-h-[calc(100dvh-74px)] items-center justify-center bg-[var(--iw-semantic-bg-page)] px-4 py-10">
      <div className="w-full max-w-md space-y-5">
        <HeroFrame
          theme="guia"
          compact
          icon={<BrandLogo variant="mark" size={18} decorative className="rounded-sm" />}
          eyebrow="Seguridad de cuenta"
          title="Recuperar acceso"
          description="Solicita un código temporal y restablece tu contraseña"
        />
        <section className="w-full rounded-2xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] p-8 shadow-[var(--iw-shadow-card)]">
          <Link href={normalizedFarmCode ? `/login?granja=${encodeURIComponent(normalizedFarmCode)}` : "/login"} className="text-sm font-medium text-[var(--iw-semantic-action-primary)] hover:underline">
            ← Volver al inicio de sesión
          </Link>
          {complete ? (
            <div className="mt-5 space-y-4">
              <p role="status" className="rounded-[var(--iw-radius-control)] border border-[var(--iw-semantic-status-success)]/40 bg-[var(--iw-semantic-bg-feature)] p-4 text-sm text-[var(--iw-semantic-status-success)]">
                La contraseña se actualizó. El código quedó usado y se cerraron las sesiones anteriores.
              </p>
              <Link href={normalizedFarmCode ? `/login?granja=${encodeURIComponent(normalizedFarmCode)}` : "/login"} className="inline-flex min-h-[48px] items-center rounded-[var(--iw-radius-control)] bg-[var(--iw-semantic-action-primary)] px-5 py-2.5 font-semibold text-[var(--iw-semantic-action-primary-text)] transition hover:bg-[var(--iw-semantic-action-primary-hover)]">
                Iniciar sesión
              </Link>
            </div>
          ) : (
            <>
              <p className="mt-4 text-sm text-[var(--iw-semantic-text-secondary)]">
                Si tu usuario es un correo, enviaremos un código de un solo uso válido por 15 minutos. Si ingresas con celular o nombre de usuario, pide a soporte un código temporal y verifica el código de tu granja cuando te lo solicite.
              </p>
              <form onSubmit={submit} className="mt-6 space-y-4">
                {identityFields}
                {codeRequested && (
                  <>
                    {statusMessage && <p role="status" className="rounded-[var(--iw-radius-control)] border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-feature)] p-3 text-sm text-[var(--iw-semantic-text-secondary)]">{statusMessage}</p>}
                    <label className="block text-sm font-semibold text-[var(--iw-semantic-text-primary)]">
                      Código temporal o emitido por soporte
                      <input
                        required
                        autoComplete="one-time-code"
                        autoCorrect="off"
                        autoCapitalize="characters"
                        spellCheck={false}
                        value={recoveryCode}
                        onChange={(event) => setRecoveryCode(event.target.value)}
                        className="mt-1 min-h-[48px] w-full rounded-[var(--iw-radius-control)] border border-[var(--iw-semantic-border-input)] bg-[var(--iw-semantic-bg-surface)] px-3 py-2 font-mono font-normal text-[var(--iw-semantic-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--iw-semantic-focus-ring)]"
                      />
                    </label>
                    <label className="block text-sm font-semibold text-[var(--iw-semantic-text-primary)]">
                      Nueva contraseña (mínimo 8 caracteres)
                      <input required minLength={8} type="password" autoComplete="new-password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} className="mt-1 min-h-[48px] w-full rounded-[var(--iw-radius-control)] border border-[var(--iw-semantic-border-input)] bg-[var(--iw-semantic-bg-surface)] px-3 py-2 font-normal text-[var(--iw-semantic-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--iw-semantic-focus-ring)]" />
                    </label>
                    <label className="block text-sm font-semibold text-[var(--iw-semantic-text-primary)]">
                      Confirma la contraseña
                      <input required minLength={8} type="password" autoComplete="new-password" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} className="mt-1 min-h-[48px] w-full rounded-[var(--iw-radius-control)] border border-[var(--iw-semantic-border-input)] bg-[var(--iw-semantic-bg-surface)] px-3 py-2 font-normal text-[var(--iw-semantic-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--iw-semantic-focus-ring)]" />
                    </label>
                  </>
                )}
                {error && <p role="alert" className="rounded-[var(--iw-radius-control)] border border-[var(--iw-semantic-status-danger)]/40 bg-[var(--iw-semantic-bg-subtle)] p-3 text-sm text-[var(--iw-semantic-status-danger)]">{error}</p>}
                {!codeRequested ? (
                  <button type="button" disabled={loading} onClick={() => void requestCode()} className="min-h-[48px] w-full rounded-[var(--iw-radius-control)] bg-[var(--iw-semantic-action-primary)] px-4 py-3 font-semibold text-[var(--iw-semantic-action-primary-text)] transition hover:bg-[var(--iw-semantic-action-primary-hover)] disabled:opacity-50">
                    {loading ? "Solicitando…" : "Enviar código temporal"}
                  </button>
                ) : (
                  <>
                    <button type="submit" disabled={loading} className="min-h-[48px] w-full rounded-[var(--iw-radius-control)] bg-[var(--iw-semantic-action-primary)] px-4 py-3 font-semibold text-[var(--iw-semantic-action-primary-text)] transition hover:bg-[var(--iw-semantic-action-primary-hover)] disabled:opacity-50">
                      {loading ? "Actualizando…" : "Cambiar contraseña"}
                    </button>
                    <button type="button" disabled={loading} onClick={() => void requestCode()} className="min-h-[44px] w-full rounded-[var(--iw-radius-control)] border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-subtle)] px-4 py-2 text-sm font-semibold text-[var(--iw-semantic-text-secondary)] transition hover:bg-[var(--iw-semantic-bg-page)] disabled:opacity-50">
                      Solicitar un nuevo código
                    </button>
                  </>
                )}
              </form>
              {!codeRequested && (
                <button type="button" onClick={() => { setError(""); setCodeRequested(true); setStatusMessage("Ingresa el código temporal entregado por soporte."); }} className="mt-3 min-h-[44px] w-full rounded-[var(--iw-radius-control)] border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-subtle)] px-4 py-2 text-sm font-semibold text-[var(--iw-semantic-text-secondary)] transition hover:bg-[var(--iw-semantic-bg-page)]">
                  Ya tengo un código de soporte
                </button>
              )}
              <p className="mt-5 text-xs leading-relaxed text-[var(--iw-semantic-text-secondary)]">
                Si no tienes un correo asociado, solicita un código de un solo uso al propietario de tu granja o escríbenos en{" "}
                <Link href="/contacto" className="font-semibold text-[var(--iw-semantic-action-primary)] underline">/contacto</Link>.
              </p>
            </>
          )}
        </section>
        <DeveloperCredit variant="inline" className="justify-center" />
        <LegalLinksBar className="pt-1" />
      </div>
    </main>
  );
}
