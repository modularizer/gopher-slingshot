/** Compare against replay physics rather than assuming one universally ideal loft. */
import { describe, expect, it } from "vitest";
import { planFlight } from "./flightRangePlanner";
import { idealLaunchSearch } from "./useIdealLaunch";

const origin = { latitudeDeg: 0, longitudeDeg: -130, heightMeters: 0 };
const target = { ...origin, longitudeDeg: -129.98 };

describe("launch review reference", () => {
  it("finds a playable loft with the fired launcher when it has enough range", () => {
    const { launcher, ...search } = idealLaunchSearch(origin, target, "sapling", undefined);
    expect(launcher.id).toBe("sapling");
    const { plan } = planFlight({ ...search, launcher });
    expect(plan?.elevation).toBeGreaterThan(0);
    expect(Math.abs((plan?.meters ?? 0) - search.meters)).toBeLessThan(search.meters * 0.003);
  });

  it("identifies a stronger launcher and retains the scored route when present", () => {
    const search = idealLaunchSearch(origin, target, "grass", {
      distanceMeters: 25_000_000,
      heading: 270,
    });
    expect(search.heading).toBe(270);
    expect(search.meters).toBe(25_000_000);
    expect(search.alternateLauncher).toBe("Planet Buster");
  });
});
