import { closestCoverageIds } from "./coverage.mjs";
/** Read-only Mapillary lookup and explicitly saved CC BY-SA photos. Never stores a token. */
export const searchRadius = 50;
const license = "https://creativecommons.org/licenses/by-sa/4.0/";
const maxBytes = 6 * 1024 * 1024;
const maxFavorites = 12;
const api = "https://graph.mapillary.com/images";
export const catalogUrl = new URL("./catalog.json", import.meta.url);

export function separation(a, b) {
  const r = Math.PI / 180;
  const d =
    Math.sin(((a.latitude - b.latitude) * r) / 2) ** 2 +
    Math.cos(a.latitude * r) *
      Math.cos(b.latitude * r) *
      Math.sin(((a.longitude - b.longitude) * r) / 2) ** 2;
  return 12742017.6 * Math.asin(Math.sqrt(Math.min(1, d)));
}
function validPoint(p) {
  return (
    Number.isFinite(p?.latitude) &&
    Math.abs(p.latitude) <= 90 &&
    Number.isFinite(p?.longitude) &&
    Math.abs(p.longitude) <= 180
  );
}
export function nearestPhoto(photos, point, radius = searchRadius) {
  let best = null,
    distance = radius;
  for (const p of photos) {
    if (!validPoint(p)) continue;
    const d = separation(p, point);
    if (d <= distance) {
      best = p;
      distance = d;
    }
  }
  return best;
}
function mediaUrl(value) {
  try {
    const u = new URL(value);
    return u.protocol === "https:" &&
      !u.username &&
      !u.password &&
      /(^|\.)(fbcdn\.net|fbsbx\.com|mapillary\.com)$/i.test(u.hostname)
      ? u
      : null;
  } catch {
    return null;
  }
}
function candidate(image, point, radius) {
  if (!(image?.is_pano === true || ["spherical", "equirectangular"].includes(image?.camera_type)))
    return null;
  if (!/^\d{6,24}$/.test(image.id)) return null;
  const [longitude, latitude] =
    image.geometry?.coordinates ?? image.computed_geometry?.coordinates ?? [];
  const author = image.creator?.username;
  const src = mediaUrl(image.thumb_2048_url) ?? mediaUrl(image.thumb_1024_url);
  if (!validPoint({ latitude, longitude }) || separation(point, { latitude, longitude }) > radius)
    return null;
  const heading = [image.computed_compass_angle, image.compass_angle].find(
    (angle) => Number.isFinite(angle) && angle >= 0 && angle <= 360,
  );
  if (heading === undefined) return null; // unknown north: cannot align, so skip
  if (typeof author !== "string" || !author.trim() || author.length > 100 || !src) return null;
  return {
    id: "mly-" + image.id,
    label: "Mapillary panorama",
    latitude,
    longitude,
    src: src.href,
    centerHeading: heading,
    attribution: author + " / Mapillary",
    sourceUrl: "https://www.mapillary.com/app/?pKey=" + image.id,
    licenseUrl: license,
  };
}
export async function photoBytes(photo, signal) {
  if (photo.blob) return photo.blob;
  const response = await fetch(photo.src, {
    signal,
    credentials: "omit",
    referrerPolicy: "no-referrer",
  });
  if (!response.ok) throw new Error("Could not load this photo.");
  const declared = Number(response.headers.get("content-length"));
  if (declared > maxBytes) throw new Error("This photo exceeds the preview size limit.");
  const image = await response.blob();
  if (image.size > maxBytes || !/^image\/(jpeg|png|webp)$/.test(image.type))
    throw new Error("The provider did not return a supported photo.");
  return image;
}
export async function verifyPhoto(photo, signal) {
  const blob = await photoBytes(photo, signal);
  const image = await createImageBitmap(blob);
  try {
    if (image.width < 900 || Math.abs(image.width / image.height - 2) > 0.035)
      throw new Error("This photo is not a full 360° sphere.");
  } finally {
    image.close();
  }
  // Drop short-lived CDN URLs when saving; only licensed pixels + attribution remain.
  const { src: _source, ...record } = photo;
  return { ...record, blob };
}

const fields =
  "id,geometry,computed_geometry,is_pano,camera_type,creator,thumb_2048_url,thumb_1024_url,computed_compass_angle,compass_angle";
async function queryPhotos(params, token, signal) {
  const url = new URL(api);
  url.search = new URLSearchParams({ fields, ...params }).toString();
  const response = await fetch(url, {
    signal,
    headers: { Authorization: "OAuth " + token },
    credentials: "omit",
    redirect: "error",
    referrerPolicy: "no-referrer",
  }).catch(() => {
    throw new Error("Could not reach Mapillary.");
  });
  if (!response.ok)
    throw new Error(
      response.status === 401 || response.status === 403
        ? "Mapillary declined this token. Check your app’s read access."
        : "Mapillary lookup is unavailable right now.",
    );
  const result = await response.json();
  return Array.isArray(result?.data) ? result.data.slice(0, 500) : [];
}
async function bestPhoto(rows, point, radius, signal) {
  const unique = new Map();
  for (const row of rows) {
    const photo = candidate(row, point, radius);
    if (photo) unique.set(photo.id, photo);
  }
  const ordered = [...unique.values()].sort((a, b) => separation(a, point) - separation(b, point));
  for (const photo of ordered.slice(0, 5)) {
    if (signal?.aborted) return null;
    try {
      return await verifyPhoto(photo, signal);
    } catch {
      /* Try the next usable rendition. */
    }
  }
  return null;
}
export async function findMapillaryPhoto(point, token, signal, radius = searchRadius) {
  if (!validPoint(point)) throw new Error("Enter a valid location.");
  const key = typeof token === "string" ? token.trim() : "";
  if (!key || /[\s\x00-\x1f\x7f]/.test(key) || key.length > 400)
    throw new Error("Enter a Mapillary client access token.");
  const nearby = await queryPhotos(
    {
      lat: String(point.latitude),
      lng: String(point.longitude),
      radius: "50",
      limit: "100",
    },
    key,
    signal,
  );
  const nearest = await bestPhoto(nearby, point, Math.min(searchRadius, radius), signal);
  if (nearest || radius <= searchRadius || signal?.aborted) return nearest;
  const ids = await closestCoverageIds(point, radius, key, signal, separation);
  if (!ids.length || signal?.aborted) return null;
  return bestPhoto(
    await queryPhotos({ image_ids: ids.join(","), limit: String(ids.length) }, key, signal),
    point,
    radius,
    signal,
  );
}

let catalog;
export function readFeatured() {
  if (!catalog)
    catalog = fetch(catalogUrl)
      .then((r) => {
        if (!r.ok) throw new Error("Featured scenes are unavailable.");
        return r.json();
      })
      .then((rows) =>
        (Array.isArray(rows) ? rows : (rows.scenes ?? [])).map((p) => {
          const src = new URL(p.src, new URL("../", catalogUrl));
          if (
            src.origin !== catalogUrl.origin ||
            !validPoint(p) ||
            !src.pathname.startsWith(new URL("./", catalogUrl).pathname)
          )
            throw new Error("Invalid featured panorama.");
          return { ...p, src: src.href };
        }),
      )
      .catch(() => {
        catalog = undefined;
        return [];
      });
  return catalog;
}

function favoritesDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("gopher-panorama-favorites", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("images", { keyPath: "id" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(new Error("Offline photo storage is unavailable."));
  });
}
async function transaction(mode, work) {
  const db = await favoritesDB();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction("images", mode);
      let result;
      tx.oncomplete = () => resolve(result);
      tx.onerror = tx.onabort = () =>
        reject(new Error("Offline photo storage is unavailable or full."));
      work(tx.objectStore("images"), (value) => {
        result = value;
      });
    });
  } finally {
    db.close();
  }
}
export function readFavorites() {
  return transaction("readonly", (store, done) => {
    const req = store.getAll();
    req.onsuccess = () => done(req.result);
  });
}
export async function saveFavorite(photo) {
  if (photo.licenseUrl !== license || !photo.sourceUrl.startsWith("https://www.mapillary.com/"))
    throw new Error("Only licensed Mapillary photos can be saved here.");
  const checked = await verifyPhoto(photo);
  return transaction("readwrite", (store, done) => {
    const req = store.getAll();
    req.onsuccess = () => {
      const previous = req.result
        .filter((p) => p.id !== checked.id)
        .sort((a, b) => a.savedAt - b.savedAt);
      if (previous.length >= maxFavorites) store.delete(previous[0].id);
      store.put({ ...checked, savedAt: Date.now() });
      done(true);
    };
  });
}
export function removeFavorite(id) {
  return transaction("readwrite", (store, done) => {
    store.delete(id);
    done(true);
  });
}
