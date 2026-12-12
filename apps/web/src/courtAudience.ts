/** Choose a shared hearing without cutting away from a verdict already being watched. */
import type { RoomState } from "./room";
import type { CourtCase, CourtRuling } from "./roomAppeals";

const holdReactionMs = 3000;

/** A filed case continues at its room-synchronized clock even when its viewer closes the scene. */
export function liveCase(state: RoomState, own: string | undefined): CourtCase | undefined {
  return state.scoreAppealCases?.find(
    (item) => item.shared && item.who !== own && item.round === state.round,
  );
}

function offeredRuling(state: RoomState, dismissed: ReadonlySet<string>) {
  const offer = state.courtOffer;
  if (offer?.kind !== "open" || dismissed.has(offer.ticket + ":verdict")) return;
  const verdict = state.courtRulings?.find(({ ticket }) => ticket === offer.ticket);
  return verdict ? { item: verdict, dismissAt: undefined, decision: verdict.decision } : undefined;
}

/** Keep an existing hearing long enough to see its reaction, otherwise watch the next one. */
export function watchedCase(
  state: RoomState,
  dismissed: ReadonlySet<string>,
  own: string | undefined,
  preferred?: string,
) {
  function visible(item: CourtCase) {
    return (
      item.shared && item.who !== own && item.round === state.round && !dismissed.has(item.ticket)
    );
  }
  const now = Date.now();
  const pending = (state.scoreAppealCases ?? []).filter(visible);
  const recent = (state.courtRulings ?? []).filter(
    (item) => visible(item) && now < item.ruledAt + holdReactionMs,
  );
  const offer = offeredRuling(state, dismissed);
  if (offer) return offer;
  const ruling = recent.find(({ ticket }) => ticket === preferred);
  if (ruling)
    return { item: ruling, dismissAt: ruling.ruledAt + holdReactionMs, decision: ruling.decision };
  const active = pending.find(({ ticket }) => ticket === preferred) ?? pending[0];
  if (active) return { item: active, dismissAt: undefined, decision: undefined };
  const last = recent.at(-1);
  return last && { item: last, dismissAt: last.ruledAt + holdReactionMs, decision: last.decision };
}

/** Finish your reaction before the next pending hearing takes this screen. */
export function localReactionEnd(state: RoomState, ruling: CourtRuling | undefined) {
  if (ruling?.shared && state.scoreAppealCases?.some(({ shared }) => shared))
    return ruling.ruledAt + 3000;
  return undefined;
}
