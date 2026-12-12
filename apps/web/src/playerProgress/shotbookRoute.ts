/** Rebuild just the featured shot; never draw a guessed line to a saved landing. */
import { surfaceDistanceMeters } from "@gopher/engine";
import type { MatchGlobeShot } from "../matchGlobeScene";
import { reconstructRoomShot } from "../roomShotReplay";
import type { MeasuredShot } from "./measure";
import { shotQuality } from "./summarize";

export function shotbookRoute(shot: MeasuredShot): MatchGlobeShot | undefined {
  const replay = shot.replay;
  if (!replay) return;
  const { origin, target, landing } = replay;
  const originName = origin.name ?? "Launch";
  const targetName = target.name ?? "Target";
  const replayed = replay.replayLaunch
    ? reconstructRoomShot(
        replay.replayLaunch,
        { id: "shotbook-origin", name: originName, point: origin.point },
        { id: target.id, name: targetName, point: target.point },
        0,
      )?.raw
    : undefined;
  return {
    round: 1,
    origin: origin.point,
    originName,
    target: target.point,
    targetName,
    landing,
    trajectory: confirmedTrajectory(replayed, landing, shot.mode),
    local: true,
    mode: shot.mode,
    score: Math.round(shotQuality(shot)),
    color: "#ffdc75",
  };
}

function confirmedTrajectory(
  replayed: NonNullable<ReturnType<typeof reconstructRoomShot>>["raw"] | undefined,
  landing: NonNullable<MeasuredShot["replay"]>["landing"],
  mode: MeasuredShot["mode"],
) {
  if (!landing || !replayed?.landing || replayed.mode !== mode) return undefined;
  return surfaceDistanceMeters(replayed.landing, landing) < 50 ? replayed.trajectory : undefined;
}
