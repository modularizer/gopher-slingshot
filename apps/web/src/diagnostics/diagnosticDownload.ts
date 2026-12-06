/** One deliberately requested same-origin transfer, never an automatic or third-party probe. */
const sampleBytes = 256 * 1024;

export function sampleMbps(bytes: number, elapsedMs: number): number {
  return (bytes * 8) / (elapsedMs * 1000);
}

export async function measureSample(base: URL, signal: AbortSignal): Promise<string> {
  // The service worker intentionally does not intercept street-view-lab.
  const asset = new URL("street-view-lab/diagnostic-download.dat", base);
  const start = performance.now();
  const response = await fetch(asset, {
    cache: "no-store",
    credentials: "omit",
    mode: "same-origin",
    redirect: "error",
    referrerPolicy: "no-referrer",
    signal,
  });
  if (!response.ok) throw new Error("Sample unavailable");
  const bytes = (await response.arrayBuffer()).byteLength;
  const elapsed = performance.now() - start;
  if (bytes !== sampleBytes || elapsed <= 0) throw new Error("Incorrect sample");
  return `${sampleMbps(bytes, elapsed).toPrecision(2)} Mbps for this transfer`;
}
