const authIntentPrefix = "iwagranja:auth-intent:";

export function authIntentKey(action: "login" | "register", fallback?: string): string {
  try {
    const existing = sessionStorage.getItem(authIntentPrefix + action);
    if (existing) return existing;
    const generated = fallback ?? crypto.randomUUID();
    sessionStorage.setItem(authIntentPrefix + action, generated);
    return generated;
  } catch {
    return fallback ?? crypto.randomUUID();
  }
}

export function clearAuthIntent(action: "login" | "register"): void {
  try {
    sessionStorage.removeItem(authIntentPrefix + action);
  } catch {
    // The form also discards its in-memory copy.
  }
}
