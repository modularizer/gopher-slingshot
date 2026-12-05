/** Rank changes are built from published scores, not hidden shots or spectators. */
import { describe, expect, it } from "vitest";
import { createRoom, joinRoom, type RoomState } from "./room";
import { podiumOrder, roomPodium } from "./podiumResults";

const lead = "leader000001";
const challenger = "player000002";
const viewer = "viewer000003";
const initial = joinRoom(
  joinRoom(createRoom("RANK", lead, "Milo"), challenger, "Hazel", false),
  viewer,
  "Scout",
  true,
);
function round(phase: RoomState["phase"]): RoomState {
  return {
    ...initial,
    phase,
    results: [
      {
        playerId: challenger,
        score: 600,
        rawScore: 590,
        status: "landed",
        missMeters: 480,
        launch: {
          launcherId: "grass",
          azimuthDeg: 45,
          elevationDeg: -20,
          power: 1,
        },
      },
    ],
    players: initial.players.map((player) => ({
      ...player,
      total: player.id === lead ? 400 : player.id === challenger ? 850 : 800,
    })),
  };
}

describe("result podium", () => {
  it("compares the prior leaderboard with the final order when the round is revealed", () => {
    const { before, after } = roomPodium(round("reveal"));
    expect(before.map(({ id, score }) => [id, score])).toEqual([
      [lead, 400],
      [challenger, 250],
    ]);
    expect(after.map(({ id, score }) => [id, score])).toEqual([
      [challenger, 850],
      [lead, 400],
    ]);
    expect(podiumOrder(before)).not.toBe(podiumOrder(after));
  });

  it("doesn't expose hidden score or move characters while blind shots are still pending", () => {
    const { before, after } = roomPodium(round("aim"));
    expect(before).toEqual(after);
    expect(after[1]?.score).toBe(250);
  });

  it("keeps an equal place for tied scores and animation stable for score-only changes", () => {
    const { after } = roomPodium(initial);
    expect(after.map(({ place }) => place)).toEqual([1, 1]);
    expect(podiumOrder(after)).toBe(podiumOrder(after.map((entry) => ({ ...entry, score: 1 }))));
  });
});
