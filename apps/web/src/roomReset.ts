/** Restore lobby controls without discarding guests' identities. */
import type { RoomState } from "./room";
import { change } from "./roomMembership";
import { releaseDuplicates, restorePlayerSeats, releaseMatchAssignments } from "./roomCostumes";

/** Return to a room lobby without discarding guest identities or spectators. */
export function resetRoom(state: RoomState, now = Date.now()): RoomState {
  if (state.phase !== "complete") return state;
  const next = change(state, {
    phase: "lobby",
    lobbyOpenedAt: now,
    lobbyCycle: (state.lobbyCycle ?? 0) + 1,
    turnEndsAt: null,
    triviaPlayback: null,
    aimClock: null,
    turnTimedOut: false,
    round: 0,
    targetIds: [],
    roundOriginIds: [],
    results: [],
    players: releaseDuplicates(
      restorePlayerSeats(releaseMatchAssignments(state.players)).map((p) => ({
        ...p,
        total: 0,
        submitted: false,
        ready: !p.spectator && p.id === state.hostId,
      })),
      state.costumeSharing,
    ),
  });
  delete next.matchId;
  delete next.scoreAppealCases;
  delete next.scoreAppealCount;
  delete next.courtRulings;
  delete next.courtOffer;
  delete next.scoreAppealAwards;
  delete next.robinHoodRaid;
  delete next.sabotage;
  delete next.prankGifts;
  delete next.gagOGramChoice;
  delete next.gagConsent;
  return next;
}
