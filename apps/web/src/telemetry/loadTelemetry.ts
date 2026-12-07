/** Capture capped private performance samples without including URLs, asset IDs or sizes. */
import { capturePrivateMeasurements } from "./privateHistory";
import { measurementSample, startTelemetryTiming } from "./elapsedTelemetry";
import type { TelemetryScreen } from "./telemetryEvents";

export type ResourceKind =
  "model" | "panorama" | "image" | "video" | "audio" | "script" | "style" | "font";
export type ReadyScene = "home" | "lobby" | "aim" | "replay" | "results";
export type LoadKey =
  | `duration.load.asset-${ResourceKind}.${"request" | "download"}`
  | `duration.load.scene-${ReadyScene}.ready`
  | `duration.load.page.${"first-content" | "dom-ready" | "window-load"}`;

const extensions: ReadonlyArray<readonly [RegExp, ResourceKind]> = [
  [/\.(?:glb|gltf|bin|drc|meshopt)$/, "model"],
  [/\.(?:mp4|webm|m3u8|m4s)$/, "video"],
  [/\.(?:mp3|ogg|wav|m4a|aac)$/, "audio"],
  [/\.(?:m?js|wasm)$/, "script"],
  [/\.css$/, "style"],
  [/\.(?:woff2?|ttf|otf)$/, "font"],
  [/\.(?:webp|avif|png|svg|jpe?g|gif|ktx2)$/, "image"],
];

export function resourceKind(url: string, initiator: string): ResourceKind | undefined {
  let source: URL;
  try {
    source = new URL(url);
  } catch {
    return undefined;
  }
  if (!/^https?:$/.test(source.protocol)) return undefined;
  const path = source.pathname.toLowerCase();
  if (/\/(?:launch-scenes|landing-panos|panoramas)\//.test(path)) return "panorama";
  if (source.hostname === "tile.googleapis.com" && /\/streetview\/tiles\//.test(path))
    return "panorama";
  return (
    extensions.find(([pattern]) => pattern.test(path))?.[1] ??
    (initiator === "script" ? "script" : undefined)
  );
}

function watchEntries(type: "resource" | "paint", handle: (entry: PerformanceEntry) => void) {
  try {
    if (!PerformanceObserver.supportedEntryTypes.includes(type)) return undefined;
    const observer = new PerformanceObserver((batch) => {
      for (const entry of batch.getEntries()) handle(entry);
    });
    observer.observe({ type, buffered: true });
    return observer;
  } catch {
    return undefined;
  }
}

function watchPageMilestones(record: NonNullable<ReturnType<typeof capturePrivateMeasurements>>) {
  const recorded = new Set<LoadKey>();
  function mark(key: LoadKey, value: number): void {
    if (value <= 0 || recorded.has(key)) return;
    recorded.add(key);
    // Browser performance entries don't expose foreground time for a request.
    record(key, measurementSample(value, 0));
  }
  function nav(): void {
    if (typeof PerformanceNavigationTiming === "undefined") return;
    const entry = performance.getEntriesByType("navigation")[0];
    if (!(entry instanceof PerformanceNavigationTiming)) return;
    mark("duration.load.page.dom-ready", entry.domContentLoadedEventEnd);
    mark("duration.load.page.window-load", entry.loadEventEnd);
  }
  const afterLoad = (): void => {
    window.setTimeout(nav, 0);
  };
  nav();
  window.addEventListener("load", afterLoad, { once: true });
  const paint = watchEntries("paint", (entry) => {
    if (entry.name === "first-contentful-paint")
      mark("duration.load.page.first-content", entry.startTime);
  });
  return () => {
    paint?.disconnect();
    window.removeEventListener("load", afterLoad);
  };
}

function resourceMeasurements(
  entry: PerformanceResourceTiming,
  record: NonNullable<ReturnType<typeof capturePrivateMeasurements>>,
  budgets: Map<ResourceKind, number>,
): void {
  const kind = resourceKind(entry.name, entry.initiatorType);
  if (!kind || !Number.isFinite(entry.duration) || entry.duration < 0) return;
  const count = budgets.get(kind) ?? 0;
  if (count >= 3) return;
  budgets.set(kind, count + 1);
  record(`duration.load.asset-${kind}.request`, measurementSample(entry.duration, 0));
  // A zero transfer size can mean cached or missing cross-origin timing permission.
  if (entry.transferSize > 0 && entry.responseStart > 0 && entry.responseEnd >= entry.responseStart)
    record(
      `duration.load.asset-${kind}.download`,
      measurementSample(entry.responseEnd - entry.responseStart, 0),
    );
}

export function watchAssetPerformance(): () => void {
  const record = capturePrivateMeasurements();
  if (!record || typeof PerformanceObserver !== "function") return () => undefined;
  const budgets = new Map<ResourceKind, number>();
  const resources = watchEntries("resource", (entry) => {
    if (entry instanceof PerformanceResourceTiming) resourceMeasurements(entry, record, budgets);
  });
  const endPageWatch = watchPageMilestones(record);
  return () => {
    resources?.disconnect();
    endPageWatch();
  };
}

const readyElements: Record<ReadyScene, string> = {
  home: '.home-gopher[data-live="true"]',
  lobby: '.wardrobe-view[data-preview="ready"]',
  aim: '.aim-scene [data-scene="ready"]',
  replay: '.replay-scene-frame [data-scene="ready"]',
  results: '[data-match-globe="ready"]',
};

function timed(screen: TelemetryScreen): screen is ReadyScene {
  return Object.hasOwn(readyElements, screen);
}

export function visibleReadyScene(
  screen: TelemetryScreen,
  requireCanvas = false,
): ReadyScene | undefined {
  if (!timed(screen)) return;
  for (const node of document.querySelectorAll(readyElements[screen])) {
    if (node.closest("[hidden]") || !node.getClientRects().length) continue;
    if (requireCanvas && !node.matches("canvas") && !node.querySelector("canvas")) continue;
    return screen;
  }
  return undefined;
}

export function waitForScreenReady(screen: TelemetryScreen) {
  if (!timed(screen)) return undefined;
  const timer = startTelemetryTiming(`load.scene-${screen}`);
  if (!timer) return undefined;
  return {
    check(): boolean {
      if (!visibleReadyScene(screen)) return false;
      timer.finish("ready");
      return true;
    },
    stop: timer.stop,
  };
}
