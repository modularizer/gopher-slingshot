/** Bounded public-file GET: never use a page navigation, proxy or credentialed request. */
import { offlineOnly } from "../offlinePlay";
import { downloadTimeout } from "./downloadPolicy";

export async function boundedPublicGet(
  url: string,
  limit: number,
  signal?: AbortSignal,
  progress?: (loaded: number, total?: number) => void,
): Promise<ArrayBuffer> {
  if (offlineOnly()) throw Error("Pack downloads are off in Offline only mode.");
  const timeout = AbortSignal.timeout(downloadTimeout);
  const response = await fetch(url, {
    credentials: "omit",
    redirect: "error",
    referrerPolicy: "no-referrer",
    mode: "cors",
    cache: "no-store",
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  });
  if (!response.ok || !response.body) throw Error("The host did not return a readable file.");
  const header = response.headers.get("content-length");
  if (header !== null && Number(header) > limit) {
    void response.body.cancel().catch(() => undefined);
    throw Error("Download exceeds the size limit.");
  }
  const total = Number(header);
  const size = Number.isSafeInteger(total) && total > 0 ? total : undefined;
  return readStream(response.body, limit, (loaded) => {
    progress?.(loaded, size);
  });
}

async function readStream(
  stream: ReadableStream<Uint8Array>,
  limit: number,
  progress: (loaded: number) => void,
): Promise<ArrayBuffer> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  let updateAt = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > limit) throw Error("Download exceeds the size limit.");
      chunks.push(value);
      const now = Date.now();
      if (now >= updateAt) {
        updateAt = now + 120;
        progress(length);
      }
    }
  } finally {
    void reader.cancel().catch(() => undefined);
  }
  progress(length);
  const data = new Uint8Array(length);
  let cursor = 0;
  for (const chunk of chunks) {
    data.set(chunk, cursor);
    cursor += chunk.length;
  }
  return data.buffer;
}
