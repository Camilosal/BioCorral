import { spawn } from "node:child_process";

const scripts = [
  "farm-lifecycle-purge-scheduler.mjs",
  "integration-feed-retention-scheduler.mjs",
  "subscription-expiry-scheduler.mjs",
  "feed-program-scheduler.mjs",
];

const children = new Set();
let stopping = false;
let deadline;

function stop(exitCode) {
  if (stopping) return;
  stopping = true;
  process.exitCode = exitCode;
  if (!children.size) return;

  deadline = setTimeout(() => {
    for (const child of children) child.kill("SIGKILL");
  }, 8_000);
  for (const child of children) child.kill("SIGTERM");
}

process.once("SIGTERM", () => stop(0));
process.once("SIGINT", () => stop(0));

for (const script of scripts) {
  const child = spawn(process.execPath, [`/app/scripts/${script}`], { stdio: "inherit" });
  children.add(child);
  child.once("error", (error) => {
    console.error(`[scheduler] No se pudo iniciar ${script}: ${error.message}`);
    stop(1);
  });
  child.once("close", (code, signal) => {
    children.delete(child);
    if (!stopping) {
      console.error(`[scheduler] ${script} terminó de forma inesperada (${signal ?? code})`);
      stop(1);
    }
    if (!children.size) clearTimeout(deadline);
  });
}
