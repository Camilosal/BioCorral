"use client";

import { useEffect, useState } from "react";
import { getRecoveryIdentity, isRecoveryPage } from "./offline/recovery-scope";

export const ACTIVE_FARM_META_STORAGE_KEY = "galli-active-farm-meta";
export const LAST_FARM_CODE_STORAGE_KEY = "galli-last-farm-code";
export const FARM_META_CHANGED_EVENT = "iwage-farm-meta-changed";

export interface ActiveFarmMeta {
  id: string;
  userId?: string | null;
  name: string | null;
  slug: string | null;
  code: string | null;
  lifecycleState?: "active" | "deletion_pending" | "purging" | "purged";
  lifecycleEpoch?: string | null;
  lifecycleGeneration?: number;
}

interface ActiveSessionDetails extends ActiveFarmMeta {
  username: string;
  accountName: string;
  role: string;
}

let inFlightMetaPromise: Promise<ActiveSessionDetails | null> | null = null;

function notifyFarmMetaChanged() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(FARM_META_CHANGED_EVENT));
  }
}

export function readCachedActiveFarmMeta(allowLockedRecovery = false): ActiveFarmMeta | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(ACTIVE_FARM_META_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ActiveFarmMeta> & {
      farmId?: unknown;
      farmName?: unknown;
      farmSlug?: unknown;
      farmCode?: unknown;
    };
    const resolvedId =
      typeof parsed?.id === "string"
        ? parsed.id
        : typeof parsed?.farmId === "string"
          ? parsed.farmId
          : null;
    if (!resolvedId) return null;
    const meta: ActiveFarmMeta = {
      id: resolvedId,
      userId: typeof parsed.userId === "string" ? parsed.userId : null,
      name:
        typeof parsed.name === "string"
          ? parsed.name
          : typeof parsed.farmName === "string"
            ? parsed.farmName
            : null,
      slug:
        typeof parsed.slug === "string"
          ? parsed.slug
          : typeof parsed.farmSlug === "string"
            ? parsed.farmSlug
            : null,
      lifecycleState: parsed.lifecycleState === "active" || parsed.lifecycleState === "deletion_pending" || parsed.lifecycleState === "purging" || parsed.lifecycleState === "purged" ? parsed.lifecycleState : undefined,
      lifecycleEpoch: typeof parsed.lifecycleEpoch === "string" ? parsed.lifecycleEpoch : null,
      lifecycleGeneration: typeof parsed.lifecycleGeneration === "number" && Number.isInteger(parsed.lifecycleGeneration) ? parsed.lifecycleGeneration : undefined,
      code:
        typeof parsed.code === "string"
          ? parsed.code
          : typeof parsed.farmCode === "string"
            ? parsed.farmCode
            : null,
    };
    if (isRecoveryPage() && !allowLockedRecovery && !getRecoveryIdentity(meta)) return null;
    return meta;
  } catch {
    return null;
  }
}

type OfflineActor = { id: string; farmId: string; lifecycleEpoch: string };
let tabOfflineActor: OfflineActor | undefined;

export function resetOfflineActor(): void {
  tabOfflineActor = undefined;
}

export function offlineActorChangedInTab(): boolean {
  const meta = readCachedActiveFarmMeta();
  if (!tabOfflineActor) {
    readOfflineActor();
    return false;
  }
  return !meta?.userId || meta.userId !== tabOfflineActor.id || meta.id !== tabOfflineActor.farmId || meta.lifecycleState !== "active" || meta.lifecycleEpoch !== tabOfflineActor.lifecycleEpoch;
}

export function readOfflineActor(): OfflineActor | null {
  const meta = readCachedActiveFarmMeta();
  if (!meta?.userId || meta.lifecycleState !== "active" || !meta.lifecycleEpoch) return null;
  const actor = { id: meta.userId, farmId: meta.id, lifecycleEpoch: meta.lifecycleEpoch };
  tabOfflineActor ??= actor;
  return tabOfflineActor.id === actor.id &&
    tabOfflineActor.farmId === actor.farmId &&
    tabOfflineActor.lifecycleEpoch === actor.lifecycleEpoch ? actor : null;
}

export function writeCachedActiveFarmMeta(meta: ActiveFarmMeta) {
  if (typeof window === "undefined") return;
  if (meta.userId && meta.lifecycleState === "active" && meta.lifecycleEpoch) {
    tabOfflineActor = { id: meta.userId, farmId: meta.id, lifecycleEpoch: meta.lifecycleEpoch };
  } else {
    tabOfflineActor = undefined;
  }
  try {
    const serialized = JSON.stringify({
      ...meta,
      farmId: meta.id,
      farmName: meta.name,
      farmSlug: meta.slug,
      farmCode: meta.code,
    });
    if (window.localStorage.getItem(ACTIVE_FARM_META_STORAGE_KEY) === serialized) return;
    window.localStorage.setItem(ACTIVE_FARM_META_STORAGE_KEY, serialized);
    if (meta.code) window.localStorage.setItem(LAST_FARM_CODE_STORAGE_KEY, meta.code);
  } catch {
    // Ignore storage restrictions
  }
  notifyFarmMetaChanged();
}

export function clearCachedActiveFarmMeta() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(ACTIVE_FARM_META_STORAGE_KEY);
  } catch {
    // Ignore storage restrictions
  }
  notifyFarmMetaChanged();
}

export async function fetchActiveFarmMeta(): Promise<ActiveSessionDetails | null> {
  if (typeof window === "undefined") return null;
  if (!inFlightMetaPromise) {
    const before = readCachedActiveFarmMeta();
    inFlightMetaPromise = fetch("/api/auth/me", { credentials: "include", cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) return null;
        const data = await res.json();
        if (!data || typeof data.farmId !== "string" || typeof data.id !== "string") return null;
        const current = readCachedActiveFarmMeta();
        if (before?.id !== current?.id || before?.userId !== current?.userId ||
            before?.lifecycleEpoch !== current?.lifecycleEpoch || offlineActorChangedInTab()) return null;
        if (before?.userId && (before.userId !== data.id || before.id !== data.farmId)) return null;
        const meta: ActiveSessionDetails = {
          username: typeof data.username === "string" ? data.username.trim() : "",
          accountName: typeof data.name === "string" ? data.name.trim() : "",
          role: typeof data.role === "string" ? data.role : "",
          id: data.farmId,
          userId: typeof data.id === "string" ? data.id : null,
          name: typeof data.farmName === "string" ? data.farmName : null,
          slug: typeof data.farmSlug === "string" ? data.farmSlug : null,
          code: typeof data.farmCode === "string" ? data.farmCode : null,
          lifecycleState: data.lifecycleState,
          lifecycleEpoch: typeof data.lifecycleEpoch === "string" ? data.lifecycleEpoch : null,
          lifecycleGeneration: typeof data.lifecycleGeneration === "number" ? data.lifecycleGeneration : undefined,
        };
        const { username, accountName, role, ...farm } = meta;
        writeCachedActiveFarmMeta(farm);
        return { ...farm, username, accountName, role };
      })
      .catch(() => null)
      .finally(() => {
        inFlightMetaPromise = null;
      });
  }
  return inFlightMetaPromise;
}

export function useActiveFarmState(enabled = true): {
  meta: ActiveFarmMeta | null;
  resolved: boolean;
} {
  const [meta, setMeta] = useState<ActiveFarmMeta | null>(null);
  const [resolved, setResolved] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    let active = true;

    const cached = readCachedActiveFarmMeta();
    if (cached) {
      queueMicrotask(() => {
        if (active) setMeta(cached);
      });
    }

    const syncFromServerOrOffline = () => {
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        queueMicrotask(() => {
          if (active) setResolved(true);
        });
        return;
      }
      void fetchActiveFarmMeta().then((loaded) => {
        if (!active) return;
        if (loaded) setMeta(loaded);
        setResolved(true);
      });
    };

    const handleChange = () => {
      if (!active) return;
      setMeta(readCachedActiveFarmMeta());
    };

    syncFromServerOrOffline();
    window.addEventListener(FARM_META_CHANGED_EVENT, handleChange);
    return () => {
      active = false;
      window.removeEventListener(FARM_META_CHANGED_EVENT, handleChange);
    };
  }, [enabled]);

  return { meta, resolved };
}

export function useActiveFarmMeta(enabled = true): ActiveFarmMeta | null {
  return useActiveFarmState(enabled).meta;
}
