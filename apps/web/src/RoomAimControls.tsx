/** Keep a prepared launch canvas mounted when its round becomes active. */
import { useContext } from "react";
import { SoloContext } from "./soloContext";
import { DailyContext } from "./dailyContext";
import type { RoundPrank } from "./roundPrank";
import { useRoundPrank } from "./useRoundPrank";
import { vacationRound } from "./vacationPrank";
import { placeDisplayOf } from "./placeDisplay";
import { difficultyOf, difficultyRules } from "./roomDifficulty";
import { backgroundAssetPolicy } from "./backgroundAssetPolicy";
import { compactWardrobeQuery } from "./gopher/turntableMotion";
import { canStageNextRound, nextRoundStage } from "./nextRoundStage";
import { ownsLocation } from "./roomEach";
import { RoundAim } from "./RoundAim";
import { restrictElevation } from "./roomControls";
import type { AimSceneSnapshot, RoomRoundProps } from "./RoomRound";
import { getTriviaQuestion } from "./places/triviaClues";
import { WaitingRoster, ContinueEarly } from "./RoomWaiting";

interface Props extends RoomRoundProps {
  expired: boolean;
  triviaReading: boolean;
  reviewSettled: boolean;
  onCaptureAimScene: (scene: AimSceneSnapshot) => void;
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

function roundAids(state: Props["state"]) {
  const rules = difficultyRules(difficultyOf(state));
  const compass =
    state.compassAllowed === undefined
      ? rules.compass
      : { heading: state.compassAllowed, map: state.compassAllowed && rules.compass.map };
  const globe =
    state.compassAllowed === false && rules.globe === "reveal" ? "explore" : rules.globe;
  return { compass, globe };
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
  const solo = useContext(SoloContext);
  const daily = useContext(DailyContext);
  const prank = useRoundPrank(state, me?.id, round);
  const aids = roundAids(state);
  const question = getTriviaQuestion(state.modeId, (next?.target ?? props.target).id);
  const pose = next
    ? { heading: 0, elevation: restrictElevation(state.shotMode, 18), power: 0 }
    : {};
  return (
    <RoundAim
      {...props}
      {...next}
      {...pose}
      preparing={Boolean(next)}
      round={round}
      rounds={state.rounds}
      costumeId={me?.costumeId}
      {...prankProps(props, prank, Boolean(next), solo && !daily)}
      ownLocation={next ? ownsLocation(next.origin.id, personalOrigin) : props.ownLocation}
      shotMode={state.shotMode}
      compassRules={aids.compass}
      aimGlobe={question === undefined ? aids.globe : "off"}
      triviaQuestion={question}
      display={placeDisplayOf(state)}
    />
  );
}

function WaitingForOthers(props: Props): React.JSX.Element | null {
  if (!props.me?.spectator && !props.myShotSent) return null;
  return (
    <>
      <p className="muted">
        {props.myShotSent
          ? "Shot launched. Waiting for the others…"
          : props.me?.watchOnly
            ? "Watching this round."
            : props.state.round + 1 < props.state.rounds
              ? "Joining next round."
              : "Joining the next game."}
      </p>
      <WaitingRoster state={props.state} />
      {props.me?.spectator === false && <ContinueEarly {...props} />}
    </>
  );
}

function prankProps(
  props: Props,
  prank: RoundPrank | undefined,
  preparing: boolean,
  solo: boolean,
) {
  return {
    vacation: !prank && vacationRound(props.state, solo, props.automaticLoft === true),
    sabotage: preparing ? undefined : prank?.item,
    gooseVisit: prank?.item === "goose-inspector" ? prank.key : undefined,
  };
}
