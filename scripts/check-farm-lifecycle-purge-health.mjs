import fs from "node:fs";
const stateFile = process.env.FARM_LIFECYCLE_PURGE_STATE_FILE || "/var/lib/iwagranja-farm-lifecycle/last-success.json";
try {
  const state = JSON.parse(fs.readFileSync(stateFile, "utf8"));
  const lastSuccess = Date.parse(state.lastSuccessfulAt);
  const ageMs = Date.now() - lastSuccess;
  if (!Number.isFinite(lastSuccess) || ageMs < 0 || ageMs > 48 * 60 * 60 * 1000) process.exit(1);
} catch {
  process.exit(1);
}
