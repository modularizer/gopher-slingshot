/** Render the worker used by both production manifests and real-browser upgrade fixtures. */
import { renderGagCache } from "./gag-cache.mjs";

export function renderGameWorker({
  version,
  coreFiles,
  optionalFiles,
  appEntry,
  revision,
  warmGags = { starter: [], extras: [] },
}) {
  return `/* Generated from the actual production build; do not edit directly. */
const CACHE = ${JSON.stringify(version)};
const BUILD_REVISION = ${JSON.stringify(revision)};
const CORE = ${JSON.stringify(coreFiles)};
const OPTIONAL = ${JSON.stringify(optionalFiles)};
const APP_ENTRY = ${JSON.stringify(appEntry)};
let precedingCache;
let warming;
let starterJob;
const GAG_WARM = ${JSON.stringify(warmGags)};
${renderGagCache()}
const requestFor = (file, options = {}) =>
  new Request(new URL(file, self.registration.scope), options);
async function gameUpdatesPaused() {
  const policy = await caches.match(requestFor("./__game-update-preference"), {
    cacheName: "gopherslingshot-preferences-v1",
  });
  return policy ? (await policy.text()) === "pause" : false;
}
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
  let complete = true;
  try {
    for (let offset = 0; offset < OPTIONAL.length && !deadline.signal.aborted; offset += 4) {
      const batch = OPTIONAL.slice(offset, offset + 4);
      const result = await Promise.allSettled(batch.map((file) =>
        warmAsset(cache, file, deadline.signal)
      ));
      if (result.some((job) => job.status === "rejected")) complete = false;
    }
    return complete && !deadline.signal.aborted;
  } finally {
    clearTimeout(timeout);
  }
}
async function warmAsset(cache, file, signal) {
  const request = requestFor(file, { priority: "low", signal });
  if (!(await cache.match(request))) await cache.add(request);
}
function warmOnce(cache) {
  return warming ??= warmOffline(cache).catch(() => false).then((complete) => {
    if (!complete) warming = undefined;
    return complete;
  });
}
function warmStarterGags(extras) {
  if (starterJob) return starterJob.done;
  const controller = new AbortController();
  const signal = controller.signal;
  const deadline = setTimeout(() => controller.abort(), 14_000);
  const done = (async () => {
    const base = await caches.open(CACHE);
    if (signal.aborted || !(await warmOnce(base))) return;
    const files = extras ? GAG_WARM.starter.concat(GAG_WARM.extras) : GAG_WARM.starter;
    for (const path of files) {
      if (signal.aborted) break;
      const request = requestFor(path, { signal, priority: "low" });
      try {
        const { response, stored } = await fetchGag(request, true);
        // The optional cache writes its bounded clone; the warmup doesn't decode or execute this.
        void response.body?.cancel().catch(() => {});
        await stored;
      } catch {
        // Optional warming never delays an offline install or an active scene.
      }
    }
  })().catch(() => {}).finally(() => {
    clearTimeout(deadline);
    if (starterJob?.controller === controller) starterJob = undefined;
  });
  starterJob = { controller, done };
  return done;
}
self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    if (await gameUpdatesPaused()) throw new Error("Game updates are paused");
    const cache = await caches.open(CACHE);
    try {
      await installCore(cache);
      // On an update, a slow optional texture or video must not keep the old app running.
      // The new foreground client warms these after activation, once its own scene has started.
      if (!self.registration.active) await warmOnce(cache);
      if (await gameUpdatesPaused()) throw new Error("Game updates are paused");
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
  if (!url.pathname.startsWith(assets.pathname)) return;
  const name = url.pathname.slice(assets.pathname.length);
  if (!/^rtchat-[a-f0-9]{16}[.]js$/.test(name) && !/[-.][A-Za-z0-9_-]{8}\\.(js|css)$/.test(name)) return;
  const previous = precedingCache ?? (await caches.keys())
    .filter((key) => key.startsWith("gopher-") && key !== CACHE).at(-1);
  if (previous) return (await caches.open(previous)).match(request, { ignoreVary: true });
}
self.addEventListener("activate", (event) => {
  event.waitUntil(Promise.all([keepPreviousBuild(), waitForCache(trimOldGags().catch(() => {}), 500)])
    .then(() => self.clients.claim()));
});
self.addEventListener("message", (event) => {
  if (event.data === "GOPHER_ACTIVATE_UPDATE")
    event.waitUntil(gameUpdatesPaused().then((paused) => paused ? undefined : self.skipWaiting()));
  if (event.data === "GOPHER_WARM_OFFLINE") event.waitUntil(caches.open(CACHE).then(warmOnce));
  if (event.data?.type === "GOPHER_WARM_STARTER_GAGS")
    event.waitUntil(warmStarterGags(event.data.extras === true));
  if (event.data === "GOPHER_STOP_GAG_WARMING") starterJob?.controller.abort();
  if (event.data === "GOPHER_BUILD_REVISION" && event.ports[0]) {
    event.ports[0].postMessage(BUILD_REVISION);
  }
});
// An installed browser can leave a Cache Storage read pending instead of rejecting it.
function waitForCache(read, milliseconds) {
  let timer;
  return Promise.race([
    read,
    new Promise((resolve) => { timer = setTimeout(resolve, milliseconds); }),
  ]).finally(() => clearTimeout(timer));
}
async function readCached(request, url, lookup) {
  const cache = await caches.open(CACHE);
  const current = await cache.match(lookup, { ignoreVary: true });
  const installed = current ?? (request.mode === "navigate" ? undefined : await previousAsset(request, url));
  return { cache, installed };
}
function pageForNavigation(url) {
  const scope = self.registration.scope;
  for (const file of ["./viewer.html", "./creator-packs.html"]) {
    const page = new URL(file, scope);
    if (url.pathname === page.pathname) return page;
  }
  return new URL("./index.html", scope);
}
self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  const lab = new URL("./street-view-lab/", self.registration.scope);
  if (url.pathname.startsWith(lab.pathname)) return;
  if (optionalGagRequest(event, url)) return;
  event.respondWith((async () => {
    const lookup = request.mode === "navigate" ? pageForNavigation(url) : request;
    // Older workers need this network-first flag for guide and pack links.
    if (request.mode === "navigate" && url.searchParams.get("guide") === "1" && !(await gameUpdatesPaused())) {
      try {
        const fresh = await fetch(request, { cache: "no-cache" });
        if (fresh.ok) return fresh;
      } catch {
        // An installed guide remains readable offline.
      }
    }
    // This cache serves this install's static files, including the matching hashed JS and GLBs.
    const read = readCached(request, url, lookup).catch(() => undefined);
    const found = await waitForCache(read, 850);
    if (found?.installed) return found.installed;
    let response;
    try {
      response = await fetch(request);
    } catch (error) {
      // A slow disk can still be usable offline; give it one bounded second chance.
      const late = await waitForCache(read, 1_500);
      if (late?.installed) return late.installed;
      throw error;
    }
    const cache = found?.cache;
    const inFolder = (folder) => url.pathname.startsWith(new URL(folder, self.registration.scope).pathname);
    const deferredArt = inFolder("./telemetry/") || inFolder("./landing-scenes/") || inFolder("./wardrobe-posters/") || inFolder("./wardrobe-starter/") ||
      (inFolder("./audio/") && url.pathname.endsWith(".mp3")) ||
      (inFolder("./gopher/") && url.pathname.endsWith(".glb")) ||
      (inFolder("./mapillary-scenes/") && url.pathname.endsWith(".webp")) ||
      (inFolder("./launch-scenes/") && url.pathname.endsWith("-360.webp"));
    if (cache && deferredArt && response.ok) await cache.put(request, response.clone()).catch(() => {});
    return response;
  })());
});
`;
}
