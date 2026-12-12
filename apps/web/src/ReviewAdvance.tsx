/** Mark yourself ready for the next round; once everyone is, a shared countdown moves the room on. */
import { AdvanceCountdownButton, AdvanceCountdownStatus } from "./AdvanceCountdownButton";
import { hasCourtHold } from "./roomAppeals";
import { podiumHoldSeconds } from "./resultDelays";
import type { RoomRoundProps } from "./RoomRound";

export function ReviewAdvance({
  state,
  me,
  onNextRound,
}: Pick<RoomRoundProps, "state" | "me" | "onNextRound">): React.JSX.Element | null {
  const deadline = state.revealAdvanceAt;
  const durationMs = podiumHoldSeconds(state) * 1000;
  const next = state.round + 1 === state.rounds ? "Finish game" : "Next round";
  const voted = me && state.replayGate?.skip?.includes(me.id);
  if (hasCourtHold(state))
    return (
      <span className="review-pause-announcement" role="status">
        Next round paused for an appeal.
      </span>
    );
  if (me?.spectator) return <AdvanceCountdownStatus deadline={deadline} durationMs={durationMs} />;
  if (voted)
    return (
      <span className="review-guest-clock" role="status">
        <AdvanceCountdownStatus
          deadline={deadline}
          durationMs={durationMs}
          label={deadline ? "Ready" : "Waiting for players"}
        />
      </span>
    );
  return (
    <AdvanceCountdownButton
      className="review-next"
      label={next}
      onClick={onNextRound}
      deadline={deadline}
      durationMs={durationMs}
    />
  );
}
