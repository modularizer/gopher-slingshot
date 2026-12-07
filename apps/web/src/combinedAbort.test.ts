/** Verify the fallback preserves the first cancellation even without a native helper. */
import { describe, expect, it } from "vitest";
import { combinedAbort } from "./combinedAbort";

describe("combinedAbort", () => {
  it("starts aborted if an input was already cancelled", () => {
    const pending = new AbortController();
    const cancelled = new AbortController();
    cancelled.abort("already stopped");
    expect(combinedAbort(pending.signal, cancelled.signal).reason).toBe("already stopped");
  });

  it("keeps the first cancellation reason", () => {
    const page = new AbortController();
    const timeout = new AbortController();
    const combined = combinedAbort(page.signal, timeout.signal);
    expect(combined.aborted).toBe(false);
    timeout.abort("deadline");
    page.abort("closed");
    expect(combined.reason).toBe("deadline");
  });
});
