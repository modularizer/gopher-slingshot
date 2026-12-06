/** Build-time offline manifest: precache the exact static assets produced by Vite. */
import { createHash } from "node:crypto";
import { copyFile, mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join, relative, dirname, sep } from "node:path";

const workspace = dirname(dirname(fileURLToPath(import.meta.url)));
const output = join(workspace, "apps", "web", "dist");
// A first visit to a named room needs a shell even without a service worker.
await copyFile(join(output, "index.html"), join(output, "404.html"));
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
  .filter((name) => !deferredArt(name) || keepPreview.has(name))
  .map((name) => "./" + name);
const hash = createHash("sha256");
// A worker-only fix must not share a cache with the active worker.
hash.update(await readFile(fileURLToPath(import.meta.url)));
for (const name of assets.sort()) {
  hash.update(name);
  hash.update(await readFile(join(output, name)));
}
const version = "gopher-" + hash.digest("hex").slice(0, 16);
// Losing a poster or map tile must not hold the installed app on an older build.
const essential = (name) => name === "./index.html" || /^\.\/assets\/.*\.(js|css)$/.test(name);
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
    const resume = new URL(location.href).searchParams.get("resume");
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
    history.replaceState(null, "", target);
  })();
</script>`;
await writeFile(repair, indexHTML.replace("<head>", "<head>" + resumeRoom));
const appEntry = indexHTML.match(/<script type="module" crossorigin src="([^"]+)"/)?.[1];
if (!appEntry) throw new Error("Vite app entry is missing from index.html");
const worker = `/* Generated from the actual production build; do not edit directly. */
const CACHE = ${JSON.stringify(version)};
const CORE = ${JSON.stringify(coreFiles)};
const OPTIONAL = ${JSON.stringify(optionalFiles)};
const APP_ENTRY = ${JSON.stringify(appEntry)};
let precedingCache;
const requestFor = (file, options = {}) =>
  new Request(new URL(file, self.registration.scope), options);
async function cacheCore(cache, file) {
  const request = requestFor(file, { cache: "reload" });
  const response = await fetch(request);
  if (!response.ok) throw new Error("Could not install " + file + ": " + response.status);
  const type = response.headers.get("content-type") || "";
  const expected = file.endsWith(".js") ? /javascript|ecmascript/i :
    file.endsWith(".css") ? /text\\/css/i : /text\\/html/i;
  if (!expected.test(type)) throw new Error("Invalid file returned for " + file + ".");
  // A CDN can briefly serve the old HTML beside the new worker. Never cache that mixed build.
  if (file === "./index.html" && !(await response.clone().text()).includes(APP_ENTRY)) {
    throw new Error("The new game HTML has not reached this device yet.");
  }
  await cache.put(request, response);
}
async function installCore(cache) {
  for (let offset = 0; offset < CORE.length; offset += 4) {
    const batch = CORE.slice(offset, offset + 4);
    const results = await Promise.allSettled(batch.map((file) => cacheCore(cache, file)));
    const retry = batch.filter((_, idx) => results[idx].status === "rejected");
    if (!retry.length) continue;
    await new Promise((resolve) => setTimeout(resolve, 400));
    await Promise.all(retry.map((file) => cacheCore(cache, file)));
  }
}
async function warmOffline(cache) {
  const deadline = new AbortController();
  const timeout = setTimeout(() => deadline.abort(), 12_000);
  try {
    for (let offset = 0; offset < OPTIONAL.length && !deadline.signal.aborted; offset += 4) {
      const batch = OPTIONAL.slice(offset, offset + 4);
      await Promise.allSettled(batch.map((file) =>
        cache.add(requestFor(file, { priority: "low", signal: deadline.signal }))
      ));
    }
  } finally {
    clearTimeout(timeout);
  }
}
self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    try {
      await installCore(cache);
      await warmOffline(cache);
      await self.skipWaiting();
    } catch (error) {
      await caches.delete(CACHE);
      throw error;
    }
  })());
});
async function keepPreviousBuild() {
  // Existing pages may still need their own hashed chunks while the new worker takes over.
  const keys = await caches.keys();
  const prior = keys.filter((key) => key.startsWith("gopher-") && key !== CACHE);
  precedingCache = prior.at(-1);
  await Promise.all(prior.slice(0, -1).map((key) => caches.delete(key)));
}
async function previousAsset(request, url) {
  const assets = new URL("./assets/", self.registration.scope);
  if (!url.pathname.startsWith(assets.pathname) || !/[-.][A-Za-z0-9_-]{8}\\.(js|css)$/.test(url.pathname)) return;
  const previous = precedingCache ?? (await caches.keys())
    .filter((key) => key.startsWith("gopher-") && key !== CACHE).at(-1);
  if (previous) return (await caches.open(previous)).match(request, { ignoreVary: true });
}
self.addEventListener("activate", (event) => {
  event.waitUntil(keepPreviousBuild().then(() => self.clients.claim()));
});
self.addEventListener("message", (event) => {
  if (event.data === "GOPHER_ACTIVATE_UPDATE") event.waitUntil(self.skipWaiting());
});
self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  const lab = new URL("./street-view-lab/", self.registration.scope);
  if (url.pathname.startsWith(lab.pathname)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const viewer = new URL("./viewer.html", self.registration.scope);
    const lookup = request.mode !== "navigate"
      ? request
      : new URL(request.url).pathname === viewer.pathname
        ? viewer
        : new URL("./index.html", self.registration.scope);
    // New README links already bypass the worker. Older guide links need the latest app
    // shell before a cached build without the guide can interpret them as a room.
    if (request.mode === "navigate" && url.searchParams.get("guide") === "1") {
      try {
        const fresh = await fetch(request, { cache: "no-cache" });
        if (fresh.ok) return fresh;
      } catch {
        // An installed guide remains readable offline.
      }
    }
    // This cache serves this install's static files, including the matching hashed JS and GLBs.
    const installed = await cache.match(lookup, { ignoreVary: true });
    if (installed) return installed;
    if (request.mode !== "navigate") {
      const previous = await previousAsset(request, url);
      if (previous) return previous;
    }
    const response = await fetch(request);
    const inFolder = (folder) => url.pathname.startsWith(new URL(folder, self.registration.scope).pathname);
    const deferredArt = inFolder("./landing-scenes/") || inFolder("./wardrobe-posters/") || inFolder("./wardrobe-starter/") ||
      (inFolder("./audio/") && url.pathname.endsWith(".mp3")) ||
      (inFolder("./gopher/") && url.pathname.endsWith(".glb")) ||
      (inFolder("./mapillary-scenes/") && url.pathname.endsWith(".webp")) ||
      (inFolder("./launch-scenes/") && url.pathname.endsWith("-360.webp"));
    if (deferredArt && response.ok) await cache.put(request, response.clone()).catch(() => {});
    return response;
  })());
});
`;
await writeFile(join(output, "sw.js"), worker);
console.log("Prepared offline cache " + version + " with " + files.length + " assets");
