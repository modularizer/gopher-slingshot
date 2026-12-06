/** Two-word entry point for the collector; the container is replaceable, its data volume isn't. */
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const name = "gopher-telemetry";
const image = `${name}:latest`;
const directory = fileURLToPath(new URL("./", import.meta.url));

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

function inspectContainer() {
  const result = docker(["container", "inspect", name], true);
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

function alreadyCurrent(container, id, gameUrl) {
  const currentUrl = container.Config.Env?.find((value) => value.startsWith("GAME_URL="));
  return container.Image === id && (gameUrl ? `GAME_URL=${gameUrl}` === currentUrl : true);
}

function start() {
  const existing = inspectContainer();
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
  if (existing && alreadyCurrent(existing, id, gameUrl)) {
    if (!existing.State.Running) run(["container", "start", name]);
    console.log("Telemetry collector is running. See counts with pnpm telemetry:report.");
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
    "-v",
    `${name}:/data`,
    ...(gameUrl ? ["-e", `GAME_URL=${gameUrl}`] : []),
    image,
  ]);
  console.log("Telemetry collector is running. See counts with pnpm telemetry:report.");
}

try {
  if (process.argv[2] === "report") run(["exec", name, "node", "collect.mjs", "--report"]);
  else start();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
