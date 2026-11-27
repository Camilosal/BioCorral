import { createHash, createHmac } from "node:crypto";

export const AUTH_INTENT_HEADER = "Idempotency-Key";

export class AuthIntentConflict extends Error {}

export function readAuthIntent(headers: Headers): string | null {
  const key = headers.get(AUTH_INTENT_HEADER);
  if (key === null) return null;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(key)) {
    throw new AuthIntentConflict("La clave de la operación debe ser un UUID aleatorio");
  }
  return key.toLowerCase();
}

export function hashAuthIntent(namespace: string, values: string[]): string {
  return createHash("sha256").update(JSON.stringify([namespace, ...values])).digest("hex");
}

// The caller keeps the random key. Only a digest of it is stored with the receipt.
export function authIntentSecret(namespace: string, key: string, passwordHash: string): string {
  return createHmac("sha256", key).update(JSON.stringify([namespace, passwordHash])).digest("hex");
}
