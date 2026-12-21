/** Build-time offline manifest: precache the exact static assets produced by Vite. */
import { createReadStream } from "node:fs";
import { createHash } from "node:crypto";
import { copyFile, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join, relative, dirname, sep } from "node:path";
import { isGagResource } from "./gag-cache.mjs";
import { gagWarmPlan } from "./gag-warm-plan.mjs";
import { renderGameWorker } from "./game-worker-template.mjs";

const workspace = dirname(dirname(fileURLToPath(import.meta.url)));
const output = join(workspace, "apps", "web", "dist");
// GitHub Pages serves 404.html for deep links; Cloudflare Pages handles SPA routes without it.
if (process.env.GITHUB_PAGES === "true") {
  await copyFile(join(output, "index.html"), join(output, "404.html"));
} else {
  await rm(join(output, "404.html"), { force: true });
}
const assets = [];
async function scan(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) await scan(path);
    else {
      const name = relative(output, path).split(sep).join("/");
      // The room transport bundle is cached so a room link never waits on the network for it.
      if (!name.startsWith("street-view-lab/") && name !== "sw.js") assets.push(name);
    }
  }
}
await scan(output);
if (!assets.includes("index.html")) throw new Error("Vite index.html missing");
const roster = JSON.parse(await readFile(join(output, "characters", "index.json"), "utf8"));
async function validateWardrobePreview(id, model) {
  const mesh = await readFile(join(output, "wardrobe-starter", model));
  const posters = await Promise.all(
    ["", "desktop"].map((folder) =>
      readFile(join(output, "wardrobe-posters", folder, id + ".webp")),
    ),
  );
  if (
    mesh.length > 350_000 ||
    mesh.toString("ascii", 0, 4) !== "glTF" ||
    mesh.readUInt32LE(8) !== mesh.length ||
    posters.some(
      (poster) =>
        poster.length > 45_000 ||
        poster.toString("ascii", 0, 4) !== "RIFF" ||
        poster.toString("ascii", 8, 12) !== "WEBP",
    )
  ) {
    throw new Error("Invalid or over-budget first-paint wardrobe asset: " + id);
  }
}
for (const character of roster) {
  const portrait = await readFile(join(output, character.src));
  const model =
    character.id === "classic"
      ? "classic.glb"
      : character.src
          .split("/")
          .at(-1)
          .replace(/\.png$/, ".glb");
  const glb = await readFile(join(output, "gopher", model));
  await validateWardrobePreview(character.id, model);
  if (
    !portrait.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex")) ||
    glb.subarray(0, 4).toString() !== "glTF" ||
    glb.readUInt32LE(8) !== glb.length
  ) {
    throw new Error(
      "3D character or portrait missing bytes: " + character.id + ". Run git lfs pull.",
    );
  }
}
for (const scene of ["forest", "street", "empire", "summit"]) {
  const image = await readFile(join(output, "launch-scenes", scene + "-360.webp"));
  if (image.toString("ascii", 0, 4) !== "RIFF" || image.toString("ascii", 8, 12) !== "WEBP")
    throw new Error("Launch-scene sky is invalid or exceeds 256 KiB: " + scene + ".");
}
// The install must not bypass the turntable's network budget.
const deferredArt = (name) =>
  name.startsWith("telemetry/") ||
  name.startsWith("landing-scenes/") ||
  name.startsWith("audio/") ||
  name.startsWith("wardrobe-posters/") ||
  name.startsWith("wardrobe-starter/") ||
  (name.startsWith("gopher/") && name.endsWith(".glb")) ||
  (name.startsWith("mapillary-scenes/") && name.endsWith(".webp")) ||
  (name.startsWith("launch-scenes/") && name.endsWith("-360.webp"));
const keepPreview = new Set([
  "wardrobe-posters/classic.webp",
  "wardrobe-posters/desktop/classic.webp",
  "wardrobe-starter/classic.glb",
  "wardrobe-starter/02-pilot.glb",
  "wardrobe-starter/03-engineer.glb",
  "wardrobe-starter/19-pirate.glb",
  "wardrobe-starter/20-athlete.glb",
  "mapillary-scenes/times-square.webp",
  "launch-scenes/street-360.webp",
]);
const files = assets
  .sort()
  // Leave the legacy URL available for older open tabs, but new builds pin and cache the hashed SDK.
  .filter(
    (name) =>
      name !== "vendor/rtchat.esm.min.js" &&
      !isGagResource(name) &&
      (!deferredArt(name) || keepPreview.has(name)),
  )
  .map((name) => "./" + name);
const hash = createHash("sha256");
// A worker-only fix must not share a cache with the active worker.
hash.update(await readFile(fileURLToPath(import.meta.url)));
hash.update(await readFile(new URL("./game-worker-template.mjs", import.meta.url)));
hash.update(await readFile(new URL("./gag-cache.mjs", import.meta.url)));
hash.update(await readFile(new URL("./gag-warm-plan.mjs", import.meta.url)));
for (const name of assets.sort()) {
  hash.update(name);
  for await (const bytes of createReadStream(join(output, name))) hash.update(bytes);
}
const version = "gopher-" + hash.digest("hex").slice(0, 16);
// Losing a poster or map tile must not hold the installed app on an older build.
const essential = (name) =>
  name === "./index.html" ||
  name === "./creator-packs.html" ||
  /^\.\/assets\/.*\.(js|css)$/.test(name);
const coreFiles = files.filter(essential);
const optionalFiles = files.filter((name) => !essential(name));
const indexHTML = await readFile(join(output, "index.html"), "utf8");
// This URL is excluded by even the older workers. Load fresh HTML, then let the game
// begin at its regular address without requiring a second navigation through that worker.
const repair = join(output, "street-view-lab", "play-online.html");
await mkdir(dirname(repair), { recursive: true });
const resumeRoom = `<script>
  (() => {
    const base = new URL("../", location.href);
    const params = new URL(location.href).searchParams;
    const resume = params.get("resume");
    let target = base;
    try {
      const room = resume && new URL(resume, base);
      const lab = new URL("street-view-lab/", base);
      if (room && room.origin === base.origin && room.pathname.startsWith(base.pathname) &&
          !room.pathname.startsWith(lab.pathname)) target = room;
    } catch {
      // A malformed retry URL opens the home screen rather than navigating away.
    }
    document.documentElement.setAttribute("data-boot-recovery", "");
    const reason = params.get("reason");
    if (reason) document.documentElement.setAttribute("data-boot-reason", reason);
    history.replaceState(null, "", target);
  })();
</script>`;
await writeFile(repair, indexHTML.replace("<head>", "<head>" + resumeRoom));
const appEntry = indexHTML.match(/<script type="module" crossorigin src="([^"]+)"/)?.[1];
if (!appEntry) throw new Error("Vite app entry is missing from index.html");
const revision =
  indexHTML.match(/<meta name="gopher-build-revision" content="([a-f0-9]{40,64})"/)?.[1] ?? null;
if (revision)
  await writeFile(
    join(output, "street-view-lab", "current-build.json"),
    JSON.stringify({ revision }),
  );
const worker = renderGameWorker({
  version,
  coreFiles,
  optionalFiles,
  appEntry,
  revision,
  warmGags: gagWarmPlan(assets),
});
await writeFile(join(output, "sw.js"), worker);
console.log("Prepared offline cache " + version + " with " + files.length + " assets");
