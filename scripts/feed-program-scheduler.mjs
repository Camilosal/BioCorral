import { setTimeout as sleep } from "node:timers/promises";
import { pathToFileURL } from "node:url";

const DEFAULT_URL = "http://app:3000/api/cron/feed-program-catchup";
const INTERVAL_MS = 24 * 60 * 60_000; // diario por defecto

export async function runFeedProgramCatchupCycle({ target, secret, signal, fetcher = fetch, logger = console }) {
  const response = await fetcher(target, {
    method: "POST",
    headers: { Authorization: `Bearer ${secret}`, Accept: "application/json" },
    redirect: "error",
    signal: AbortSignal.any([signal, AbortSignal.timeout(300_000)]),
  });
  if (![200, 207].includes(response.status)) throw new Error(`Respuesta HTTP ${response.status}`);

  const result = await response.json();
  const validCount = (count) => Number.isSafeInteger(count) && count >= 0;
  if (!result || !validCount(result.scanned) || !validCount(result.failures) || result.ok !== (result.failures === 0)) {
    throw new Error("Resumen del catchup inválido");
  }
  if (!signal.aborted) {
    const report = `[feed-program-catchup] granjas=${result.scanned} fallos=${result.failures}`;
    if (result.failures > 0) logger.warn(report);
    else logger.info(report);
  }
}

async function main() {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) throw new Error("CRON_SECRET requerido");
  const target = new URL(process.env.FEED_PROGRAM_URL || DEFAULT_URL);
  const internalHttp = target.protocol === "http:" && (
    (target.hostname === "app" && target.port === "3000") ||
    (process.env.NODE_ENV !== "production" && ["127.0.0.1", "localhost", "[::1]"].includes(target.hostname))
  );
  if (
    (!internalHttp && target.protocol !== "https:") ||
    target.username || target.password || target.search || target.hash ||
    target.pathname !== "/api/cron/feed-program-catchup"
  ) throw new Error("URL del catchup inválida");

  const controller = new AbortController();
  process.once("SIGINT", () => controller.abort());
  process.once("SIGTERM", () => controller.abort());
  const interval = Number(process.env.FEED_PROGRAM_INTERVAL_MINUTES);
  const intervalMs = Number.isSafeInteger(interval) && interval >= 1 && interval <= 1440 ? interval * 60_000 : INTERVAL_MS;
  while (!controller.signal.aborted) {
    try {
      await runFeedProgramCatchupCycle({ target, secret, signal: controller.signal });
    } catch (error) {
      if (!controller.signal.aborted) console.error("[feed-program-catchup] No se completó el ciclo:", error.message);
    }
    await sleep(intervalMs, undefined, { signal: controller.signal }).catch((error) => {
      if (error.name !== "AbortError") throw error;
    });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}