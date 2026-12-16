/** Casual multiplayer shot controls, early reveal and visual result summary. */
import type { ArchivedShot } from "./matchHistory";
import { placeDisplayOf, shownLocale } from "./placeDisplay";
import { getTriviaQuestion } from "./places/triviaClues";
import { audioPrefs, playCue, playRoundIntro } from "./audio/gameAudio";
import { claimRoundIntro, roundIntroMatch } from "./audio/roundIntro";
import { tabStorage } from "./tabStorage";
import { stageCues } from "./audio/replaySound";
import { lazy, Suspense, useEffect, useState } from "react";
import type { AimCalibrator } from "./aimCalibrator";
import type { Place } from "./locations";
import type { SabotageCommand } from "./roomSabotage";
import type { AppealCommand } from "./roomAppeals";
import type { RoomPlayer, RoomState } from "./room";
import { sharedAimStart } from "./roomTriviaReplay";
import { TriviaRoundIntro, useTriviaReading } from "./TriviaRoundIntro";
import { TurnCountdown } from "./TurnCountdown";
import { useTurnExpired } from "./useTurnDeadline";
import { LaunchGag } from "./creatorPacks/LaunchGag";
import { RoomAimControls } from "./RoomAimControls";
import { useAimReplayWarmup } from "./useRoundAssetWarmup";
const RoomResults = lazy(() => import("./RoomResults"));

export interface AimSceneSnapshot {
  round: number;
  power: number;
  camera: boolean;
  phone: boolean;
}

export interface RoomRoundProps {
  state: RoomState;
  readMatchShots?: (() => readonly ArchivedShot[]) | undefined;
  origin: Place;
  target: Place;
  me: RoomPlayer | undefined;
  myShotSent: boolean;
  launcherId: string;
  heading: number;
  elevation: number;
  power: number;
  planning: boolean;
  planningMessage: string;
  motionEnabled: boolean;
  motionTracking: boolean;
  /** Live camera yaw only; a committed phone shot retains its own bearing. */
  phoneCameraHeading?: number | undefined;
  onCommitPull?: ((power: number) => void) | undefined;
  /** Preserve automatic loft when a phone or paired controller supplies the aim. */
  automaticLoft?: boolean | undefined;
  motionMessage: string;
  calibrator: AimCalibrator;
  showResults: boolean;
  onLauncher: (id: string) => void;
  onHeading: (heading: number) => void;
  onElevation: (elevation: number) => void;
  onPower: (power: number) => void;
  onFire: (power: number) => void;
  onMotion?: (() => void) | undefined;
  onMotionOff: () => void;
  /** The round starts from this player's own position, so the camera may show behind it. */
  ownLocation: boolean;
  personalOrigin?: string | undefined;
  onReveal: () => void;
  onNextRound: () => void;
  onTriviaReplay?: ((replay: number) => void) | undefined;
  onReviewReady: (ready: boolean) => void;
  court?: ((round: number, command: AppealCommand) => boolean) | undefined;
  courtSolo?: boolean | undefined;
  onSabotage?: ((command: SabotageCommand) => void) | undefined;
}
function aimSceneOf(scene: AimSceneSnapshot | undefined, round: number) {
  return scene?.round === round ? scene : undefined;
}

export function RoomRound(props: RoomRoundProps): React.JSX.Element {
  const { state } = props;
  const aiming = state.phase === "aim";
  useRoomReplayPreparation(props, aiming);
  const [reviewedRound, setReviewedRound] = useState<number>();
  const [aimScene, setAimScene] = useState<AimSceneSnapshot>();
  const expired = useTurnExpired(aiming ? state.turnEndsAt : null);
  const showSummary = showRoundSummary(props, aiming, expired);
  const intro = useRoomTriviaIntro(props, aiming && !showSummary);
  const preparing = useAimPreparation(state, intro);
  useRoundSounds(props, !preparing && aiming, expired);
  return (
    <>
      {aiming && !preparing && (
        <TurnCountdown deadline={state.turnEndsAt} seconds={state.turnSeconds} />
      )}
      {showSummary && <RoundSummary {...props} />}
      {expired && <p role="status">Time’s up. Unfired shots score zero.</p>}
      <RoomAimControls
        {...props}
        expired={expired}
        triviaReading={preparing}
        reviewSettled={reviewedRound === state.round}
        onCaptureAimScene={setAimScene}
      />
      <PossibleLaunchGag props={props} preparing={preparing} summary={showSummary} />
      {intro}
      {!aiming && props.showResults && (
        <Suspense fallback={<p role="status">Opening round results…</p>}>
          <RoomResults
            key={state.round}
            {...props}
            aimScene={aimSceneOf(aimScene, state.round)}
            onReviewReady={(ready) => {
              setReviewedRound(ready ? state.round : undefined);
              props.onReviewReady(ready);
            }}
          />
        </Suspense>
      )}
    </>
  );
}

function PossibleLaunchGag({
  props,
  preparing,
  summary,
}: {
  props: RoomRoundProps;
  preparing: boolean;
  summary: boolean;
}) {
  if (
    props.state.phase !== "aim" ||
    preparing ||
    summary ||
    props.myShotSent ||
    props.me?.spectator
  )
    return null;
  return <LaunchGag state={props.state} />;
}

function useAimPreparation(state: RoomState, intro: React.JSX.Element | null): boolean {
  const opensAt = state.phase === "aim" ? sharedAimStart(state) : undefined;
  const opened = useTurnExpired(opensAt);
  return intro !== null || (opensAt !== undefined && !opened);
}

function useRoomTriviaIntro(props: RoomRoundProps, active: boolean): React.JSX.Element | null {
  const { state } = props;
  const question = getTriviaQuestion(state.modeId, props.target.id);
  const { reading, continueToAim, remaining, replay, startsAt, shared, waiting } = useTriviaReading(
    state,
    active && question !== undefined,
    question,
  );
  return reading && question !== undefined ? (
    <TriviaRoundIntro
      question={question}
      round={state.round}
      rounds={state.rounds}
      remaining={remaining}
      costumeId={props.me?.costumeId}
      onContinue={continueToAim}
      startsAt={startsAt}
      replay={replay}
      shared={shared}
      waiting={waiting}
      onReplay={
        props.onTriviaReplay && state.firstShotAt == null
          ? () => props.onTriviaReplay?.(replay)
          : undefined
      }
    />
  ) : null;
}

function RoundSummary(props: RoomRoundProps): React.JSX.Element {
  const { state } = props;
  const display = placeDisplayOf(state);
  const originLocale = shownLocale(props.origin, display.origin);
  const question = getTriviaQuestion(state.modeId, props.target.id);
  const targetLocale =
    question === undefined ? shownLocale(props.target, display.target) : undefined;
  return (
    <p>
      Round {state.round + 1}/{state.rounds} · {props.origin.name}
      {originLocale && <small className="place-locale"> ({originLocale})</small>} →{" "}
      {question !== undefined ? (
        <strong>{question}</strong>
      ) : display.target === "pano" ? (
        <strong>a mystery destination</strong>
      ) : (
        <strong>{props.target.name}</strong>
      )}
      {targetLocale && <small className="place-locale"> {targetLocale}</small>}
    </p>
  );
}

function useRoomReplayPreparation({ me, myShotSent }: RoomRoundProps, aiming: boolean): void {
  useAimReplayWarmup(me?.costumeId, aiming && !myShotSent && !me?.spectator);
}

function showRoundSummary(
  { me, myShotSent }: RoomRoundProps,
  aiming: boolean,
  expired: boolean,
): boolean {
  return aiming && (expired || Boolean(me?.spectator) || myShotSent);
}

function useRoundSounds(
  { state, myShotSent, me }: RoomRoundProps,
  aiming: boolean,
  expired: boolean,
): void {
  const { round } = state;
  const timedOut = expired && !myShotSent && me?.spectator === false;
  const introMatch = roundIntroMatch(
    state,
    aiming && !expired && !myShotSent && me?.spectator === false,
  );
  useEffect(() => {
    if (!aiming) return;
    stageCues();
    if (round !== 0 || !audioPrefs().music) playCue("jingle_ready", { gain: 0.37 });
  }, [aiming, round]);
  useEffect(() => {
    return introMatch && claimRoundIntro(introMatch, tabStorage) ? playRoundIntro() : undefined;
  }, [introMatch]);
  useEffect(() => {
    if (timedOut) playCue("time_expired");
  }, [timedOut]);
}
