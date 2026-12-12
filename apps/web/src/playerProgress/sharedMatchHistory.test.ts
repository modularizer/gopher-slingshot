/** Compare only exact identifiers and locally recorded final scores. */
import { describe, expect, it } from "vitest";
import { createRoom, type RoomPlayer } from "../room";
import type { ArchivedShot } from "../matchHistory";
import { sharedMatchScores, type SavedMatch } from "./matchLedger";

const room = createRoom("ROOM", "me", "Sage");
const own = room.players[0] as RoomPlayer;
const rival = { ...own, id: "rival", total: 420 };
const namesake = { ...rival, id: "namesake", total: 560 };
const shot = (id?: string): ArchivedShot => ({
  playerId: id,
  score: 0,
  round: 1,
  originId: "london",
  targetId: "paris",
  tolerance: 1,
  launch: { launcherId: "planet", azimuthDeg: 0, elevationDeg: 0, power: 0.5 },
});
const completed: SavedMatch = {
  key: "closed",
  localId: "me",
  at: 42,
  shots: [shot(), shot("rival")],
  state: { ...room, phase: "complete", players: [{ ...own, total: 0 }, rival, namesake] },
};

describe("revealing match scores we've played together", () => {
  it("matches IDs, not display names, and retains legitimate zero totals", () => {
    expect(sharedMatchScores([completed], "namesake")).toEqual([]);
    expect(sharedMatchScores([completed], "me")).toEqual([]);
    expect(sharedMatchScores([completed], "rival")).toEqual([
      {
        key: "closed",
        at: 42,
        course: expect.any(String) as unknown,
        ownScore: 0,
        peerScore: 420,
      },
    ]);
  });

  it("does not present partial games, idle members, or missing and invalid totals", () => {
    expect(
      sharedMatchScores(
        [
          { ...completed, state: { ...completed.state, phase: "reveal" } },
          { ...completed, shots: [{ ...shot("rival"), launch: undefined }, shot()] },
          { ...completed, shots: [shot("rival")] },
          {
            ...completed,
            state: { ...completed.state, players: [own, { ...rival, total: Number.NaN }] },
          },
          { ...completed, state: { ...completed.state, players: [own, namesake] } },
        ],
        "rival",
      ),
    ).toEqual([]);
  });

  it("works when GPS-origin peer shots have been withheld and puts newer games first", () => {
    const archived = {
      ...completed,
      key: "new",
      at: 65,
      participantIds: ["me", "rival"],
      shots: [shot()],
    };
    expect(sharedMatchScores([completed, archived], "rival").map(({ key }) => key)).toEqual([
      "new",
      "closed",
    ]);
  });
});
