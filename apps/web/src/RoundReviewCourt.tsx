/** Keep one hearing mounted across replay, globe, and standings. */
import { CourtroomAppeal } from "./CourtroomAppeal";
import { useMatchAudience } from "./matchAudience";
import { SceneAudioToggle } from "./audio/SceneAudioToggle";
import { ReviewRoundLabel } from "./ShotScoreCard";
import type { RoomRoundProps } from "./RoomRound";

export function RoundReviewHeader({ state }: Pick<RoomRoundProps, "state">) {
  return (
    <span className="review-round-label">
      <SceneAudioToggle className="round-review-audio" />
      <ReviewRoundLabel round={state.round} count={state.rounds} />
    </span>
  );
}

export function RoundReviewCourt({
  props,
  trigger,
}: {
  props: RoomRoundProps;
  trigger: HTMLSpanElement | null;
}) {
  const { state, me, court, courtSolo, onReviewReady } = props;
  const audience = useMatchAudience(state.code);
  return (
    <CourtroomAppeal
      state={state}
      who={me?.id}
      send={audience ? undefined : court}
      soloReview={courtSolo ? onReviewReady : undefined}
      triggerTarget={trigger}
    />
  );
}
