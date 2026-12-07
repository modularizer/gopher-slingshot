/** Private, versioned report protocol. No alternate submit destination or success guesses. */
import { ownerKey, pinnedOwnerConfigured } from "./ownerEnvelope";
import { askOwner } from "./ownerRelay";

export type FeedbackCategory = "bug" | "idea" | "other";
export type FeedbackDiagnosticKey =
  "build" | "browser" | "platform" | "screen" | "permissions" | "graphics";
export type FeedbackDiagnostics = Partial<Record<FeedbackDiagnosticKey, string>>;
export type FeedbackScreenshot = { mime: "image/jpeg"; data: string };
export type FeedbackReport = {
  id: string;
  category: FeedbackCategory;
  summary: string;
  description: string;
  diagnostics?: FeedbackDiagnostics;
  screenshot?: FeedbackScreenshot;
};

export const summaryLength = 120;
export const descriptionLength = 4000;
export const maxFeedbackImageBytes = 1_572_864;
export const feedbackEndpoint = import.meta.env.DEV
  ? (import.meta.env.VITE_FEEDBACK_URL as string | undefined)
  : undefined;
export type FeedbackReceiver = { prefix: string; maxImageBytes: number; fingerprint?: string };
export const feedbackConfigured = pinnedOwnerConfigured || Boolean(feedbackEndpoint);

const loopback = new Set(["localhost", "127.0.0.1", "[::1]"]);

function validFeedbackAddress(parsed: URL, dev: boolean): boolean {
  if (parsed.username || parsed.password) return false;
  return (
    parsed.protocol === "https:" ||
    (dev && parsed.protocol === "http:" && loopback.has(parsed.hostname))
  );
}

export function parseFeedbackPrefix(value: string | undefined, dev: boolean): string | undefined {
  if (!value || !/^https?:\/\//i.test(value) || /[?#]/.test(value)) return;
  try {
    const parsed = new URL(value);
    if (!validFeedbackAddress(parsed, dev)) return;
    return parsed.href.replace(/\/+$/, "");
  } catch {
    // An invalid or unsupported endpoint keeps the feature hidden.
    return undefined;
  }
}

const privateOptions: RequestInit = {
  credentials: "omit",
  redirect: "error",
  cache: "no-store",
  referrerPolicy: "no-referrer",
  mode: "cors",
};

async function exchange(
  address: string,
  options: RequestInit,
  timeoutMs: number,
  fetcher: typeof fetch,
  outerSignal?: AbortSignal,
): Promise<unknown> {
  const controller = new AbortController();
  function cancel(): void {
    controller.abort();
  }
  if (outerSignal?.aborted) return;
  outerSignal?.addEventListener("abort", cancel, { once: true });
  const timeout = setTimeout(cancel, timeoutMs);
  try {
    const response = await fetcher(address, {
      ...privateOptions,
      ...options,
      signal: controller.signal,
    });
    controller.signal.throwIfAborted();
    if (!response.ok) return;
    const body: unknown = await response.json();
    controller.signal.throwIfAborted();
    return body;
  } catch {
    // Network, CORS, badly formed responses, and timeouts are not storage receipts.
    return undefined;
  } finally {
    clearTimeout(timeout);
    outerSignal?.removeEventListener("abort", cancel);
  }
}

function field(body: unknown, key: string): unknown {
  return body && typeof body === "object" && !Array.isArray(body)
    ? Reflect.get(body, key)
    : undefined;
}

async function ownerCapabilities(signal?: AbortSignal): Promise<FeedbackReceiver | undefined> {
  const owner = await ownerKey();
  if (!owner) return;
  const capability = await askOwner("probe", null, signal);
  const size = capability?.maxImageBytes;
  if (
    capability?.available !== true ||
    typeof size !== "number" ||
    !Number.isSafeInteger(size) ||
    size < 1
  )
    return;
  return {
    prefix: "private-owner-rtc",
    maxImageBytes: Math.min(size, maxFeedbackImageBytes),
    fingerprint: owner.id,
  };
}

export async function feedbackCapabilities(
  endpoint: string | undefined,
  dev: boolean,
  fetcher: typeof fetch = fetch,
  signal?: AbortSignal,
): Promise<FeedbackReceiver | undefined> {
  if (pinnedOwnerConfigured) return ownerCapabilities(signal);
  if (!import.meta.env.DEV) return;
  const prefix = parseFeedbackPrefix(endpoint, dev);
  if (!prefix) return;
  const capability = await exchange(
    prefix + "/capabilities",
    { method: "GET" },
    4000,
    fetcher,
    signal,
  );
  if (field(capability, "feedback") !== true || field(capability, "version") !== 1) return;
  const size = field(capability, "maxImageBytes");
  if (typeof size !== "number" || !Number.isSafeInteger(size) || size < 1) return;
  return { prefix, maxImageBytes: Math.min(size, maxFeedbackImageBytes) };
}

export async function saveFeedback(
  receiver: FeedbackReceiver,
  report: FeedbackReport,
  fetcher: typeof fetch = fetch,
): Promise<boolean> {
  if (pinnedOwnerConfigured) return saveToOwner(receiver, report);
  if (!import.meta.env.DEV || receiver.prefix === "private-owner-rtc") return false;
  const receipt = await exchange(
    receiver.prefix + "/reports",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(report),
    },
    12000,
    fetcher,
  );
  return Boolean(
    receipt &&
    typeof receipt === "object" &&
    Object.keys(receipt).length === 2 &&
    field(receipt, "saved") === true &&
    field(receipt, "id") === report.id,
  );
}

async function saveToOwner(receiver: FeedbackReceiver, report: FeedbackReport): Promise<boolean> {
  const owner = await ownerKey();
  if (!owner || receiver.fingerprint !== owner.id || receiver.prefix !== "private-owner-rtc")
    return false;
  return (await askOwner("report", report))?.saved === true;
}
