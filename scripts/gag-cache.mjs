/** Shared build and worker policy: optional effects fetch only when requested. */
export function isGagResource(path) {
  return (
    /^assets\/gag-optional-[^/]+\.js$/.test(path) ||
    path.startsWith("gags/") ||
    /^gag-models\/dinosaurs\/[^/]+\.glb$/.test(path)
  );
}

export function renderGagCache() {
  return `
const isGagResource = ${isGagResource.toString()};
const GAG_CACHE_PREFIX = "optional-gopher-gags-";
const GAG_CACHE = GAG_CACHE_PREFIX + CACHE;
const GAG_BYTES = 2 * 1024 * 1024;
const GAG_ENTRIES = 8;
let savingGag = false;
function cacheableGag(response, script) {
  const type = response.headers.get("content-type") || "";
  const reported = Number(response.headers.get("content-length"));
  const noStore = /(?:^|,)\\s*no-store\\b/i.test(response.headers.get("cache-control") || "");
  return response.status === 200 && !response.redirected && !noStore &&
    response.body && !(reported > GAG_BYTES) &&
    (script ? /javascript|ecmascript/i.test(type) : !/text\\/html/i.test(type));
}
async function boundedGagBody(response) {
  const reader = response.body.getReader();
  const chunks = [];
  let bytes = 0, expired = false;
  const timer = setTimeout(() => {
    expired = true;
    void reader.cancel().catch(() => {});
  }, 5_000);
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (expired) return;
      if (done) break;
      bytes += value.byteLength;
      if (bytes > GAG_BYTES) return;
      chunks.push(value);
    }
    const headers = new Headers({ "content-length": String(bytes) });
    const type = response.headers.get("content-type");
    if (type) headers.set("content-type", type);
    return new Response(new Blob(chunks), { headers });
  } finally {
    clearTimeout(timer);
    // Tee cancellation may await playback; don't hold the cache slot for it.
    void reader.cancel().catch(() => {});
  }
}
async function storeGag(cache, request, response) {
  try {
    const body = await boundedGagBody(response);
    if (!body) return;
    const keys = await cache.keys();
    if (keys.some((entry) => entry.url === request.url)) return;
    for (const entry of keys.slice(0, Math.max(0, keys.length + 1 - GAG_ENTRIES))) {
      if (!(await cache.delete(entry))) return;
    }
    await cache.put(request, body);
  } catch {
    // Quota or unsupported storage never makes a playable asset unavailable.
  } finally {
    savingGag = false;
  }
}
async function fetchGag(request, script) {
  const lookup = (async () => {
    const cache = await caches.open(GAG_CACHE);
    return { cache, response: await cache.match(request) };
  })().catch(() => undefined);
  const found = await waitForCache(lookup, 120);
  if (found?.response) return { response: found.response };
  let response;
  try {
    response = await fetch(request);
  } catch (error) {
    const late = await waitForCache(lookup, 700);
    if (late?.response) return { response: late.response };
    throw error;
  }
  if (!found?.cache || savingGag || !cacheableGag(response, script)) return { response };
  savingGag = true;
  try {
    return { response, stored: storeGag(found.cache, request, response.clone()) };
  } catch {
    savingGag = false;
    return { response };
  }
}
function optionalGagRequest(event, url) {
  const scope = new URL(self.registration.scope).pathname;
  if (!url.pathname.startsWith(scope)) return false;
  const relative = url.pathname.slice(scope.length);
  if (!isGagResource(relative) || event.request.mode === "navigate") return false;
  // Partial files and query variants follow normal HTTP rules, outside this cache.
  if (url.search || event.request.headers.has("range")) return true;
  const result = fetchGag(event.request, relative.startsWith("assets/"));
  event.respondWith(result.then(({ response }) => response));
  event.waitUntil(result.then(({ stored }) => stored, () => {}));
  return true;
}
async function trimOldGags() {
  const names = (await caches.keys())
    .filter((name) => name.startsWith(GAG_CACHE_PREFIX) && name !== GAG_CACHE);
  await Promise.allSettled(names.map((name) => caches.delete(name)));
}
`;
}
