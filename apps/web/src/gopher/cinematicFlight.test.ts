/** The Studio changes the camera and replay clock, not the ballistic shape. */
import { Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { advanceReplay, journeyVeil } from "./cinematicDirector";
import {
  apexOrbit,
  cinematicContactSeconds,
  cinematicFlightSeconds,
  createCinematicRoute,
  flightChapter,
  flightRuntime,
  type CinematicLaunch,
} from "./cinematicFlight";

const short: CinematicLaunch = {
  launcher: "toothpick",
  power: 0.55,
  elevation: 25,
  impact: "ground",
};
const storm: CinematicLaunch = {
  launcher: "continent",
  power: 0.93,
  elevation: 59,
  impact: "ground",
};
const high: CinematicLaunch = {
  launcher: "planet",
  power: 0.97,
  elevation: 67,
  impact: "building",
};
const start = new Vector3(0.18, 1.12, 0.25);
const pos = new Vector3();
const tangent = new Vector3();

describe("ballistic Studio flight", () => {
  it("is one constant-gravity arc from the real launcher seat to contact", () => {
    const route = createCinematicRoute(start, high);
    const points = [0, 0.25, 0.5, 0.75, 1].map((t) => {
      route.sample(t * cinematicContactSeconds, pos, tangent);
      return pos.clone();
    });
    expect(points[0]?.equals(start)).toBe(true);
    for (let i = 0; i < 3; i++) {
      const a = points[i],
        b = points[i + 1],
        c = points[i + 2];
      if (!a || !b || !c) throw Error("Missing route sample");
      expect(c.z - 2 * b.z + a.z).toBeCloseTo(0, 8);
      expect(c.y - 2 * b.y + a.y).toBeCloseTo(
        -2 * (route.apexHeight - start.y) * ((0.25 * cinematicContactSeconds) / route.apex) ** 2,
        8,
      );
    }
    route.sample(cinematicFlightSeconds, pos, tangent);
    expect(pos.distanceTo(route.touchdown)).toBeLessThan(1e-8);
    expect(pos.y).toBeCloseTo(3.33);
  });

  it("gates layers by power and elevation, and avoids unreachable rooftop impacts", () => {
    const runs = [short, storm, high].map((input) => createCinematicRoute(start, input));
    expect(runs.map((route) => Boolean(route.crossing("cloud")))).toEqual([false, true, true]);
    expect(runs.map((route) => Boolean(route.crossing("storm")))).toEqual([false, true, true]);
    expect(runs.map((route) => Boolean(route.crossing("atmosphere")))).toEqual([
      false,
      false,
      true,
    ]);
    expect(
      createCinematicRoute(start, { ...high, elevation: 5 }).crossing("storm"),
    ).toBeUndefined();
    expect(createCinematicRoute(start, { ...high, power: 0.1 }).crossing("cloud")).toBeUndefined();
    expect(createCinematicRoute(start, { ...short, impact: "building" }).impact).toBe("ground");
  });

  it("holds the actual apex for each arc and makes one full eased camera circuit", () => {
    for (const input of [short, { ...short, elevation: 0 }, storm, high]) {
      const route = createCinematicRoute(start, input);
      const frames = Array.from({ length: 200 }, (_, i) =>
        route.frame((flightRuntime(input) * i) / 199),
      );
      const pause = frames.filter((frame) => frame.hovering);
      expect(pause.length).toBeGreaterThan(15);
      expect(pause.every((frame) => frame.time === route.apex)).toBe(true);
      expect(pause.every((frame) => flightChapter(route, frame) === "Apex · weightless")).toBe(
        true,
      );
      route.sample(route.apex, pos, tangent);
      expect(tangent.y).toBeCloseTo(0, 8);
    }
    const base = new Vector3(4, 1.2, 0);
    expect(apexOrbit(pos, base, 0).distanceTo(base)).toBeCloseTo(0);
    expect(apexOrbit(pos, base, 0.5).x).toBeCloseTo(-4);
    expect(apexOrbit(pos, base, 1).distanceTo(base)).toBeCloseTo(0);
    expect(journeyVeil(-1, true)).toBe(0);
    expect(advanceReplay(1.3, 0.02, 0)).toBe(1.3);
  });
});
