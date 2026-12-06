/** A bounded in-memory log that can never retain error messages, stacks, or resource URLs. */
const knownClasses = new Set([
  "AbortError",
  "Error",
  "NetworkError",
  "NotAllowedError",
  "NotFoundError",
  "NotReadableError",
  "QuotaExceededError",
  "RangeError",
  "ReferenceError",
  "SecurityError",
  "SyntaxError",
  "TypeError",
]);
const entries: string[] = [];
const bootKey = "gopher-diagnostic-boot";

export function safeErrorClass(reason: unknown): string {
  if (!(reason instanceof Error || reason instanceof DOMException)) return "Unknown error";
  return knownClasses.has(reason.name) ? reason.name : "Other error";
}

function record(code: string): void {
  entries.push(code);
  if (entries.length > 12) entries.shift();
}

export function recentDiagnosticErrors(): string[] {
  return [...entries];
}

if (typeof window !== "undefined") {
  try {
    if (sessionStorage.getItem(bootKey) === "module-load") {
      record("Startup module could not load");
      sessionStorage.removeItem(bootKey);
    }
  } catch {
    // Private browser settings can block tab storage.
  }
  window.addEventListener(
    "error",
    (event: Event) => {
      if (event instanceof ErrorEvent) record("Runtime: " + safeErrorClass(event.error));
      else if (event.target instanceof Element) record("Resource load failed");
    },
    true,
  );
  window.addEventListener("unhandledrejection", (event) => {
    record("Unhandled promise: " + safeErrorClass(event.reason));
  });
}
