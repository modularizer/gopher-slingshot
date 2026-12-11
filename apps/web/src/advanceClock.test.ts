/** The game clock follows actual playback time and reports changes at a bounded rate. */
import { expect, it, vi } from "vitest";
import { createAdvanceClock } from "./advanceClock";

it("keeps one update per tenth while accounting for changed durations and an ended replay", () => {
  const report = createAdvanceClock();
  const notified = vi.fn();
  report(0, 1_000, notified);
  report(40, 1_000, notified);
  report(100, 1_000, notified);
  report(200, 1_100, notified);
  report(1_250, 1_100, notified);
  expect(notified.mock.calls).toEqual([
    [1_000, 1_000],
    [900, 1_000],
    [900, 1_100],
    [0, 1_100],
  ]);
});
