/** Keep only actionable failure classes in enrolled playtest timelines, never URLs or stacks. */
import { safeErrorClass } from "../diagnostics/diagnosticErrors";
import { notePrivateFailure, type PrivateDiagnostic } from "./privateHistory";

function resourceCode(tag: string): PrivateDiagnostic {
  switch (tag) {
    case "SCRIPT":
      return "diagnostic.script-load";
    case "LINK":
      return "diagnostic.style-load";
    case "IMG":
    case "PICTURE":
      return "diagnostic.image-load";
    case "VIDEO":
    case "AUDIO":
    case "SOURCE":
    case "TRACK":
      return "diagnostic.media-load";
    default:
      return "diagnostic.other-resource";
  }
}

export function runtimeFailureCode(reason: unknown): PrivateDiagnostic {
  switch (safeErrorClass(reason)) {
    case "NetworkError":
      return "diagnostic.runtime-network";
    case "SecurityError":
    case "NotAllowedError":
      return "diagnostic.runtime-security";
    case "QuotaExceededError":
      return "diagnostic.runtime-storage";
    case "TypeError":
    case "ReferenceError":
    case "SyntaxError":
    case "RangeError":
      return "diagnostic.runtime-type";
    default:
      return "diagnostic.runtime-other";
  }
}

function observeConsoleErrors(report: (key: PrivateDiagnostic) => void): () => void {
  const original = console.error;
  const wrapped = (...args: unknown[]): void => {
    original.apply(console, args);
    // Keep the console unchanged. Forward the error class only, not any message or arguments.
    report(runtimeFailureCode(args.find((arg) => arg instanceof Error)));
  };
  console.error = wrapped;
  return () => {
    if (console.error === wrapped) console.error = original;
  };
}

export function installRuntimeFailureTelemetry(): () => void {
  // One GPU can fail several canvases at once. Keep the sequence, not a burst of duplicates.
  const last = new Map<PrivateDiagnostic, number>();
  const report = (key: PrivateDiagnostic) => {
    const now = performance.now();
    const previous = last.get(key);
    if (previous !== undefined && now - previous < 500) return;
    last.set(key, now);
    notePrivateFailure(key);
  };
  const stopConsole = observeConsoleErrors(report);
  const events = new AbortController();
  const capture = { capture: true, signal: events.signal };
  window.addEventListener(
    "webglcontextlost",
    () => {
      report("diagnostic.gpu-lost");
    },
    capture,
  );
  window.addEventListener(
    "webglcontextrestored",
    () => {
      report("diagnostic.gpu-restored");
    },
    capture,
  );
  window.addEventListener(
    "vite:preloadError",
    () => {
      report("diagnostic.bundle-load");
    },
    capture,
  );
  window.addEventListener(
    "unhandledrejection",
    (event) => {
      report(runtimeFailureCode(event.reason));
    },
    capture,
  );
  window.addEventListener(
    "error",
    (event: Event) => {
      if (event instanceof ErrorEvent) report(runtimeFailureCode(event.error));
      else if (event.target instanceof Element) report(resourceCode(event.target.tagName));
    },
    capture,
  );
  return () => {
    events.abort();
    stopConsole();
  };
}
