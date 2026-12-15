/** The Best shot globe stays tied to the local journal, not the target or assisted score. */
import { groundTrackMeters } from "@gopher/engine";
import { expect, it } from "vitest";
import { reconstructRoomShot } from "../roomShotReplay";
import { measureShot } from "./measure";
import { readSnapshot } from "./readSnapshot";
import { shotbookRoute } from "./shotbookRoute";

it("replays a stored launch and keeps its actual landing separate from the target", () => {
  const origin = {
    id: "shot-start",
    name: "Launch",
    point: { latitudeDeg: 44, longitudeDeg: -115, heightMeters: 0 },
  };
  const target = {
    id: "shot-target",
    name: "Target",
    point: { latitudeDeg: 45, longitudeDeg: -100, heightMeters: 0 },
  };
  const launch = { launcherId: "country", azimuthDeg: 75, elevationDeg: 29, power: 0.75 };
  const raw = reconstructRoomShot(launch, origin, target, 0)?.raw;
  if (!raw?.landing) throw Error("Missing test landing");
  const serialized = {
    at: 42,
    origin,
    target,
    shot: { ...launch, mode: raw.mode },
    raw: {
      landing: raw.landing,
      distanceMeters: groundTrackMeters(raw.trajectory),
      missMeters: raw.missMeters,
    },
  };
  const snapshot = readSnapshot(serialized);
  if (!snapshot) throw Error("Missing snapshot");
  const globe = shotbookRoute(measureShot(snapshot));
  expect(globe).toMatchObject({ landing: raw.landing, target: target.point });
  expect(globe?.trajectory).toHaveLength(raw.trajectory.length);
  expect(raw.landing).not.toEqual(target.point);
  const legacy = readSnapshot({
    ...serialized,
    shot: { mode: "flight", azimuthDeg: 75, elevationDeg: 29 },
  });
  if (!legacy) throw Error("Missing legacy snapshot");
  const old = shotbookRoute(measureShot(legacy));
  expect(old).toMatchObject({ landing: raw.landing, trajectory: undefined, score: undefined });
});
