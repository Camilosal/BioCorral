export const RECOVERY_PATH = "/sin-conexion";
export const RECOVERY_GRANT_KEY = "iwagranja:offline-recovery:v1";

export type RecoveryIdentity = {
  id: string;
  userId: string;
  lifecycleEpoch: string;
  lifecycleState: "active";
  expiresAt: number;
  issuedAt: number;
  accountName: string;
  role: string;
  farmName: string;
};

let unlocked: { identity: RecoveryIdentity; envelope: string } | null = null;

export function isRecoveryPage(): boolean {
  return typeof window !== "undefined" && window.location?.pathname.replace(/\/$/, "") === RECOVERY_PATH;
}

export function readRecoveryGrant(): string | null {
  try {
    return window.localStorage.getItem(RECOVERY_GRANT_KEY);
  } catch {
    return null;
  }
}

export function setRecoveryIdentity(identity: RecoveryIdentity, envelope: string): void {
  unlocked = { identity, envelope };
}

export function lockRecovery(): void {
  unlocked = null;
}

export function recoveryMatches(meta: { id: string; userId?: string | null; lifecycleEpoch?: string | null; lifecycleState?: string }, identity: RecoveryIdentity): boolean {
  return meta.id === identity.id && meta.userId === identity.userId &&
    meta.lifecycleEpoch === identity.lifecycleEpoch && meta.lifecycleState === "active";
}

export function getRecoveryIdentity(meta?: { id: string; userId?: string | null; lifecycleEpoch?: string | null; lifecycleState?: string }): RecoveryIdentity | null {
  if (!unlocked) return null;
  const { identity, envelope } = unlocked;
  const now = Date.now();
  if (now < identity.issuedAt || now >= identity.expiresAt || readRecoveryGrant() !== envelope ||
      (meta && !recoveryMatches(meta, identity))) {
    lockRecovery();
    return null;
  }
  return identity;
}

/** A network error leaves the local grant usable; an explicit denial revokes it. */
export async function verifyRecoverySession(identity: RecoveryIdentity): Promise<"valid" | "denied" | "unavailable"> {
  try {
    const response = await fetch("/api/auth/me", { credentials: "same-origin", cache: "no-store" });
    if (response.status === 401 || response.status === 403) return "denied";
    if (!response.ok) return "unavailable";
    const session = await response.json();
    return recoveryMatches({
      id: session.farmId,
      userId: session.id,
      lifecycleEpoch: session.lifecycleEpoch,
      lifecycleState: session.lifecycleState,
    }, identity) && session.role === identity.role ? "valid" : "denied";
  } catch {
    return "unavailable";
  }
}

export function revokeRecovery(): void {
  const envelope = unlocked?.envelope;
  lockRecovery();
  try {
    if (envelope && readRecoveryGrant() === envelope) window.localStorage.removeItem(RECOVERY_GRANT_KEY);
  } catch {
    // In-memory access still ends if storage is unavailable.
  }
}
