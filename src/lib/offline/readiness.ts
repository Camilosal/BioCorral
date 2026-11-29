import {
  deletePrivateEncryptedRecord,
  loadPrivateEncryptedRecord,
  savePrivateEncryptedRecord,
} from "@/lib/offline/db";

export interface OfflineReadiness {
  ready: boolean;
  reason: string;
}

const SERVICE_WORKER_TIMEOUT_MS = 5000;
const STORAGE_PROBE_TIMEOUT_MS = 5000;

export async function probeOfflineReadiness(): Promise<OfflineReadiness> {
  if (typeof window === "undefined") {
    return { ready: false, reason: "La preparación debe comprobarse desde el navegador." };
  }
  if (!("serviceWorker" in navigator)) {
    return { ready: false, reason: "Este navegador no tiene habilitado el soporte de trabajo sin conexión." };
  }

  let registration: ServiceWorkerRegistration;
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    registration = await Promise.race([
      navigator.serviceWorker.ready,
      new Promise<never>((_, reject) => {
        timeout = setTimeout(() => reject(new Error("El servicio sin conexión no respondió.")), SERVICE_WORKER_TIMEOUT_MS);
      }),
    ]);
  } catch (error) {
    return {
      ready: false,
      reason: error instanceof Error ? error.message : "No se pudo preparar el servicio sin conexión.",
    };
  } finally {
    if (timeout) clearTimeout(timeout);
  }

  if (!registration.active || !navigator.serviceWorker.controller) {
    return {
      ready: false,
      reason: "El servicio sin conexión está instalado, pero aún no controla esta página. Recarga y vuelve a comprobar.",
    };
  }

  let storageTimedOut = false;
  let storageTimeout: ReturnType<typeof setTimeout> | undefined;
  const probeKey = "offline-readiness:" + crypto.randomUUID();
  const probeValue = "encrypted-roundtrip:" + crypto.randomUUID();
  const storageCheck = (async (): Promise<OfflineReadiness> => {
    let recordWritten = false;
    try {
      await savePrivateEncryptedRecord(probeKey, { value: probeValue });
      recordWritten = true;
      if (storageTimedOut) {
        return { ready: false, reason: "El almacenamiento local no respondió durante la comprobación." };
      }
      const stored = await loadPrivateEncryptedRecord<{ value?: unknown }>(probeKey);
      if (storageTimedOut) {
        return { ready: false, reason: "El almacenamiento local no respondió durante la comprobación." };
      }
      if (stored?.value !== probeValue) {
        return { ready: false, reason: "El almacenamiento local no confirmó una lectura cifrada después de escribir." };
      }
      return { ready: true, reason: "El servicio sin conexión y el almacenamiento cifrado están listos." };
    } catch (error) {
      return {
        ready: false,
        reason: error instanceof Error ? error.message : "No se pudo comprobar el almacenamiento local seguro.",
      };
    } finally {
      if (recordWritten) {
        await deletePrivateEncryptedRecord(probeKey).catch(() => undefined);
      }
    }
  })();

  try {
    const storageTimeoutPromise = new Promise<never>((_, reject) => {
      storageTimeout = setTimeout(() => {
        storageTimedOut = true;
        reject(new Error("El almacenamiento local no respondió durante la comprobación."));
      }, STORAGE_PROBE_TIMEOUT_MS);
    });
    return await Promise.race([storageCheck, storageTimeoutPromise]);
  } catch (error) {
    return {
      ready: false,
      reason: error instanceof Error ? error.message : "No se pudo comprobar el almacenamiento local seguro.",
    };
  } finally {
    if (storageTimeout) clearTimeout(storageTimeout);
  }
}
