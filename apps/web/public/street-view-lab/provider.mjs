/**
 * Explicit, on-demand Street View lookup and bounded full-panorama tile rendering.
 * Direct Google requests and the same-origin proxy contract intentionally never share credentials.
 */
const googleHost = "https://tile.googleapis.com";
const nearestMeters = 50;
const maxTiles = 8;

class PanoramaError extends Error {
  name = "PanoramaError";
}

function validPoint(latitude, longitude) {
  return (
    Number.isFinite(latitude) &&
    Math.abs(latitude) <= 90 &&
    Number.isFinite(longitude) &&
    Math.abs(longitude) <= 180
  );
}

function distanceBetween(a, b, c, d) {
  const radians = Math.PI / 180;
  const hav =
    Math.sin(((c - a) * radians) / 2) ** 2 +
    Math.cos(a * radians) * Math.cos(c * radians) * Math.sin(((d - b) * radians) / 2) ** 2;
  return 12742017.6 * Math.asin(Math.sqrt(Math.min(1, hav)));
}

function resolveProxy(value) {
  let url;
  try {
    url = new URL(value, globalThis.location?.href);
  } catch {
    throw new PanoramaError("Enter an HTTPS proxy base URL or a same-origin path.");
  }
  const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (!(url.protocol === "https:" || (url.protocol === "http:" && loopback))) {
    throw new PanoramaError("The proxy must use HTTPS (HTTP is allowed on localhost).");
  }
  if (url.username || url.password || url.search || url.hash) {
    throw new PanoramaError("The proxy URL must not contain credentials, a query, or a fragment.");
  }
  return url.href.replace(/\/+$/, "");
}

function setQuery(url, values) {
  const result = new URL(url);
  for (const [key, value] of Object.entries(values)) {
    result.searchParams.set(key, String(value));
  }
  return result;
}

function post(body) {
  return {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  };
}

function networkError(code, target) {
  if (code === 429) return new PanoramaError("Tile rate or quota limit reached. Try later.");
  if (code === 401 || code === 403) {
    return new PanoramaError(
      target === "proxy"
        ? "The proxy denied access. Check its sign-in or deployment settings."
        : "Google denied access. Check the key, Map Tiles API enablement, billing, and website restrictions.",
    );
  }
  if (code === 402) return new PanoramaError("The tile service requires billing to be enabled.");
  return new PanoramaError(
    target === "proxy"
      ? "The panorama proxy could not complete the request."
      : "Google could not complete the panorama request.",
  );
}

async function request(url, options, target, missing = false) {
  let response;
  try {
    response = await fetch(url, {
      ...options,
      credentials: target === "proxy" ? "same-origin" : "omit",
      redirect: "error",
      // Browsers normally send only the calling origin to a cross-origin API.
      referrerPolicy: "strict-origin-when-cross-origin",
    });
  } catch {
    if (options.signal?.aborted) throw new DOMException("Request canceled", "AbortError");
    throw new PanoramaError(
      target === "proxy"
        ? "Could not reach the panorama proxy. Check its URL and browser access."
        : "Could not reach the Google tile API from this browser.",
    );
  }
  if (missing && (response.status === 404 || response.status === 204)) return null;
  if (!response.ok) throw networkError(response.status, target);
  return response;
}

async function responseJSON(response) {
  if (!response) return null;
  try {
    return await response.json();
  } catch {
    throw new PanoramaError("The tile provider returned invalid metadata.");
  }
}

async function googleProvider(apiKey, latitude, longitude, signal, radius) {
  const target = "google";
  const sessionResponse = await request(
    setQuery(googleHost + "/v1/createSession", { key: apiKey }),
    {
      ...post({ mapType: "streetview", language: "en-US", region: "US" }),
      signal,
    },
    target,
  );
  const sessionData = await responseJSON(sessionResponse);
  const session = sessionData?.session;
  if (typeof session !== "string" || !session || session.length > 4096) {
    throw new PanoramaError("Google did not return a usable panorama session.");
  }
  const auth = { session, key: apiKey };
  const metaResponse = await request(
    setQuery(googleHost + "/v1/streetview/metadata", {
      ...auth,
      lat: latitude,
      lng: longitude,
      radius,
    }),
    { signal },
    target,
    true,
  );
  const raw = await responseJSON(metaResponse);
  if (!raw || raw.panoId === "") return null;
  const metadata = {
    id: raw.panoId,
    latitude: raw.lat,
    longitude: raw.lng,
    imageWidth: raw.imageWidth,
    imageHeight: raw.imageHeight,
    tileWidth: raw.tileWidth,
    tileHeight: raw.tileHeight,
    heading: raw.heading,
    copyright: raw.copyright,
    reportUrl: raw.reportProblemLink,
  };
  const tile = (id, z, x, y, requestSignal = signal) =>
    request(
      setQuery(googleHost + "/v1/streetview/tiles/" + z + "/" + x + "/" + y, {
        ...auth,
        panoId: id,
      }),
      { signal: requestSignal },
      target,
    );
  return { metadata, tile };
}

async function proxyProvider(proxyBase, latitude, longitude, signal) {
  const target = "proxy";
  const base = resolveProxy(proxyBase);
  const reply = await request(
    base + "/panorama",
    { ...post({ latitude, longitude, radius: nearestMeters }), signal },
    target,
    true,
  );
  const metadata = await responseJSON(reply);
  if (metadata === null) return null;
  const tile = (id, z, x, y, requestSignal = signal) =>
    request(setQuery(base + "/tile", { id, z, x, y }), { signal: requestSignal }, target);
  return { metadata, tile };
}

function propertySize(value) {
  return Number.isInteger(value) && value > 0 && value <= 32768;
}

function safeReportUrl(value) {
  try {
    const url = new URL(value);
    const approvedDomain = /(^|\.)(googleapis\.com|google\.com)$/.test(url.hostname);
    const sensitiveParameter = [...url.searchParams.keys()].some((name) =>
      /^(key|session|token|access_token)$/i.test(name),
    );
    return url.protocol === "https:" &&
      approvedDomain &&
      !sensitiveParameter &&
      !url.username &&
      !url.password
      ? url.href
      : "";
  } catch {
    return "";
  }
}

function validMetadata(meta) {
  return (
    meta &&
    typeof meta.id === "string" &&
    /^[\w.~-]{1,256}$/.test(meta.id) &&
    validPoint(meta.latitude, meta.longitude) &&
    [meta.imageWidth, meta.imageHeight, meta.tileWidth, meta.tileHeight].every(propertySize) &&
    meta.tileWidth <= 1024 &&
    meta.tileHeight <= 1024 &&
    Math.abs(meta.imageWidth / meta.imageHeight - 2) < 0.05 &&
    typeof meta.copyright === "string" &&
    !!meta.copyright.trim() &&
    meta.copyright.length <= 1500
  );
}

function tilePlan(meta) {
  // The dimensions describe the native z=5 source. Lower levels halve the
  // content at each step; z=0 is special (one fitted, top-aligned tile).
  for (const z of [2, 1, 0]) {
    const ratio = Math.min(meta.tileWidth / meta.imageWidth, meta.tileHeight / meta.imageHeight);
    const scale = z ? 2 ** (z - 5) : ratio;
    const width = Math.max(1, Math.ceil(meta.imageWidth * scale));
    const height = Math.max(1, Math.ceil(meta.imageHeight * scale));
    const columns = Math.ceil(width / meta.tileWidth);
    const rows = Math.ceil(height / meta.tileHeight);
    if (width <= 2048 && height <= 1024 && columns * rows <= maxTiles) {
      return { z, width, height, columns, rows };
    }
  }
  throw new PanoramaError("The provider did not offer a panorama within the preview tile limit.");
}

async function paintTile(source, context, meta, plan, x, y, signal) {
  const response = await source.tile(meta.id, plan.z, x, y, signal);
  let image;
  try {
    image = await createImageBitmap(await response.blob());
    const left = x * meta.tileWidth;
    const top = y * meta.tileHeight;
    const width = Math.min(meta.tileWidth, plan.width - left);
    const height = Math.min(meta.tileHeight, plan.height - top);
    if (image.width < width || image.height < height) throw new Error();
    context.drawImage(image, 0, 0, width, height, left, top, width, height);
  } catch {
    throw new PanoramaError("An image tile could not be rendered.");
  } finally {
    image?.close();
  }
}

/** Locate a candidate without requesting paid image tiles. */
export async function probePanorama({
  apiKey,
  proxyBase,
  latitude,
  longitude,
  signal,
  radius = nearestMeters,
}) {
  if (!validPoint(latitude, longitude))
    throw new PanoramaError("Enter valid latitude and longitude.");
  // Even if a stale direct key is supplied, it never crosses this branch.
  if (!proxyBase && !apiKey)
    throw new PanoramaError("Unlock a key or configure a panorama proxy first.");
  const maxDistance = Number.isFinite(radius)
    ? Math.max(nearestMeters, Math.min(5000, Math.round(radius)))
    : nearestMeters;
  const source = proxyBase
    ? await proxyProvider(proxyBase, latitude, longitude, signal)
    : await googleProvider(apiKey, latitude, longitude, signal, maxDistance);
  if (!source) return null;
  const { metadata } = source;
  if (!validMetadata(metadata))
    throw new PanoramaError("The provider returned invalid panorama metadata.");
  const distanceMeters = distanceBetween(
    latitude,
    longitude,
    metadata.latitude,
    metadata.longitude,
  );
  if (distanceMeters > (proxyBase ? nearestMeters : maxDistance)) return null;
  // Without a heading the panorama cannot be aligned to the compass; never guess.
  if (!Number.isFinite(metadata.heading) || metadata.heading < 0 || metadata.heading > 360)
    return null;
  const reportUrl = safeReportUrl(metadata.reportUrl);
  if (!reportUrl) throw new PanoramaError("The provider returned no valid image reporting link.");
  return {
    distanceMeters,
    latitude: metadata.latitude,
    longitude: metadata.longitude,
    id: metadata.id,
    heading: metadata.heading,
    load: (requestSignal = signal) =>
      renderCandidate(source, metadata, reportUrl, distanceMeters, requestSignal),
  };
}

/** Render exactly one explicitly requested endpoint, with no offline storage. */
export async function buildPanorama(options) {
  const candidate = await probePanorama(options);
  return candidate ? candidate.load() : null;
}

async function renderCandidate(source, metadata, reportUrl, distanceMeters, signal) {
  const plan = tilePlan(metadata);
  const canvas = document.createElement("canvas");
  canvas.width = plan.width;
  canvas.height = plan.height;
  const context = canvas.getContext("2d");
  if (!context) throw new PanoramaError("This browser could not prepare the panorama.");
  const pending = [];
  for (let y = 0; y < plan.rows; y += 1) {
    for (let x = 0; x < plan.columns; x += 1) {
      pending.push(paintTile(source, context, metadata, plan, x, y, signal));
    }
  }
  await Promise.all(pending);
  return {
    canvas,
    copyright: metadata.copyright,
    reportUrl,
    distanceMeters,
    tileCount: pending.length,
  };
}
