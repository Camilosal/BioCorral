import fs from "node:fs";
import path from "node:path";

const target = process.env.FARM_LIFECYCLE_PURGE_URL || "http://app:3000/api/cron/farm-lifecycle-purge";
const secret = process.env.CRON_SECRET || "";
const executeEnabled = process.env.FARM_LIFECYCLE_PURGE_DRY_RUN === "false";
const stateFile = process.env.FARM_LIFECYCLE_PURGE_STATE_FILE || "/var/lib/iwagranja-farm-lifecycle/last-success.json";
const oneShot = process.env.FARM_LIFECYCLE_PURGE_RUN_ONCE === "true";
const intervalMs = 24 * 60 * 60 * 1000;
const retryMs = 15 * 60 * 1000;
const timeoutMs = 11 * 60 * 1000;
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
    console.error("[ALERT][farm-lifecycle-purge] CRON_SECRET no configurado; no se ejecuta la revisión.");
    return false;
  }
  running = true;
  try {
    const previousSuccess = readLastSuccess();
    if (previousSuccess && Date.now() - previousSuccess.timestamp > 48 * 60 * 60 * 1000) {
      console.error("[ALERT][farm-lifecycle-purge] La última ejecución correcta supera 48 horas.");
    }

    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const headers = { Authorization: `Bearer ${secret}`, Accept: "application/json" };
        if (executeEnabled) headers["X-IwaGranja-Farm-Purge-Mode"] = "execute";
        const response = await fetch(target, { method: "POST", headers, signal: controller.signal });
        const result = await response.json();
        if (!response.ok || result?.ok !== true) {
          throw new Error(`HTTP ${response.status}: ${JSON.stringify({ mode: result?.mode, processed: result?.processed })}`);
        }
        writeLastSuccess(executeEnabled ? "execute" : "dry_run");
        console.info("[farm-lifecycle-purge] " + JSON.stringify({
          at: new Date().toISOString(), mode: executeEnabled ? "execute" : "dry_run", processed: result.processed,
        }));
        return true;
      } catch (error) {
        if (attempt === maxAttempts - 1) {
          console.error("[ALERT][farm-lifecycle-purge] No se completó el ciclo:",
            error instanceof Error ? error.message.slice(0, 300) : "Error desconocido");
          return false;
        }
        const delayMs = Math.min(30_000, 5_000 * 2 ** attempt);
        console.warn(`[farm-lifecycle-purge] intento ${attempt + 1} fallido; reintento en ${delayMs / 1000}s.`);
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
