/** Round standings let players file a case or advance once court has adjourned. */
import { ReviewAdvance } from "./ReviewAdvance";
import type { RoomRoundProps } from "./RoomRound";

export function CourtRoundAdvance(
  props: RoomRoundProps & {
    courtTrigger: React.RefCallback<HTMLSpanElement>;
  },
) {
  const { state, me, onNextRound, courtTrigger } = props;
  return (
    <div className="appeal-between">
      <span className="appeal-trigger-slot" ref={courtTrigger} />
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
