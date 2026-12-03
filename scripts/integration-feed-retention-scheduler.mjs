import fs from "node:fs";
import path from "node:path";

const target = process.env.INTEGRATION_FEED_RETENTION_URL ||
  "http://app:3000/api/cron/integration-feed-retention";
const secret = process.env.CRON_SECRET || "";
const dryRun = process.env.INTEGRATION_FEED_RETENTION_DRY_RUN !== "false";
const stateFile = process.env.INTEGRATION_FEED_RETENTION_STATE_FILE ||
  "/var/lib/iwagranja-retention/last-success.json";
const oneShot = process.env.INTEGRATION_FEED_RETENTION_RUN_ONCE === "true";
const intervalMs = 24 * 60 * 60 * 1000;
const retryMs = 15 * 60 * 1000;
const timeoutMs = 10 * 60 * 1000;
const maxAttempts = 5;
let running = false;

function readLastSuccess() {
  try {
    const state = JSON.parse(fs.readFileSync(stateFile, "utf8"));
    const timestamp = Date.parse(state.lastSuccessfulAt);
    return Number.isFinite(timestamp) ? { timestamp, mode: state.mode } : null;
  } catch {
    return null;
  }
}

function writeLastSuccess(mode) {
  fs.mkdirSync(path.dirname(stateFile), { recursive: true });
  const temporaryFile = `${stateFile}.${process.pid}.tmp`;
  fs.writeFileSync(temporaryFile, JSON.stringify({ lastSuccessfulAt: new Date().toISOString(), mode }) + "\n", {
    encoding: "utf8",
    mode: 0o600,
  });
  fs.renameSync(temporaryFile, stateFile);
}

async function runCycle() {
  if (running) return false;
  if (!secret) {
    console.error("[ALERT][integration-feed-retention] CRON_SECRET no configurado; no se ejecuta la retención.");
    return false;
  }
  running = true;
  try {
    const previousSuccess = readLastSuccess();
    if (previousSuccess && Date.now() - previousSuccess.timestamp > 48 * 60 * 60 * 1000) {
      console.error("[ALERT][integration-feed-retention] La última ejecución correcta supera 48 horas.");
    }

    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const response = await fetch(target, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${secret}`,
            Accept: "application/json",
            "X-IwaGranja-Retention-Mode": dryRun ? "dry-run" : "execute",
          },
          signal: controller.signal,
        });
        const bodyText = await response.text();
        const result = JSON.parse(bodyText);
        if (!response.ok || result?.ok !== true) {
          throw new Error(`HTTP ${response.status}: ${JSON.stringify({
            ok: result?.ok,
            farmsProcessed: result?.farmsProcessed,
            farmsFailed: result?.farmsFailed,
            rowsWouldPrune: result?.rowsWouldPrune,
          })}`);
        }
        writeLastSuccess(dryRun ? "dry-run" : "execute");
        console.info("[integration-feed-retention] " + JSON.stringify({
          at: new Date().toISOString(),
          mode: dryRun ? "dry-run" : "execute",
          retentionDays: result.retentionDays,
          farmsProcessed: result.farmsProcessed,
          rowsWouldPrune: result.rowsWouldPrune,
          rowsPruned: result.rowsPruned,
        }));
        return true;
      } catch (error) {
        if (attempt === maxAttempts - 1) {
          console.error("[ALERT][integration-feed-retention] No se completó el ciclo:",
            error instanceof Error ? error.message.slice(0, 500) : "Error desconocido");
          return false;
        }
        const delayMs = Math.min(30_000, 5_000 * 2 ** attempt);
        console.warn(`[integration-feed-retention] intento ${attempt + 1} fallido; reintento en ${delayMs / 1000}s.`);
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      } finally {
        clearTimeout(timeout);
      }
    }
    return false;
  } finally {
    running = false;
  }
}

if (oneShot) {
  process.exitCode = (await runCycle()) ? 0 : 1;
} else {
  async function tick() {
    const ok = await runCycle();
    setTimeout(() => void tick(), ok ? intervalMs : retryMs);
  }
  setTimeout(() => void tick(), 30_000);
}
