/** Project room timer events onto this browser's clock using directly observed peers. */
import type { RoomState } from "./room";
import type { RoomEvent, RoomEventBody } from "./roomLog";

function senderClockTime(event: RoomEvent): number | undefined {
  if (event.body.kind === "trivia-replay" || event.body.kind === "expire") return undefined;
  if (event.body.kind === "advance") return event.body.aimAt;
  return event.at;
}

export class RoomClockSync {
  // Best observed one-way offset; delayed digests cannot push the estimate later.
  private readonly offset = new Map<string, number>();

  observed(event: RoomEvent, now: number): void {
    const time = senderClockTime(event);
    if (time === undefined) return;
    const old = this.offset.get(event.peer);
    if (old === undefined || now - time < old) this.offset.set(event.peer, now - time);
  }

  private latest(log: readonly RoomEvent[], kinds: readonly RoomEventBody["kind"][]): number {
    for (let i = log.length - 1; i >= 0; i--) {
      const event = log[i];
      if (event && kinds.includes(event.body.kind)) return this.offset.get(event.peer) ?? 0;
    }
    return 0;
  }

  /** Project shared animation timing; the canonical log stays unchanged. */
  court(shown: RoomState): Partial<RoomState> {
    if (!shown.scoreAppealCases?.length && !shown.courtRulings?.length) return {};
    return {
      scoreAppealCases: shown.scoreAppealCases?.map((item) => ({
        ...item,
        filedAt: this.forPeer(item.who, item.filedAt),
      })),
      courtRulings: shown.courtRulings?.map((ruling) => ({
        ...ruling,
        filedAt: this.forPeer(ruling.who, ruling.filedAt),
        ruledAt: this.forPeer(ruling.who, ruling.ruledAt),
      })),
    };
  }

  /** Convert a sender's courtroom event time to this tab's clock. */
  forPeer(peer: string, time: number): number {
    return time + (this.offset.get(peer) ?? 0);
  }

  round(room: RoomState, log: readonly RoomEvent[]): number {
    return room.aimClock
      ? (this.offset.get(room.aimClock.peer) ?? 0)
      : this.latest(log, ["start", "advance"]);
  }

  review(log: readonly RoomEvent[]): number {
    return this.latest(log, ["review"]);
  }
}
