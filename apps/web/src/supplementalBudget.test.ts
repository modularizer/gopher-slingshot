/** Supplemental work cannot start while busy and does not flutter during recovery. */
import { describe, expect, it } from "vitest";
import { constrainedLink, supplementalAllowed, quietMs, recoveryMs } from "./supplementalBudget";

describe("the background performance budget", () => {
  it("treats data saver, slow downlink and high latency as reasons to defer", () => {
    expect(constrainedLink({ saveData: true })).toBe(true);
    expect(constrainedLink({ effectiveType: "3g" })).toBe(true);
    expect(constrainedLink({ effectiveType: "4g", downlink: 1.2 })).toBe(true);
    expect(constrainedLink({ effectiveType: "4g", rtt: 600 })).toBe(true);
    expect(constrainedLink({ effectiveType: "4g", downlink: 30, rtt: 80 })).toBe(false);
    expect(constrainedLink({})).toBe(false);
  });

  it("requires uninterrupted quiet and keeps the longer pressure cooldown", () => {
    const clear = { now: quietMs, quietSince: 0, recoveryUntil: 0, busy: false };
    expect(supplementalAllowed(clear)).toBe(true);
    expect(supplementalAllowed({ ...clear, busy: true })).toBe(false);
    expect(supplementalAllowed({ ...clear, quietSince: 1 })).toBe(false);
    expect(supplementalAllowed({ ...clear, recoveryUntil: recoveryMs })).toBe(false);
    expect(supplementalAllowed({ ...clear, now: recoveryMs, recoveryUntil: recoveryMs })).toBe(
      true,
    );
  });
});
