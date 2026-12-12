/** Read and parse one public lookup asset off the app thread; reply with only a coarse area. */
import { findInstallArea, type County } from "./installAreaGeometry";

async function locate(
  latitude: number,
  longitude: number,
  accuracy: number,
): Promise<string | undefined> {
  // The URL is identical for everyone. Only the displaced fix reaches the local worker.
  const response = await fetch(import.meta.env.BASE_URL + "telemetry/us-counties-2025.json.gz", {
    credentials: "omit",
    referrerPolicy: "no-referrer",
  });
  if (!response.ok || !response.body) return undefined;
  // Some hosts (including Vite) advertise Content-Encoding and HTTP already decoded the body;
  // a static gzip download without that header still needs explicit decompression.
  const encoded = response.headers.get("content-encoding");
  if (!encoded && !("DecompressionStream" in globalThis)) return undefined;
  const source = encoded
    ? response
    : new Response(response.body.pipeThrough(new DecompressionStream("gzip")));
  const rows = (await source.json()) as County[];
  return findInstallArea(rows, latitude, longitude, accuracy);
}
self.addEventListener(
  "message",
  (event: MessageEvent<[number, number, number]>) => {
    void locate(...event.data).then(
      (area) => {
        self.postMessage(area);
      },
      () => {
        self.postMessage(undefined);
      },
    );
  },
  { once: true },
);
