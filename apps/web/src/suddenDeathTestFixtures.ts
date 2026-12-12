/** suddenDeathTestFixtures game code and checks. */
import type { ArchivedShot } from "./matchHistory";
import { advanceRoom, createRoom, joinRoom, startRoom, submitScored } from "./room";

export function archiveGame() {
  const runner = "gopher-a";
  const winner = "gopher-b";
  const lobby = joinRoom(createRoom("BURROW", runner, "Acorn"), winner, "Moxie", false);
  let match = startRoom({ ...lobby, rounds: 2 }, 123456);
  const archive: ArchivedShot[] = [];
  const launch = { launcherId: "planet", azimuthDeg: 101, elevationDeg: 30, power: 0.4 };
  for (let r = 0; r < 2; r++) {
    for (const [playerId, score] of [
      [runner, 300],
      [winner, 800],
    ] as const) {
      match = submitScored(
        match,
        { playerId, score, rawScore: score, missMeters: 25000, status: "landed", launch },
        r,
      );
      archive.push({
        playerId,
        round: r + 1,
        originId: match.originId,
        targetId: match.targetIds[r] ?? "photo-times-square",
        tolerance: 10,
        score,
        launch,
      });
    }
    match = advanceRoom(match);
  }
  return { runner, winner, match, archive };
}
