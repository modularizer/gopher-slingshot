/** Licensed answer photographs, fetched only after reveal and cached within a bounded budget. */
import photos from "./places/triviaAnswerPhotos.json";

export interface TriviaAnswerPhoto {
  url: string;
  source: string;
  author: string;
  license: string;
  licenseUrl: string;
  title: string;
}
const catalog: Readonly<Record<string, TriviaAnswerPhoto>> = photos;
const photoCache = "gopher-trivia-photos-v1";
const photoLimit = 128;
const maximumPhotoBytes = 650_000;
const allowedPhoto = /^https:\/\/(?:thumb|upload)\.wikimedia\.org\/wikipedia\/commons\//u;

export function triviaAnswerPhoto(id: string): TriviaAnswerPhoto | undefined {
  if (!Object.hasOwn(catalog, id)) return;
  const photo = catalog[id];
  return photo && allowedPhoto.test(photo.url) ? photo : undefined;
}

async function optionalCache(): Promise<Cache | undefined> {
  try {
    if (typeof caches !== "undefined") return await caches.open(photoCache);
  } catch {
    // Private mode may disable Cache Storage; viewing still works online.
  }
  return undefined;
}

async function photoBlob(response: Response): Promise<Blob> {
  if (
    !response.ok ||
    !/^image\/(?:jpeg|png|webp)(?:;|$)/iu.test(response.headers.get("content-type") ?? "") ||
    Number(response.headers.get("content-length")) > maximumPhotoBytes
  )
    throw Error("Photo unavailable");
  const blob = await response.blob();
  if (!blob.size || blob.size > maximumPhotoBytes) throw Error("Photo too large");
  return blob;
}

async function retain(cache: Cache, key: Request, blob: Blob): Promise<void> {
  try {
    const keys = await cache.keys();
    for (const expired of keys.slice(0, Math.max(0, keys.length - photoLimit + 1))) {
      await cache.delete(expired);
    }
    await cache.put(key, new Response(blob, { headers: { "Content-Type": blob.type } }));
  } catch {
    // Browser quota or eviction never prevents the answer from being shown.
  }
}

export async function loadTriviaAnswerPhoto(
  photo: TriviaAnswerPhoto,
  signal: AbortSignal,
): Promise<Blob> {
  if (!allowedPhoto.test(photo.url)) throw Error("Photo unavailable");
  const request = new Request(photo.url, {
    mode: "cors",
    credentials: "omit",
    referrerPolicy: "no-referrer",
  });
  const cache = await optionalCache();
  const saved = await cache?.match(request).catch(() => undefined);
  signal.throwIfAborted();
  if (saved) {
    try {
      return await photoBlob(saved);
    } catch {
      await cache?.delete(request).catch(() => undefined);
    }
  }
  const response = await fetch(request, { signal });
  const blob = await photoBlob(response);
  signal.throwIfAborted();
  if (cache) void retain(cache, request, blob);
  return blob;
}
