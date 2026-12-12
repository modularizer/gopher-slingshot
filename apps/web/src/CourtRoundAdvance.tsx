/** During a networked match a courtroom cannot hold up players who are ready to continue. */
import { CourtroomAppeal } from "./CourtroomAppeal";
import { ReviewAdvance } from "./ReviewAdvance";
import { useMatchAudience } from "./matchAudience";
import type { RoomRoundProps } from "./RoomRound";

export function CourtRoundAdvance(props: RoomRoundProps) {
  const { state, me, court, courtSolo, onReviewReady, onNextRound } = props;
  const audience = useMatchAudience(state.code);
  return (
    <div className="appeal-between">
      <CourtroomAppeal
        state={state}
        who={me?.id}
        send={audience ? undefined : court}
        soloReview={courtSolo ? onReviewReady : undefined}
      />
      <ReviewAdvance state={state} me={me} onNextRound={onNextRound} />
    </div>
  );
}

export function ReviewActions({
  label,
  canReplay,
  onReplay,
}: {
  label: React.ReactNode;
  canReplay: boolean;
  onReplay: () => void;
}): React.JSX.Element {
  return (
    <div className="replay-actions">
      {label}
      {canReplay && (
        <button type="button" className="secondary" onClick={onReplay}>
          Watch replay
        </button>
      )}
    </div>
  );
}
