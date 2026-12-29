/** A player can advance the whole room from the podium or let its timer finish. */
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
  if (hasCourtHold(state))
    return (
      <span className="review-pause-announcement" role="status">
        Next round paused for an appeal.
      </span>
    );
  if (!me || me.spectator)
    return <AdvanceCountdownStatus deadline={deadline} durationMs={durationMs} />;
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
