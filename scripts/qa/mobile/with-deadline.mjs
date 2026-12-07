/** Bound a native automation command, including driver subprocesses, on Unix CI runners. */
import { spawn } from "node:child_process";
const [seconds, command, ...args] = process.argv.slice(2);
const duration = Number(seconds) * 1000;
if (!command || !Number.isFinite(duration) || duration <= 0) {
  console.error("Usage: node with-deadline.mjs <seconds> <command> [args]");
  process.exit(2);
}
const child = spawn(command, args, { detached: true, stdio: "inherit" });
let expired = false;
let forced;
function stop(signal) {
  if (!child.pid) return;
  try {
    process.kill(-child.pid, signal);
  } catch (error) {
    if (error.code !== "ESRCH") console.error("Could not stop driver:", error.code);
  }
}
const timer = setTimeout(() => {
  expired = true;
  console.error(
    `Native automation exceeded ${seconds}s. Stopping driver and preserving artifacts.`,
  );
  stop("SIGTERM");
  forced = setTimeout(() => stop("SIGKILL"), 4000);
  forced.unref();
}, duration);
child.on("error", (error) => {
  clearTimeout(timer);
  console.error("Could not start driver:", error.code);
  process.exitCode = 127;
});
child.on("exit", (code) => {
  clearTimeout(timer);
  if (forced) {
    clearTimeout(forced);
    stop("SIGKILL");
  }
  process.exitCode = expired ? 124 : (code ?? 1);
});
