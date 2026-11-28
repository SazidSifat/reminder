import { spawn } from "child_process";

const mode = process.argv[2] === "start" ? "start" : "dev";
const webCmd = mode === "start" ? "start" : "dev";

console.log(`[daily-noor] Starting web (${webCmd}) + worker together...`);

const webProc = spawn("pnpm", [webCmd], {
  stdio: "inherit",
  env: process.env,
});

const workerProc = spawn("pnpm", ["worker"], {
  stdio: "inherit",
  env: process.env,
});

let shuttingDown = false;

function shutdown(signal: NodeJS.Signals | "EXIT", exitCode = 0) {
  if (shuttingDown) return;
  shuttingDown = true;

  if (!webProc.killed) webProc.kill(signal === "EXIT" ? "SIGTERM" : signal);
  if (!workerProc.killed) workerProc.kill(signal === "EXIT" ? "SIGTERM" : signal);

  setTimeout(() => {
    process.exit(exitCode);
  }, 300);
}

webProc.on("exit", (code) => {
  if (!shuttingDown) {
    console.error(`[daily-noor] Web process exited with code ${code ?? 0}`);
    shutdown("EXIT", code ?? 1);
  }
});

workerProc.on("exit", (code) => {
  if (!shuttingDown) {
    console.error(`[daily-noor] Worker process exited with code ${code ?? 0}`);
    shutdown("EXIT", code ?? 1);
  }
});

process.on("SIGINT", () => shutdown("SIGINT", 0));
process.on("SIGTERM", () => shutdown("SIGTERM", 0));
