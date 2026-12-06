/** Only deliberately coarse labels — no raw user agents, URLs, coordinates, or game logs. */
import { readPermissions } from "../diagnostics/diagnosticBrowser";
import type { FeedbackDiagnostics } from "./feedbackReceiver";

const browserFamilies = [
  [/Edg/i, "Edge"],
  [/OPR|Opera/i, "Opera"],
  [/Firefox|FxiOS/i, "Firefox"],
  [/Chrome|CriOS|Chromium/i, "Chromium"],
  [/Safari/i, "Safari"],
] as const;
const platformFamilies = [
  [/Android/i, "Android"],
  [/iPhone|iPad|iPod/i, "iOS / iPadOS"],
  [/Windows/i, "Windows"],
  [/Mac OS/i, "macOS"],
  [/Linux/i, "Linux"],
] as const;

function family(agent: string, families: readonly (readonly [RegExp, string])[]): string {
  return families.find(([test]) => test.test(agent))?.[1] ?? "Other / unreported";
}

function coarseScreen(width: number): string {
  if (width <= 480) return "Compact viewport";
  if (width <= 900) return "Medium viewport";
  return "Wide viewport";
}

function coarseGraphics(doc: Document): string {
  if (doc.querySelector('[data-scene="ready"], [data-match-globe="ready"]'))
    return "3D scene ready";
  if (doc.querySelector('[data-scene="unavailable"], [data-scene="fallback"]'))
    return "3D fallback";
  return "Unreported";
}

function shortPermissions(rows: Awaited<ReturnType<typeof readPermissions>>): string {
  const words: Readonly<Record<string, string>> = {
    Granted: "allowed",
    Denied: "denied",
    "Not yet decided": "not granted yet",
  };
  return rows
    .map(({ label, value }) => label + ": " + (words[value] ?? "unknown"))
    .join("; ")
    .slice(0, 160);
}

export async function previewFeedbackDiagnostics(
  nav: Navigator = navigator,
  doc: Document = document,
  width = window.innerWidth,
): Promise<FeedbackDiagnostics> {
  const revision = doc.querySelector<HTMLMetaElement>(
    'meta[name="gopher-build-revision"]',
  )?.content;
  const agent = nav.userAgent;
  const rows = await readPermissions(nav);
  return {
    ...(revision && /^[a-f0-9]{7,64}$/i.test(revision) ? { build: revision } : {}),
    browser: family(agent, browserFamilies),
    platform: family(agent, platformFamilies),
    screen: coarseScreen(width),
    permissions: shortPermissions(rows),
    graphics: coarseGraphics(doc),
  };
}
