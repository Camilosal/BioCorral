"use client";

import { fetchActiveFarmMeta, readCachedActiveFarmMeta, resetOfflineActor } from "@/lib/active-farm-client";
import { apiFetch, getApiCacheKey } from "@/lib/fetch";
import { canPerformAction } from "@/lib/rbac";
import { decryptJsonPayload, encryptJsonPayload, isEncryptedEnvelope } from "./crypto";
import { getCachedRecords } from "./db";
import { probeOfflineReadiness } from "./readiness";
import {
  RECOVERY_GRANT_KEY, RECOVERY_PATH, readRecoveryGrant, recoveryMatches, setRecoveryIdentity,
  type RecoveryIdentity,
} from "./recovery-scope";

const ACCESS_LIFETIME_MS = 24 * 60 * 60 * 1000;
const LOCATION_ENDPOINT = "/api/ubicaciones?active=true";

async function deriveKey(secret: string, salt: Uint8Array<ArrayBuffer>): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations: 600_000 },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

function validSecret(secret: string): boolean {
  return secret.trim().length >= 12 && secret.length <= 128;
}

export async function prepareRecovery(secret: string): Promise<void> {
  if (!validSecret(secret)) throw new Error("Usa una frase local de entre 12 y 128 caracteres.");
  const session = await fetchActiveFarmMeta();
  if (!session?.userId || !session.lifecycleEpoch || session.lifecycleState !== "active" ||
      !canPerformAction(session.role, "production:write")) {
    throw new Error("Confirma en línea una cuenta con permiso para registrar en esta granja.");
  }
  const readiness = await probeOfflineReadiness();
  if (!readiness.ready) throw new Error(readiness.reason);
  if (!await caches.match(RECOVERY_PATH)) {
    const registration = await navigator.serviceWorker.getRegistration();
    await registration?.update().catch(() => undefined);
    throw new Error("La pantalla sin conexión se está preparando. Espera un momento y vuelve a intentar.");
  }

  // Datos imprescindibles para retomar Día 1 y escoger el lugar de una captura.
  for (const endpoint of ["/api/onboarding", LOCATION_ENDPOINT]) {
    const response = await apiFetch(endpoint);
    if (!response.ok || !await getCachedRecords(getApiCacheKey(endpoint, session.id))) {
      throw new Error("No se pudieron guardar los datos de la granja. Vuelve a intentar con conexión.");
    }
  }
  const issuedAt = Date.now();
  const identity: RecoveryIdentity = {
    id: session.id,
    userId: session.userId,
    lifecycleState: "active",
    lifecycleEpoch: session.lifecycleEpoch,
    role: session.role,
    farmName: session.name || "Granja activa",
    accountName: session.accountName || session.username,
    issuedAt,
    expiresAt: issuedAt + ACCESS_LIFETIME_MS,
  };
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await deriveKey(secret, salt);
  const encrypted = await encryptJsonPayload(identity, key);
  const active = readCachedActiveFarmMeta();
  if (!isEncryptedEnvelope(encrypted) || !active || !recoveryMatches(active, identity)) {
    throw new Error("La cuenta o granja cambió durante la preparación.");
  }
  window.localStorage.setItem(RECOVERY_GRANT_KEY, JSON.stringify({ salt: Array.from(salt), encrypted }));
}

export async function unlockRecovery(secret: string): Promise<RecoveryIdentity> {
  const envelope = readRecoveryGrant();
  if (!envelope) throw new Error("Prepara este dispositivo desde tu sesión cuando tengas conexión.");
  if (!validSecret(secret)) throw new Error("La frase local no coincide.");
  let identity: RecoveryIdentity | null = null;
  try {
    const { salt, encrypted } = JSON.parse(envelope);
    if (Array.isArray(salt) && salt.length === 16 && isEncryptedEnvelope(encrypted)) {
      identity = await decryptJsonPayload<RecoveryIdentity>(encrypted, await deriveKey(secret, Uint8Array.from(salt)));
    }
  } catch {
    // Una frase inválida y un sobre ilegible reciben el mismo mensaje.
  }
  if (!identity) throw new Error("La frase local no coincide.");
  const active = readCachedActiveFarmMeta(true);
  const now = Date.now();
  if (!active || !recoveryMatches(active, identity) || now < identity.issuedAt || now >= identity.expiresAt ||
      readRecoveryGrant() !== envelope) {
    throw new Error("El acceso local venció o cambió la sesión. Vuelve a prepararlo con conexión.");
  }
  resetOfflineActor();
  setRecoveryIdentity(identity, envelope);
  return identity;
}
