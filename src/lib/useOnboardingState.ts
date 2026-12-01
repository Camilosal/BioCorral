"use client";

import { useCallback, useEffect, useState } from "react";
import { apiFetch } from "@/lib/fetch";
import { QUICK_CAPTURE_SAVED_EVENT } from "@/lib/quick-capture-events";
import { FARM_META_CHANGED_EVENT, readCachedActiveFarmMeta } from "@/lib/active-farm-client";
import {
  ONBOARDING_UPDATED_EVENT,
  type FarmPurposeKey,
  type FeatureFlagKey,
  type ProducerScale,
  type ProgressiveUnlockableFlagKey,
} from "@/lib/onboarding";
import type { OnboardingStatePayload } from "@/lib/onboarding-server";

let cachedState: OnboardingStatePayload | null = null;
let cachedActorKey: string | null = null;
let inflightActorKey: string | null | undefined;
let inflightPromise: Promise<OnboardingStatePayload | null> | null = null;

function onboardingActorKey(): string | null {
  const actor = readCachedActiveFarmMeta();
  return actor?.id && actor.userId ? `${actor.id}:${actor.userId}` : null;
}

async function fetchOnboardingShared(): Promise<OnboardingStatePayload | null> {
  const actorKey = onboardingActorKey();
  if (inflightPromise && inflightActorKey === actorKey) return inflightPromise;
  inflightActorKey = actorKey;
  const previousState = cachedActorKey === actorKey ? cachedState : null;
  const request: Promise<OnboardingStatePayload | null> = apiFetch("/api/onboarding")
    .then(async (res) => {
      if (!res.ok) return actorKey === onboardingActorKey() ? previousState : null;
      const json = (await res.json()) as OnboardingStatePayload;
      if (inflightPromise === request && actorKey === onboardingActorKey()) {
        cachedState = json;
        cachedActorKey = actorKey;
        return json;
      }
      return null;
    })
    .catch(() => inflightPromise === request && actorKey === onboardingActorKey() ? previousState : null)
    .finally(() => {
      if (inflightPromise === request) {
        inflightPromise = null;
        inflightActorKey = undefined;
      }
    });
  inflightPromise = request;
  return request;
}

export function broadcastOnboardingState(next: OnboardingStatePayload | null) {
  inflightPromise = null;
  inflightActorKey = undefined;
  cachedState = next;
  cachedActorKey = onboardingActorKey();
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(ONBOARDING_UPDATED_EVENT, { detail: next }));
  }
}

export function useOnboardingState() {
  const actorKey = onboardingActorKey();
  const initialState = cachedActorKey === actorKey ? cachedState : null;
  const [state, setState] = useState<OnboardingStatePayload | null>(initialState);
  const [loading, setLoading] = useState(!initialState);

  const refresh = useCallback(async () => {
    const requestActorKey = onboardingActorKey();
    const next = await fetchOnboardingShared();
    if (requestActorKey !== onboardingActorKey()) return null;
    if (next && cachedState === next) {
      window.dispatchEvent(new CustomEvent(ONBOARDING_UPDATED_EVENT, { detail: next }));
    }
    setLoading(false);
    return next;
  }, []);

  useEffect(() => {
    let active = true;
    const effectActorKey = onboardingActorKey();
    void fetchOnboardingShared().then((res) => {
      if (!active || effectActorKey !== onboardingActorKey()) return;
      if (res) setState(res);
      setLoading(false);
    });

    const onUpdated = (event: Event) => {
      const detail = (event as CustomEvent<OnboardingStatePayload | null>).detail;
      if (detail) {
        setState(detail);
        setLoading(false);
      } else {
        void refresh();
      }
    };

    const onQuickSaved = () => {
      void refresh();
    };
    const onActorChanged = () => {
      cachedState = null;
      cachedActorKey = onboardingActorKey();
      inflightPromise = null;
      inflightActorKey = undefined;
      setState(null);
      setLoading(true);
      void refresh();
    };

    window.addEventListener(ONBOARDING_UPDATED_EVENT, onUpdated);
    window.addEventListener(QUICK_CAPTURE_SAVED_EVENT, onQuickSaved);
    window.addEventListener(FARM_META_CHANGED_EVENT, onActorChanged);
    return () => {
      active = false;
      window.removeEventListener(ONBOARDING_UPDATED_EVENT, onUpdated);
      window.removeEventListener(QUICK_CAPTURE_SAVED_EVENT, onQuickSaved);
      window.removeEventListener(FARM_META_CHANGED_EVENT, onActorChanged);
    };
  }, [refresh]);

  const patchOnboarding = useCallback(
    async (patch: {
      scale?: ProducerScale;
      toggleFlag?: { key: ProgressiveUnlockableFlagKey; enabled: boolean; reason?: string };
      solicitaReporteFormal?: boolean;
      onboardingCompleted?: boolean;
      wizardDismissed?: boolean;
      selectedSpecies?: string[];
      purposes?: FarmPurposeKey[];
      primaryPurpose?: FarmPurposeKey | null;
      projectPurposes?: FarmPurposeKey[];
      acceptedSharedPurposes?: FarmPurposeKey[];
      expectedPurposeVersion?: number;
    }) => {
      const hasPurposeUpdate = patch.purposes !== undefined || patch.primaryPurpose !== undefined;
      const requestPatch = hasPurposeUpdate && patch.expectedPurposeVersion === undefined
        ? { ...patch, expectedPurposeVersion: state?.purposeVersion ?? 0 }
        : patch;
      const requestActorKey = onboardingActorKey();
      const res = await apiFetch("/api/onboarding", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(requestPatch),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "No se pudo actualizar la configuración progresiva");
      }
      const next = (await res.json()) as OnboardingStatePayload;
      if (requestActorKey !== onboardingActorKey()) {
        throw new Error("La cuenta o granja cambió mientras se guardaba el onboarding. Vuelve a cargar el estado.");
      }
      broadcastOnboardingState(next);
      setState(next);
      return next;
    },
    [state?.purposeVersion],
  );

  const isFlagEnabled = useCallback(
    (key: FeatureFlagKey): boolean => {
      if (!state) return true;
      return state.flags[key] !== false;
    },
    [state],
  );

  return {
    state,
    config: state?.config ?? null,
    flags: state?.flags ?? null,
    metrics: state?.metrics ?? null,
    evaluation: state?.evaluation ?? null,
    history: state?.history ?? [],
    loading,
    refresh,
    patchOnboarding,
    isFlagEnabled,
  };
}

