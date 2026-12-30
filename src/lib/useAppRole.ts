"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { normalizeRole, type AppRole } from "@/lib/rbac";

const ROLE_STORAGE_KEY = "galli-user-role";
const DEFAULT_ROLE: AppRole = "operario";

export function readCachedAppRole(): AppRole {
  try {
    return normalizeRole(window.localStorage.getItem(ROLE_STORAGE_KEY));
  } catch {
    // Storage is unavailable (private mode, SSR) or holds a role we no longer recognise.
    return DEFAULT_ROLE;
  }
}

function suscribirCache(notificar: () => void): () => void {
  window.addEventListener("storage", notificar);
  return () => window.removeEventListener("storage", notificar);
}

/** Keeps role-aware navigation usable offline using the last authenticated role. */
export function useAppRole(recoveryRole?: string): AppRole {
  // El servidor no ve el almacenamiento: la caché entra por useSyncExternalStore, que hidrata
  // con el snapshot del servidor y corrige después de montar. Un read directo en el primer
  // render pintaría otro árbol y React descartaría el HTML (el error intermitente de <Sidebar>).
  const cached = useSyncExternalStore(suscribirCache, readCachedAppRole, () => DEFAULT_ROLE);
  const [rolDeSesion, setRolDeSesion] = useState<AppRole | null>(null);

  useEffect(() => {
    if (recoveryRole) return;
    let active = true;
    fetch("/api/auth/me", { credentials: "same-origin" })
      .then((response) => (response.ok ? response.json() : null))
      .then((user: { role?: string } | null) => {
        if (!active || !user?.role) return;
        const nextRole = normalizeRole(user.role);
        setRolDeSesion(nextRole);
        try {
          window.localStorage.setItem(ROLE_STORAGE_KEY, nextRole);
        } catch {
          // Role-aware navigation still works for the current session.
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [recoveryRole]);

  return recoveryRole ? normalizeRole(recoveryRole) : (rolDeSesion ?? cached);
}

export function clearCachedAppRole(): void {
  try {
    window.localStorage.removeItem(ROLE_STORAGE_KEY);
  } catch {
    // Ignore storage errors during logout.
  }
}
