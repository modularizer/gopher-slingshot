/** Two-word entry point for the collector; the container is replaceable, its data volume isn't. */
import { spawn, spawnSync } from "node:child_process";
import { setTimeout as pause } from "node:timers/promises";
import { existsSync, lstatSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { ownerPaths } from "./owner-paths.mjs";
import { feedbackOrigins, historyEnrollmentFile, historyToken } from "./feedback-wire.mjs";

const name = "gopher-telemetry";
const image = `${name}:latest`;
const dashboardUrl = "http://127.0.0.1:7860/";
const dashboardPort = "127.0.0.1:7860:7860";
const directory = fileURLToPath(new URL("./", import.meta.url));
const checkout = fileURLToPath(new URL("../../", import.meta.url)).replace(/[/\\]$/, "");

function docker(args, capture = false) {
  const result = spawnSync("docker", args, {
    encoding: "utf8",
    stdio: capture ? ["ignore", "pipe", "pipe"] : "inherit",
  });
  if (result.error?.code === "ENOENT") throw new Error("Install Docker and start it first.");
  if (result.error) throw result.error;
  return result;
}

function run(args) {
  const result = docker(args);
  if (result.status !== 0) throw new Error(`Docker could not ${args.slice(0, 2).join(" ")}.`);
}

function inspectContainer(containerName = name) {
  const result = docker(["container", "inspect", containerName], true);
  if (result.status !== 0) {
    if (/no such (container|object)/i.test(result.stderr)) return;
    throw new Error(result.stderr.trim() || "Could not inspect the Docker container.");
  }
  return JSON.parse(result.stdout)[0];
}

function latestImage() {
  const result = docker(["image", "inspect", "--format", "{{.Id}}", image], true);
  if (result.status !== 0) throw new Error("Could not find the freshly built collector image.");
  return result.stdout.trim();
}

const ownerTarget = "/run/secrets/gopher-collector.pem";
const enrollmentTarget = "/run/secrets/gopher-enrollment";
function ownerSettings() {
  const { selected: keyFile, enrollmentDir } = ownerPaths(
    checkout,
    process.env.COLLECTOR_PRIVATE_KEY_FILE,
  );
  const enrollment = process.env.HISTORY_ENROLLMENT_KEY;
  if (!existsSync(keyFile) && !process.env.COLLECTOR_PRIVATE_KEY_FILE) return {};
  const keyStat = lstatSync(keyFile);
  if (!keyStat.isFile() || (keyStat.mode & 0o077) !== 0)
    throw new Error("Collector private key must be a regular file with mode 0600 or stricter.");
  if (enrollment && !historyToken(enrollment)) throw new Error("Invalid playtest enrollment key.");
  const path = join(enrollmentDir, ".env");
  let enrollmentFile;
  if (!enrollment) {
    let stat;
    try {
      stat = lstatSync(path);
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
    if (stat) {
      if (
        !stat.isFile() ||
        (stat.mode & 0o077) !== 0 ||
        !historyEnrollmentFile(readFileSync(path, "utf8"))
      )
        throw new Error("Invalid playtest enrollment file or file permissions.");
      enrollmentFile = path;
    }
  }
  return { keyFile, enrollment, enrollmentFile };
}

function alreadyCurrent(container, id, gameUrl, owner) {
  const currentUrl = container.Config.Env?.find((value) => value.startsWith("GAME_URL="));
  const bindings = container.HostConfig?.PortBindings?.["7860/tcp"] ?? [];
  const keyMount = container.Mounts?.find((mount) => mount.Destination === ownerTarget);
  const enrollmentMount = container.Mounts?.find((mount) => mount.Destination === enrollmentTarget);
  const currentEnrollment = container.Config.Env?.find((value) =>
    value.startsWith("HISTORY_ENROLLMENT_KEY="),
  );
  return (
    keyMount?.Source === owner.keyFile &&
    (!keyMount || keyMount.RW === false) &&
    enrollmentMount?.Source === owner.enrollmentFile &&
    (!enrollmentMount || enrollmentMount.RW === false) &&
    currentEnrollment ===
      (owner.enrollment ? "HISTORY_ENROLLMENT_KEY=" + owner.enrollment : undefined) &&
    container.Image === id &&
    (!gameUrl || `GAME_URL=${gameUrl}` === currentUrl) &&
    bindings.length === 1 &&
    bindings[0].HostIp === "127.0.0.1" &&
    bindings[0].HostPort === "7860"
  );
}

function start() {
  const existing = inspectContainer();
  const owner = ownerSettings();
  const knownImage = [name, image].includes(existing?.Config.Image);
  if (existing && !knownImage) {
    throw new Error(`A different container already uses the name ${name}; it was left alone.`);
  }
  if (
    existing &&
    !existing.Mounts?.some(({ Name, Destination }) => Name === name && Destination === "/data")
  ) {
    throw new Error(
      `The existing ${name} container has a different data mount; it was left alone.`,
    );
  }
  const savedUrl = existing?.Config.Env?.find((value) => value.startsWith("GAME_URL="))?.slice(9);
  const gameUrl = process.env.GAME_URL || savedUrl;
  run(["build", "-t", image, directory]);
  const id = latestImage();
  if (existing && alreadyCurrent(existing, id, gameUrl, owner)) {
    if (!existing.State.Running) run(["container", "start", name]);
    return;
  }
  if (existing) {
    if (existing.State.Running) run(["container", "stop", name]);
    run(["container", "rm", name]);
  }
  run([
    "run",
    "-d",
    "--init",
    "--name",
    name,
    "--restart",
    "unless-stopped",
    "--shm-size=256m",
    "-p",
    dashboardPort,
    "-v",
    `${name}:/data`,
    ...(gameUrl ? ["-e", `GAME_URL=${gameUrl}`] : []),
    ...(owner.keyFile
      ? [
          "--mount",
          `type=bind,src=${owner.keyFile},dst=${ownerTarget},readonly`,
          "--tmpfs",
          "/run/collector-secret:rw,noexec,nosuid,nodev,mode=0700,size=64k",
          "--user",
          "0:0",
          "--entrypoint",
          "/app/owner-entry.sh",
        ]
      : []),
    ...(owner.enrollmentFile
      ? ["--mount", `type=bind,src=${owner.enrollmentFile},dst=${enrollmentTarget},readonly`]
      : []),
    ...(owner.enrollment ? ["-e", "HISTORY_ENROLLMENT_KEY"] : []),
    image,
    ...(owner.keyFile
      ? ["flock", "--no-fork", "--nonblock", "/data/.collector.lock", "node", "collect.mjs"]
      : []),
  ]);
}

function startFeedback() {
  const originList = [...feedbackOrigins(process.env.FEEDBACK_ORIGINS)].join(",");
  const feedbackName = "gopher-feedback";
  const enrollment = process.env.HISTORY_ENROLLMENT_KEY;
  if (enrollment && !historyToken(enrollment))
    throw new Error(
      "Use a long, random playtest enrollment key (32–128 alphanumeric, dash, or underscore characters).",
    );
  const environment = `FEEDBACK_ORIGINS=${originList}`;
  const existing = inspectContainer(feedbackName);
  if (existing) {
    const ourImage = [name, image].includes(existing.Config.Image);
    const ourVolume = existing.Mounts?.some(
      ({ Name, Destination }) => Name === name && Destination === "/data",
    );
    if (!ourImage || !ourVolume || existing.Config.Cmd?.join(" ") !== "node feedback.mjs") {
      throw new Error(
        `A different container already uses the name ${feedbackName}; it was left alone.`,
      );
    }
    const bindings = existing.HostConfig?.PortBindings?.["7861/tcp"] ?? [];
    const loopback =
      bindings.length === 1 &&
      bindings[0].HostIp === "127.0.0.1" &&
      bindings[0].HostPort === "7861";
    if (
      loopback &&
      existing.Image === latestImage() &&
      existing.Config.Env?.includes(environment) &&
      existing.Config.Env?.find((value) => value.startsWith("HISTORY_ENROLLMENT_KEY=")) ===
        (enrollment ? "HISTORY_ENROLLMENT_KEY=" + enrollment : undefined)
    ) {
      if (!existing.State.Running) run(["container", "start", feedbackName]);
      console.log("Private feedback is bound to host loopback on port 7861.");
      return;
    }
    if (existing.State.Running) run(["container", "stop", feedbackName]);
    run(["container", "rm", feedbackName]);
  }
  run([
    "run",
    "-d",
    "--init",
    "--name",
    feedbackName,
    "--restart",
    "unless-stopped",
    "-v",
    `${name}:/data`,
    "-p",
    "127.0.0.1:7861:7861",
    "-e",
    "FEEDBACK_ENABLED=1",
    "-e",
    "LEGACY_DEV_FEEDBACK=1",
    "-e",
    "FEEDBACK_HOST=0.0.0.0",
    "-e",
    environment,
    ...(enrollment ? ["-e", "HISTORY_ENROLLMENT_KEY"] : []),
    image,
    "node",
    "feedback.mjs",
  ]);
  console.log("Private feedback is bound to host loopback on port 7861.");
}

function browserCommand() {
  if (process.platform === "darwin") return ["open", [dashboardUrl]];
  if (process.platform === "win32")
    return ["rundll32.exe", ["url.dll,FileProtocolHandler", dashboardUrl]];
  if (process.env.DISPLAY || process.env.WAYLAND_DISPLAY) return ["xdg-open", [dashboardUrl]];
}

async function probeDashboard() {
  const request = new AbortController();
  let timer;
  const expires = new Promise((resolve) => {
    // Keep a referenced deadline around both fetch and the body read. Node can exit
    // with code 13 if a pending request has only unreferenced timers during top-level await.
    timer = setTimeout(() => {
      request.abort();
      resolve(false);
    }, 700);
  });
  const check = fetch(dashboardUrl + "health", {
    signal: request.signal,
    redirect: "error",
  }).then(
    async (response) => response.ok && (await response.text()) === "gopher-telemetry-dashboard",
    () => false,
  );
  try {
    return await Promise.race([check, expires]);
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

async function dashboardReady() {
  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline) {
    if (await probeDashboard()) return true;
    await pause(300);
  }
  return false;
}

async function openDashboard() {
  console.log(`Collector dashboard: ${dashboardUrl}`);
  if (process.argv.includes("--no-open")) return;
  const command = browserCommand();
  if (!command) return;
  if (!(await dashboardReady())) {
    console.warn(
      "The dashboard is not ready yet. Open the link above or check docker logs gopher-telemetry.",
    );
    return;
  }
  const [program, args] = command;
  const child = spawn(program, args, { detached: true, stdio: "ignore", windowsHide: true });
  child.on("error", () => console.warn("Could not open a browser. Use the dashboard link above."));
  child.unref();
}

try {
  if (process.argv[2] === "report") run(["exec", name, "node", "collect.mjs", "--report"]);
  else {
    start();
    await openDashboard();
    if (process.env.FEEDBACK_ENABLED === "1" && process.env.LEGACY_DEV_FEEDBACK === "1")
      startFeedback();
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
