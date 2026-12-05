/** Keep the lightweight wardrobe when a cold detailed model would take too long. */
export const starterWaitMs = 2_750;
const detailedPreviewBytes = 5_000_000;
const detailWaitMs = 15_000;

export function shouldDeferWardrobeDetail(
  elapsedMs: number,
  bytes: number,
  transferMs: number,
  detailBytes = detailedPreviewBytes,
): boolean {
  if (elapsedMs > starterWaitMs) return true;
  // Small or cached responses don't make a reliable throughput sample.
  return bytes >= 80_000 && (detailBytes * transferMs) / bytes > detailWaitMs;
}

export function wardrobeTransfer(paths: readonly string[], since: number) {
  const samples = [...new Set(paths)].flatMap((path) =>
    performance
      .getEntriesByName(new URL(path, location.href).href, "resource")
      .filter(
        (entry): entry is PerformanceResourceTiming =>
          entry instanceof PerformanceResourceTiming &&
          entry.startTime >= since &&
          entry.transferSize > 0,
      )
      .slice(-1),
  );
  if (!samples.length) return { bytes: 0, millis: 0 };
  return {
    bytes: samples.reduce((sum, entry) => sum + entry.transferSize, 0),
    millis:
      Math.max(...samples.map((entry) => entry.responseEnd)) -
      Math.min(...samples.map((entry) => entry.responseStart || entry.startTime)),
  };
}
