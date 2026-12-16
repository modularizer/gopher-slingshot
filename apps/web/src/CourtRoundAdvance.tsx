/** Round standings let players file a case or advance once court has adjourned. */
import { ChallengeShare } from "./challenge/ChallengeShare";
import type { ShotChallenge } from "./challenge/shotChallenge";
import { ShareIcon } from "./ShareIcon";
import { ReviewAdvance } from "./ReviewAdvance";
import { showReplayExport, type ReplayExportRequest } from "./replayExport/replayExportPort";
import { replayExportSupported } from "./replayExport/recordReplayCanvas";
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
  exportReplay,
  challenge,
  finalShot,
}: {
  label: React.ReactNode;
  canReplay: boolean;
  onReplay: () => void;
  exportReplay?: ReplayExportRequest | undefined;
  challenge?: ShotChallenge | undefined;
  finalShot?: ShotChallenge | undefined;
}): React.JSX.Element {
  return (
    <div className="replay-actions review-toolbar">
      {label}
      {canReplay && (
        <button
          type="button"
          className="secondary review-replay-trigger"
          aria-label="Watch replay"
          title="Watch replay"
          onClick={onReplay}
        >
          Replay
        </button>
      )}
      {exportReplay && replayExportSupported() && (
        <button
          type="button"
          className="secondary replay-save-button"
          aria-label="Download video"
          title="Download video"
          onClick={() => {
            showReplayExport(exportReplay);
          }}
        >
          <ShareIcon icon="download" />
        </button>
      )}
      {challenge && <ChallengeShare challenge={challenge} finalShot={finalShot} />}
    </div>
  );
}
