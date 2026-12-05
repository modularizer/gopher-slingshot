/** Landing-distance intent must match the real raw physics, never the hidden destination. */
import { describe, expect, it } from "vitest";
import { previewAim } from "./aimPreview";
import { planFlight } from "./flightRangePlanner";
import { launchers } from "./locations";
import { requestedRange } from "./rangeIntent";

const origin = {
  latitudeDeg: 44.06,
  longitudeDeg: -121.32,
  heightMeters: 1100,
};
const heading = 85;
const samples = [
  { launcher: launchers[0], goal: 150 },
  { launcher: launchers[4], goal: 62_000 },
  { launcher: launchers[6], goal: 1_300_000 },
  { launcher: launchers[8], goal: 8_000_000 },
];

describe("distance-directed launch", () => {
  it.each(samples)("resolves $goal meters using $launcher.name", ({ launcher, goal }) => {
    const { plan } = planFlight({ origin, launcher, heading, meters: goal });
    expect(plan).toBeDefined();
    if (!plan) throw new Error("Missing plan");
    const actual = previewAim(origin, launcher, heading, plan.elevation, plan.power);
    expect(actual.status).toBe("landed");
    expect(actual.rangeMeters).toBe(plan.meters);
    expect(plan.meters).toBeLessThanOrEqual(goal);
    expect(goal - plan.meters).toBeLessThanOrEqual(Math.max(0.75, goal * 0.003));
    expect(plan.power).toBeGreaterThan(0);
    expect(plan.power).toBeLessThanOrEqual(100);
    expect(plan.elevation).toBeGreaterThan(0);
  });

  it("respects a reachable desktop pitch while keeping pull in meters", () => {
    const launcher = launchers[0];
    const preferredElevation = 27.4;
    const pulled = previewAim(origin, launcher, 129, preferredElevation, 70).rangeMeters;
    if (!pulled) throw new Error("Fixture did not produce a landing");
    const { plan } = planFlight({
      origin,
      launcher,
      heading: 129,
      meters: pulled,
      preferredElevation,
    });
    expect(plan?.elevation).toBe(preferredElevation);
    expect(plan?.meters).toBeCloseTo(pulled, 0);
  });

  it("keeps automatic air loft only as a fallback for an unreachable angle", () => {
    const launcher = launchers[0];
    const preferredElevation = 89.9;
    const meters = 150;
    const result = planFlight({ origin, launcher, heading, meters, preferredElevation });
    expect(result.plan).toBeDefined();
    expect(result.plan?.elevation).not.toBe(preferredElevation);
    expect(result.plan?.meters).toBeCloseTo(meters, 0);
  });

  it("returns an honest nearest landing rather than firing a weak shot out of range", () => {
    const launcher = launchers[0];
    const result = planFlight({ origin, launcher, heading, meters: 50_000 });
    expect(result.plan).toBeUndefined();
    expect(result.nearest?.meters).toBeLessThan(1_000);
    expect(planFlight({ origin, launcher, heading, meters: 0 }).plan).toBeUndefined();
  });

  it("scales pull to real distance and keeps a long flight on the globe", () => {
    expect(requestedRange(1609.344, 50)).toBeCloseTo(804.672);
    expect(requestedRange(1609.344, 90)).toBeGreaterThan(requestedRange(1609.344, 40));
    // A shot may fly past the far side of the Earth; only a full lap is the ceiling.
    expect(requestedRange(28_968_192, 100)).toBe(28_968_192);
    expect(requestedRange(50_000_000, 100)).toBeLessThan(40_010_000);
  });

  it("lets Planet Buster fly its full 18,000 miles, past the far side of the Earth", () => {
    const launcher = launchers.find(({ id }) => id === "planet");
    if (!launcher) throw new Error("Missing Planet Buster");
    const goal = requestedRange(launcher.range, 100);
    expect(goal / 1609.344).toBeCloseTo(18_000, 0);
    const { plan } = planFlight({ origin, launcher, heading, meters: goal });
    expect(plan).toBeDefined();
    expect(plan?.meters).toBeLessThanOrEqual(goal);
    expect(goal - (plan?.meters ?? 0)).toBeLessThanOrEqual(goal * 0.003);
    expect(plan?.meters).toBeGreaterThan(20_003_931);
    // A full-range power search over every angle: about 3 s here, well over 5 s on a shared CI
    // runner. The app runs it in a worker, so the time is the test's, not the player's.
  }, 30_000);
});
