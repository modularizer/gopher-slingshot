/** Count only recognized game resources and cache entries, never copy a resource URL into reports. */
export type AssetKind = "model" | "pano";

export function diagnosticAssetKind(address: string, base: URL): AssetKind | undefined {
  let url: URL;
  try {
    url = new URL(address, base);
  } catch {
    return undefined;
  }
  if (url.origin !== base.origin) return providerAsset(url);
  if (!url.pathname.startsWith(base.pathname)) return;
  const path = url.pathname.slice(base.pathname.length);
  if (/^(gopher|wardrobe-starter|wardrobe-replay)\/.+\.glb$/i.test(path)) return "model";
  if (/^(launch-scenes|landing-scenes|mapillary-scenes)\/.+\.(webp|png|jpe?g)$/i.test(path))
    return "pano";
  return undefined;
}

/** Recognize requests for provider imagery, not metadata or provider web pages. */
function providerAsset(url: URL): AssetKind | undefined {
  if (url.hostname === "tile.googleapis.com" && url.pathname.startsWith("/v1/streetview/tiles/"))
    return "pano";
  if (/(^|\.)(fbcdn\.net|fbsbx\.com)$/.test(url.hostname) && url.pathname.startsWith("/v/"))
    return "pano";
  return undefined;
}

type Resource = Pick<
  PerformanceResourceTiming,
  "name" | "duration" | "transferSize" | "encodedBodySize"
>;

interface Counts {
  observed: number;
  cacheLike: number;
  timingMs: number | undefined;
}

const emptyCounts = (): Counts => ({ observed: 0, cacheLike: 0, timingMs: undefined });

export function summarizeAssetTimings(entries: readonly Resource[], base: URL) {
  const summary = { model: emptyCounts(), pano: emptyCounts() };
  for (const entry of entries) {
    const kind = diagnosticAssetKind(entry.name, base);
    if (!kind) continue;
    const count = summary[kind];
    count.observed += 1;
    if (entry.transferSize === 0 && entry.encodedBodySize > 0) count.cacheLike += 1;
    count.timingMs = Math.round(entry.duration);
  }
  return summary;
}

export async function countCachedAssets(base: URL) {
  if (typeof caches === "undefined") return;
  // Only game-managed service worker caches. Do not create caches or inspect response bodies.
  try {
    const keys = (await caches.keys()).filter((key) => /^gopher-[a-f\d]{16}$/.test(key));
    const counts = { model: 0, pano: 0 };
    for (const key of keys) {
      const requests = await (await caches.open(key)).keys();
      for (const { url } of requests) {
        const kind = diagnosticAssetKind(url, base);
        if (kind) counts[kind] += 1;
      }
    }
    return counts;
  } catch {
    return undefined;
  }
}
