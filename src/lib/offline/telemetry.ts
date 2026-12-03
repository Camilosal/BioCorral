"use client";

/**
 * Telemetría de adopción (KPIs del Plan Maestro §8) con cola offline.
 * Las muestras de captura y la duración del onboarding se envían a
 * /api/analisis/kpis-adopcion; si no hay red, se encolan en localStorage
 * (metadatos no sensibles: modo + duración + fecha) y se vacían al
 * recuperar conexión o al completar una sincronización.
 */

import { readOfflineActor } from "../active-farm-client";
import { TAB_FARM_HEADER, TAB_USER_HEADER } from "./origin";

const QUEUE_KEY = "gallinero_adoption_telemetry_v1";
const MAX_QUEUE = 200;

type TelemetryActor = NonNullable<ReturnType<typeof readOfflineActor>>;

export function resolveTelemetryQueueKey(farmId?: string | null, userId?: string | null): string {
  const trimmed = farmId?.trim();
  if (!trimmed) return QUEUE_KEY;
  return userId ? `${QUEUE_KEY}:${trimmed}:${userId}` : `${QUEUE_KEY}:${trimmed}`;
}

export interface AdoptionCaptureSample {
  mode: string;
  durationSec: number;
  recordedAt: string;
}

interface QueuedTelemetry {
  type: "capture" | "onboarding";
  mode?: string;
  durationSec: number;
  recordedAt: string;
}

function readQueue(actor: TelemetryActor): QueuedTelemetry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(resolveTelemetryQueueKey(actor.farmId, actor.id));
    const parsed = raw ? (JSON.parse(raw) as QueuedTelemetry[]) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeQueue(items: QueuedTelemetry[], actor: TelemetryActor): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(resolveTelemetryQueueKey(actor.farmId, actor.id), JSON.stringify(items.slice(-MAX_QUEUE)));
  } catch {
    // almacenamiento lleno o bloqueado: la telemetría nunca debe romper la captura
  }
}

function enqueue(item: QueuedTelemetry, actor: TelemetryActor): void {
  writeQueue([...readQueue(actor), item], actor);
}

async function postTelemetry(body: Record<string, unknown>, actor: TelemetryActor): Promise<boolean> {
  try {
    const res = await fetch("/api/analisis/kpis-adopcion", {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        [TAB_FARM_HEADER]: actor.farmId,
        [TAB_USER_HEADER]: actor.id,
      },
      body: JSON.stringify(body),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/** Registra una muestra de duración de captura rápida (online u offline). */
export function trackAdoptionSample(mode: string, durationSec: number): void {
  if (typeof window === "undefined") return;
  const actor = readOfflineActor();
  if (!actor) return;
  const safeDuration = Math.max(1, Math.min(3600, Math.round(durationSec)));
  const sample: AdoptionCaptureSample = {
    mode: String(mode || "general").slice(0, 40),
    durationSec: safeDuration,
    recordedAt: new Date().toISOString(),
  };
  if (navigator.onLine) {
    void postTelemetry({ type: "capture", ...sample }, actor).then((ok) => {
      if (!ok) enqueue({ type: "capture", ...sample }, actor);
    });
  } else {
    enqueue({ type: "capture", ...sample }, actor);
  }
}

/** Registra la duración del wizard Día 1 al completarse (no al descartarse). */
export function trackOnboardingCompletion(durationSec: number): void {
  if (typeof window === "undefined") return;
  const actor = readOfflineActor();
  if (!actor) return;
  const safeDuration = Math.max(1, Math.min(3600, Math.round(durationSec)));
  const item: QueuedTelemetry = {
    type: "onboarding",
    durationSec: safeDuration,
    recordedAt: new Date().toISOString(),
  };
  if (navigator.onLine) {
    void postTelemetry({ type: "onboarding", durationSec: safeDuration }, actor).then((ok) => {
      if (!ok) enqueue(item, actor);
    });
  } else {
    enqueue(item, actor);
  }
}

/** Vacía la cola local enviando las muestras en lote (deduplica el servidor). */
export async function flushAdoptionTelemetry(): Promise<number> {
  if (typeof window === "undefined" || !navigator.onLine) return 0;
  const actor = readOfflineActor();
  if (!actor) return 0;
  const queue = readQueue(actor);
  if (queue.length === 0) return 0;

  const samples = queue
    .filter((item) => item.type === "capture")
    .map(({ mode, durationSec, recordedAt }) => ({ mode: mode || "general", durationSec, recordedAt }));
  const onboarding = queue.filter((item) => item.type === "onboarding").slice(-1)[0];

  let flushed = 0;
  if (samples.length > 0) {
    const ok = await postTelemetry({ type: "capture", samples: samples.slice(0, MAX_QUEUE) }, actor);
    if (!ok) return 0;
    flushed += samples.length;
  }
  if (onboarding) {
    const ok = await postTelemetry({ type: "onboarding", durationSec: onboarding.durationSec }, actor);
    if (!ok) return flushed;
    flushed += 1;
  }
  const acknowledged = new Set(queue.map((item) => JSON.stringify(item)));
  writeQueue(readQueue(actor).filter((item) => !acknowledged.has(JSON.stringify(item))), actor);
  return flushed;
}