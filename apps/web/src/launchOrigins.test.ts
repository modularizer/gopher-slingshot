/** GPS and virtual starts round-trip and obey the room's origin authority. */
import { submitRoom } from "./roomScoring";
import { describe, expect, it } from "vitest";
import { Vector3 } from "three";
import { simulatePhysicalShot } from "@gopher/engine";
import { coordinateOrigin, resolveOrigin, validOriginId } from "./launchOrigins";
import { configureRoom, createRoom, startRoom } from "./room";
import { roomView } from "./roomView";
import { reconstructRoomShot } from "./roomShotReplay";
import { decodePeerMessage } from "./peerValidation";
import { projectOrientation } from "./controls";
import { scoredFlightTrack } from "./gopher/engineFlightTrack";
import { cinematicContactSeconds } from "./gopher/cinematicFlight";
import { createScoredCinematicRoute } from "./gopher/scoredCinematicRoute";

const host = "host0000";
const measure = {
  latitudeDeg: 44.0811523,
  longitudeDeg: -121.3060376,
  heightMeters: 0,
};
const virtual = { latitudeDeg: 10, longitudeDeg: 20, heightMeters: 52 };
function requireOrigin(source: "gps" | "virtual", point: typeof measure): string {
  const place = coordinateOrigin(source, point);
  if (!place) throw new Error("Invalid test coordinates");
  return place.id;
}

describe("verified geographic origin paths", () => {
  it("keeps GPS rounded, preserves set height, and rejects malformed/noncanonical IDs", () => {
    const gps = requireOrigin("gps", measure);
    expect(resolveOrigin(gps)?.point).toEqual({
      latitudeDeg: 44.08115,
      longitudeDeg: -121.30604,
      heightMeters: 0,
    });
    expect(resolveOrigin(requireOrigin("virtual", virtual))?.point).toEqual(virtual);
    expect(coordinateOrigin("gps", { ...measure, latitudeDeg: 91 })).toBeUndefined();
    expect(validOriginId("geo:gps:99.00000:0.00000:0.0")).toBe(false);
    expect(validOriginId("geo:virtual:10:20:52")).toBe(false);
  });

  it("uses the frozen shared coordinate even if a client supplies a different position", () => {
    const fixed = requireOrigin("virtual", virtual);
    const gps = requireOrigin("gps", measure);
    const lobby = configureRoom(
      createRoom("EXAMPLE-ROOM", host, "Host"),
      "world",
      fixed,
      3,
      true,
      1,
      false,
    );
    const playing = startRoom(lobby, 4);
    const state = submitRoom(
      playing,
      host,
      {
        launcherId: "planet",
        azimuthDeg: 30,
        elevationDeg: -25,
        power: 0.72,
        originId: gps,
      },
      0,
    );
    const view = roomView(state, host, null, gps);
    expect(state.phase).toBe("reveal");
    expect(view.origin?.point).toEqual(virtual);
    const launch = state.results[0]?.launch;
    const replay =
      launch && view.origin && view.target
        ? reconstructRoomShot(launch, view.origin, view.target, state.toleranceDegrees)
        : null;
    expect(replay?.raw.start.latitudeDeg).toBe(virtual.latitudeDeg);
    expect(state.results[0]?.launch.originId).toBeUndefined();
  });

  it("scores and replays the committed personal origin when the host enables it", () => {
    const gps = requireOrigin("gps", measure);
    const fixed = requireOrigin("virtual", virtual);
    const lobby = configureRoom(
      createRoom("EXAMPLE-ROOM", host, "Host"),
      "world",
      fixed,
      3,
      true,
      1,
      true,
    );
    const shot = {
      kind: "shot",
      id: host,
      round: 0,
      launch: {
        launcherId: "planet",
        azimuthDeg: 30,
        elevationDeg: -25,
        power: 0.72,
        originId: gps,
      },
    };
    expect(decodePeerMessage("GS1:" + JSON.stringify(shot))).toEqual(shot);
    const state = submitRoom(startRoom(lobby, 4), host, shot.launch, 0);
    expect(state.results[0]?.launch.originId).toBe(gps);
    const view = roomView(state, host, null, fixed);
    expect(view.origin?.id).toBe(gps);
    const launch = state.results[0]?.launch;
    const replay =
      launch && view.origin && view.target
        ? reconstructRoomShot(launch, view.origin, view.target, state.toleranceDegrees)
        : null;
    expect(replay?.raw.start.latitudeDeg).toBe(44.08115);
  });
});

describe("device-axis aim", () => {
  it("keeps pointing north when the phone's top edge crosses below the horizon", () => {
    for (const beta of [40, 7, 0, -7, -25, -65]) {
      const reading = projectOrientation({ alpha: 0, beta, gamma: 0 }, 0);
      expect(reading?.heading).toBeCloseTo(0);
      expect(reading?.elevation).toBeCloseTo(beta);
    }
  });

  it("handles portrait pitch, landscape rotation and compass fallback", () => {
    expect(projectOrientation({ alpha: 270, beta: 30, gamma: 0 }, 0)?.heading).toBeCloseTo(90);
    expect(projectOrientation({ alpha: 270, beta: 30, gamma: 0 }, 0)?.elevation).toBeCloseTo(30);
    expect(projectOrientation({ alpha: 0, beta: 0, gamma: 0 }, 90)?.heading).toBeCloseTo(90);
    expect(
      projectOrientation({ alpha: null, beta: 0, gamma: null, webkitCompassHeading: 321 }, 0)
        ?.heading,
    ).toBeCloseTo(321);
    expect(projectOrientation({ alpha: null, beta: 20, gamma: null }, 0)).toBeNull();
  });
});

describe("scored cinema", () => {
  it("starts at release and stops at the engine landing sample, preserving its altitude and time", () => {
    const shot = simulatePhysicalShot(
      { latitudeDeg: 0, longitudeDeg: 0, heightMeters: 0 },
      { latitudeDeg: 0, longitudeDeg: 1, heightMeters: 0 },
      {
        azimuthDeg: 90,
        elevationDeg: 35,
        power: 1,
        maxSpeedMetersPerSecond: 900,
        maxTunnelMeters: 10000,
      },
    );
    const track = scoredFlightTrack(shot);
    if (!track) throw new Error("Test flight failed to land");
    expect(track.points.at(-1)?.seconds).toBe(shot.durationSeconds);
    expect(track.points.at(-1)?.heightMeters).toBeCloseTo(shot.landing?.heightMeters ?? NaN);
    const release = new Vector3(2, 1.4, 0);
    const route = createScoredCinematicRoute(release, track);
    const point = new Vector3();
    const direction = new Vector3();
    route.sample(0, point, direction);
    expect(point.toArray()).toEqual(release.toArray());
    route.sample(cinematicContactSeconds, point, direction);
    expect(point.toArray()).toEqual(route.touchdown.toArray());
    expect(route.altitude(cinematicContactSeconds) * 1000).toBeCloseTo(
      shot.landing?.heightMeters ?? NaN,
    );
    route.sample(cinematicContactSeconds + 1, point, direction);
    expect(point.toArray()).toEqual(route.touchdown.toArray());
    expect(scoredFlightTrack({ ...shot, status: "escaped" })).toBeUndefined();
  });
});
