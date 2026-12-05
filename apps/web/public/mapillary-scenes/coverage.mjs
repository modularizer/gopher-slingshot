/** Search Mapillary's panorama coverage points when a nearby-image query is too narrow. */
const z = 14;
const width = 2 ** z;
const radians = Math.PI / 180;
const maxTiles = 16;
const api = "https://tiles.mapillary.com/maps/vtp/mly1_public/2";
const latOf = (tileY) => Math.atan(Math.sinh(Math.PI * (1 - (2 * tileY) / width))) / radians;
const lonOf = (tileX) => (tileX / width) * 360 - 180;
const tileX = (lon) => Math.floor(((lon + 180) * width) / 360);
const tileY = (lat) =>
  Math.floor(((1 - Math.asinh(Math.tan(lat * radians)) / Math.PI) * width) / 2);
const clipLat = (lat) => Math.max(-85, Math.min(85, lat));
const clamp = (x, min, max) => Math.max(min, Math.min(max, x));

function coveringTiles(point, radius, separation) {
  const out = [];
  const centerX = tileX(point.longitude);
  const centerY = tileY(clipLat(point.latitude));
  // The request budget bounds the search even for intercontinental shots.
  // Keep the raw X for distance calculations across the antimeridian.
  for (let rawX = centerX - 4; rawX <= centerX + 4; rawX++) {
    const x = (rawX + width) % width;
    for (let y = Math.max(0, centerY - 4); y <= Math.min(width - 1, centerY + 4); y++) {
      const longitude = clamp(point.longitude, lonOf(rawX), lonOf(rawX + 1));
      const distance = separation(point, {
        longitude: ((longitude + 540) % 360) - 180,
        latitude: clamp(point.latitude, latOf(y + 1), latOf(y)),
      });
      if (distance <= radius) out.push({ x, y, distance });
    }
  }
  return out.sort((a, b) => a.distance - b.distance).slice(0, maxTiles);
}
async function tileCandidates({ x, y }, token, signal, point, radius, separation, decoder) {
  const url = new URL(api + "/" + z + "/" + x + "/" + y);
  url.searchParams.set("access_token", token);
  const response = await fetch(url, {
    signal,
    credentials: "omit",
    referrerPolicy: "no-referrer",
    redirect: "error",
  });
  if (!response.ok) return [];
  const data = await response.arrayBuffer();
  if (!data.byteLength || data.byteLength > 8 * 1024 * 1024) return [];
  const tile = new decoder.VectorTile(new decoder.PbfReader(new Uint8Array(data)));
  const images = tile.layers.image;
  if (!images) return [];
  const hits = [];
  for (let i = 0; i < images.length; i++) {
    const f = images.feature(i);
    if (f.properties.is_pano !== true) continue;
    const id = String(f.properties.id ?? f.id);
    if (!/^\d{6,24}$/.test(id)) continue;
    const [longitude, latitude] = f.toGeoJSON(x, y, z).geometry.coordinates;
    const distance = separation(point, { latitude, longitude });
    if (distance <= radius) hits.push({ id, distance });
  }
  return hits.sort((a, b) => a.distance - b.distance).slice(0, 6);
}
export async function closestCoverageIds(point, radius, token, signal, separation) {
  const decoder = await import("./vendor/vector-tile.mjs");
  const tiles = coveringTiles(point, radius, separation);
  const closest = new Map();
  for (let offset = 0; offset < tiles.length; offset += 4) {
    if (signal?.aborted) break;
    const batch = tiles.slice(offset, offset + 4);
    if (closest.size >= 6 && batch[0]?.distance >= Math.max(...closest.values())) break;
    const results = await Promise.all(
      batch.map((t) =>
        tileCandidates(t, token, signal, point, radius, separation, decoder).catch(() => []),
      ),
    );
    for (const { id, distance } of results.flat()) closest.set(id, distance);
    for (const [id] of [...closest].sort((a, b) => a[1] - b[1]).slice(12)) closest.delete(id);
  }
  return [...closest].sort((a, b) => a[1] - b[1]).map(([id]) => id);
}
