/** Replicate the first accepted post-verdict choice through the normal room log. */
import type { RoomState } from "./room";
import type { AppealCommand, CourtRuling } from "./roomAppeals";

const chooseEvidenceMs = 12_000;
export const courtReactionHoldMs = 2500;
interface OfferSeed {
  round: number;
  ticket: string;
  readyAt: number;
}
export type CourtOffer =
  | (OfferSeed & { kind: "open" })
  | (OfferSeed & { kind: "proceed" })
  | (OfferSeed & { kind: "reserved"; who: string; expiresAt: number });

/** A viewer's decision is accepted once, keyed to the verdict everyone is watching. */
export function courtTurnChoice(
  state: RoomState,
  who: string,
  round: number,
  at: number,
  command: AppealCommand,
): RoomState {
  const offer = state.courtOffer;
  if (!offer || offer.round !== round || offer.ticket !== command.ticket) return state;
  if (command.action === "release") return releaseReservation(state, who);
  if (offer.kind !== "open" || at < offer.readyAt) return state;
  const { ticket, readyAt } = offer;
  if (command.action === "again") {
    if (!state.results.some((shot) => shot.playerId === who && shot.status !== "no-shot"))
      return state;
    return updateOffer(state, {
      kind: "reserved",
      round,
      ticket,
      readyAt,
      who,
      expiresAt: at + chooseEvidenceMs,
    });
  }
  return command.action === "proceed"
    ? updateOffer(state, { kind: "proceed", round, ticket, readyAt })
    : state;
}

function updateOffer(state: RoomState, courtOffer: CourtOffer): RoomState {
  return {
    ...state,
    courtOffer,
    revealAdvanceAt: null,
    revision: state.revision + 1,
  };
}

function releaseReservation(state: RoomState, who: string): RoomState {
  const offer = state.courtOffer;
  if (offer?.kind !== "reserved" || offer.who !== who) return state;
  const { round, ticket, readyAt } = offer;
  return updateOffer(state, { kind: "open", round, ticket, readyAt });
}

/** Open the common choice only when the final queued hearing has a ruling. */
export function offerCourtTurn(state: RoomState, ruling: CourtRuling): RoomState {
  if (!ruling.shared || state.scoreAppealCases?.some(({ shared }) => shared)) return state;
  return updateOffer(state, {
    kind: "open",
    round: ruling.round,
    ticket: ruling.ticket,
    readyAt: ruling.ruledAt + courtReactionHoldMs,
  });
}

/** A reserved claimant has a short chance to pick their exhibit. */
export function courtReservationExpired(state: RoomState, now: number): boolean {
  return state.courtOffer?.kind === "reserved" && now >= state.courtOffer.expiresAt;
}

/** An abandoned evidence picker is released rather than stranding the room. */
export function expireCourtReservation(state: RoomState, now: number): RoomState {
  const offer = state.courtOffer;
  return offer?.kind === "reserved" && now >= offer.expiresAt
    ? releaseReservation(state, offer.who)
    : state;
}

/** Prevent a viewer from bypassing the first-choice arbitration with a direct filing. */
export function courtCanFile(state: RoomState, who: string, at: number): boolean {
  const offer = state.courtOffer;
  if (!offer) return true;
  return offer.kind === "reserved" && offer.who === who && at < offer.expiresAt;
}
