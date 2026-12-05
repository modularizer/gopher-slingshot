/** The Studio changes the camera and replay clock, not the ballistic shape. */
import { Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { advanceReplay, journeyVeil } from "./cinematicDirector";
import { createScoredCinematicRoute, scoredFilmSeconds } from "./scoredCinematicRoute";
import type { EngineFlightTrack } from "./engineFlightTrack";
import { flightClock } from "./cinematicPacing";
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
      expect(pause.length).toBeGreaterThan(8);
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

function required(time: number | undefined): number {
  if (time === undefined) throw new Error("Expected the flight layer");
  return time;
}

function verifyPacing(
  route: ReturnType<typeof createCinematicRoute>,
  total: number,
  oldHold: number,
): void {
  const tail = cinematicFlightSeconds - cinematicContactSeconds;
  const movingBefore = total - oldHold - tail;
  const apex = route.playbackTime(route.apex);
  const ascent = required(route.crossing("atmosphere"));
  const descent = required(route.crossing("atmosphere", true));
  const oldAscent = (ascent / cinematicContactSeconds) * movingBefore;
  const oldInSpace = ((descent - ascent) / cinematicContactSeconds) * movingBefore + oldHold;
  expect(route.playbackTime(ascent)).toBeGreaterThan(oldAscent);
  expect(route.playbackTime(descent) - route.playbackTime(ascent)).toBeLessThan(oldInSpace);
  expect(route.frame(apex + 0.25).hovering).toBe(true);
  expect(route.frame(apex + oldHold).hovering).toBe(false);
  expect(route.playbackTime(cinematicContactSeconds)).toBeCloseTo(total - tail, 9);
  expect(route.frame(total).time).toBeCloseTo(cinematicFlightSeconds, 9);
  const times = Array.from({ length: 241 }, (_, i) => route.frame((i * total) / 240).time);
  expect(times.every((time, i) => time >= (times[i - 1] ?? 0))).toBe(true);
  for (const layer of ["cloud", "storm", "atmosphere"] as const) {
    const crossing = required(route.crossing(layer));
    expect(route.frame(route.playbackTime(crossing)).time).toBeCloseTo(crossing, 7);
  }
}

describe("flight film pacing", () => {
  it("spends more time climbing and less time high in the Studio, with the same runtime", () => {
    const route = createCinematicRoute(start, high);
    verifyPacing(route, flightRuntime(high), 1.4);
    expect(required(route.passes.treetops)).toBeLessThan(required(route.passes.birds));
    expect(required(route.passes.birds)).toBeLessThan(required(route.passes.plane));
    expect(required(route.passes.plane)).toBeLessThan(route.apex);
  });

  it("retimes an engine track without changing its path, landing or end time", () => {
    const track: EngineFlightTrack = {
      durationSeconds: 480,
      points: Array.from({ length: 49 }, (_, index) => ({
        seconds: index * 10,
        forwardMeters: index * 12500,
        eastMeters: index * -110,
        heightMeters: index * (48 - index) * 200,
      })),
    };
    const route = createScoredCinematicRoute(start, track);
    verifyPacing(route, scoredFilmSeconds(track), 1);
    route.sample(cinematicContactSeconds, pos, tangent);
    expect(pos.distanceTo(route.touchdown)).toBeLessThan(1e-8);
    expect(track.points[24]?.heightMeters).toBe(115200);
    expect(required(route.passes.plane)).toBeLessThan(route.apex);
  });

  it("keeps the climb readable even when an extreme arc spends most of its path above weather", () => {
    const contact = cinematicContactSeconds;
    const peak = 1800;
    const apex = contact / 2;
    const upperAir = 54;
    const crossing = (contact / 2) * (1 - Math.sqrt(1 - upperAir / peak));
    const clock = flightClock({
      contact,
      apex,
      upperAir,
      movement: 9.5,
      originalHold: 1.4,
      total: 12.35,
      altitude: (time) => peak * (1 - ((time - apex) / apex) ** 2),
    });
    expect(clock.playbackTime(crossing)).toBeGreaterThan(2.8);
    expect(clock.playbackTime(contact - crossing) - clock.playbackTime(crossing)).toBeLessThan(7);
  });

  it("does not add unvisited terrain, bird, airplane or weather beats to a weak shot", () => {
    const weak = createCinematicRoute(start, { ...short, power: 0.03, elevation: 20 });
    expect(weak.passes).toEqual({ treetops: undefined, plane: undefined, birds: undefined });
    expect(weak.crossing("cloud")).toBeUndefined();
    const track: EngineFlightTrack = {
      durationSeconds: 5,
      points: [0, 2.5, 5].map((seconds, index) => ({
        seconds,
        forwardMeters: 320 * index,
        eastMeters: 0,
        heightMeters: index === 1 ? 18 : 0,
      })),
    };
    expect(createScoredCinematicRoute(start, track).passes).toEqual(weak.passes);
  });
});
