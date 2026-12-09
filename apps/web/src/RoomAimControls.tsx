/** Keep a prepared launch canvas mounted when its round becomes active. */
import { placeDisplayOf } from "./placeDisplay";
import { difficultyOf, difficultyRules } from "./roomDifficulty";
import { backgroundAssetPolicy } from "./backgroundAssetPolicy";
import { compactWardrobeQuery } from "./gopher/turntableMotion";
import { canStageNextRound, nextRoundStage } from "./nextRoundStage";
import { ownsLocation } from "./roomEach";
import { RoundAim } from "./RoundAim";
import type { DigSceneSnapshot, RoomRoundProps } from "./RoomRound";
import { WaitingRoster, ContinueEarly } from "./RoomWaiting";

interface Props extends RoomRoundProps {
  expired: boolean;
  reviewSettled: boolean;
  onCaptureDigScene: (scene: DigSceneSnapshot) => void;
}

function canPrepare(props: Props): boolean {
  if (props.state.phase !== "reveal" || !props.reviewSettled || !props.me || props.me.watchOnly)
    return false;
  const hints: Navigator & { deviceMemory?: number } = navigator;
  return canStageNextRound(
    matchMedia(compactWardrobeQuery).matches,
    hints.hardwareConcurrency,
    hints.deviceMemory,
    backgroundAssetPolicy() === "full" && !document.hidden,
  );
}

export function RoomAimControls(props: Props): React.JSX.Element {
  const { state, expired, personalOrigin } = props;
  const aiming = state.phase === "aim";
  const active = canAimNow(props, aiming);
  const next = canPrepare(props) ? nextRoundStage(state, personalOrigin) : undefined;
  const round = next?.round ?? state.round;
  return (
    <>
      {(active || next) && <RoundLauncher key={round} props={props} round={round} next={next} />}
      {aiming && !expired && <WaitingForOthers {...props} />}
    </>
  );
}

function canAimNow({ expired, me, myShotSent }: Props, aiming: boolean): boolean {
  return aiming && !expired && !myShotSent && !me?.spectator;
}

function RoundLauncher({
  props,
  round,
  next,
}: {
  props: Props;
  round: number;
  next: ReturnType<typeof nextRoundStage>;
}): React.JSX.Element {
  const { state, me, personalOrigin } = props;
  const rules = difficultyRules(difficultyOf(state));
  const pose = next ? { heading: 0, elevation: 18, power: 0 } : {};
  return (
    <RoundAim
      {...props}
      {...next}
      {...pose}
      preparing={Boolean(next)}
      round={round}
      rounds={state.rounds}
      costumeId={me?.costumeId}
      ownLocation={next ? ownsLocation(next.origin.id, personalOrigin) : props.ownLocation}
      compassRules={rules.compass}
      aimGlobe={rules.globe}
      display={placeDisplayOf(state)}
    />
  );
}

function WaitingForOthers(props: Props): React.JSX.Element | null {
  if (!props.me?.spectator && !props.myShotSent) return null;
  return (
    <>
      <p className="muted">
        {props.myShotSent ? "Shot launched. Waiting for the others…" : "Watching this round."}
      </p>
      <WaitingRoster state={props.state} />
      <ContinueEarly {...props} />
    </>
  );
}
