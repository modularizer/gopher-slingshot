/** Round result reveal, score breakdown and physical trajectory. */
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { ShotAimReplay } from "./DigAimReplay";
import { ReviewAdvance } from "./ReviewAdvance";
import { RoundStandings } from "./RoundStandings";
import { reviewedLaunch, roundShotSummary } from "./RoundShotSummary";
import type { RoundGlobeShot } from "./roundGlobe";
import { ResultsPodium } from "./ResultsPodium";
import { roomPodium } from "./podiumResults";
import { ReviewRoundLabel, RoundDistance, RoundPoints, ShotScoreCard } from "./ShotScoreCard";
import { nearbyLandingRadius } from "./gopher/wildLandingBackdrop";
import { gamePhoto, photoPoint } from "./mapillaryPhotos";
import { resultFacts } from "./shotFacts";
import { useIdealLaunch, type IdealLaunch } from "./useIdealLaunch";
import { LaunchPreview } from "./gopher/LaunchPreview";
import type { AimSceneSnapshot, RoomRoundProps } from "./RoomRound";
import type { TolerantResult } from "@gopher/engine";
import { podiumPillowAllowed } from "./sponsors/podium/podiumPillowPolicy";
import { useRoomReplay } from "./useRoomReplay";
import { isTriviaAnswerRound, TriviaAnswerReveal } from "./TriviaAnswerReveal";
import { reconstructRoomShot } from "./roomShotReplay";

interface RoomReviewProps extends RoomRoundProps {
  revealed: TolerantResult | null;
  aimScene?: AimSceneSnapshot | undefined;
}

const RoundGlobeReveal = lazy(() => import("./RoundGlobeReveal"));

/** Render the revealed round and reconstruct the local shot only for that review. */
export default function RoomResults(props: Omit<RoomReviewProps, "revealed">): React.JSX.Element {
  const { state, me, origin, target } = props;
  const launch = state.results.find(({ playerId }) => playerId === me?.id)?.launch;
  const revealed = useMemo(
    () =>
      launch
        ? reconstructRoomShot(launch, origin, target, state.toleranceDegrees, state.scoringRule)
        : null,
    [launch, origin, target, state.toleranceDegrees, state.scoringRule],
  );
  return <RoomReview {...props} revealed={revealed} />;
}

function reviewPhase(
  replayFinished: boolean,
  hasShots: boolean,
  globeFinished: boolean,
  answerPending: boolean,
): "replay" | "answer" | "globe" | "scores" {
  if (!replayFinished) return "replay";
  if (answerPending) return "answer";
  return hasShots && !globeFinished ? "globe" : "scores";
}

function useReviewFlow(
  { state, onReviewReady }: RoomRoundProps,
  hasReplay: boolean,
  trivia: boolean,
) {
  const [answerFinished, setAnswerFinished] = useState(false);
  const [finishedReplay, setFinishedReplay] = useState(false);
  const [watching, setWatching] = useState(false);
  const [manualReplay, setManualReplay] = useState(0);
  const [globeFinished, setGlobeFinished] = useState(false);
  const [settled, setSettled] = useState(false);
  const panel = useRef<HTMLElement>(null);
  const reported = useRef(false);
  const phase = reviewPhase(
    !hasReplay || (finishedReplay && !watching),
    state.results.length > 0,
    globeFinished,
    trivia && !answerFinished,
  );
  useEffect(() => {
    if (!watching) panel.current?.scrollIntoView({ block: "start" });
  }, [phase, watching]);
  useEffect(() => {
    if (reported.current || phase !== "scores" || !settled || watching) return;
    reported.current = true;
    onReviewReady(true);
  }, [phase, settled, watching, onReviewReady]);
  return {
    panel,
    phase,
    manualReplay,
    replayAgain: () => {
      reported.current = false;
      onReviewReady(false);
      setWatching(true);
      setManualReplay((n) => n + 1);
    },
    completeReplay: () => {
      setFinishedReplay(true);
      setWatching(false);
    },
    completeAnswer: () => {
      setAnswerFinished(true);
    },
    completeGlobe: () => {
      setGlobeFinished(true);
    },
    completePodium: () => {
      setSettled(true);
    },
  };
}

function useArrivalSearch(replay: ReturnType<typeof useRoomReplay>["replay"]): void {
  useEffect(() => {
    if (
      !replay?.arrival ||
      replay.arrivalTerrain === "ocean" ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    // Start looking as soon as the scored shot is known, while the replay canvas loads.
    // The canvas will share this lookup, not make a second provider request.
    void gamePhoto(
      photoPoint(replay.arrival),
      true,
      nearbyLandingRadius(replay.arrivalRadius ?? 50, replay.arrivalTerrain),
    );
  }, [replay]);
}

function roomReplayOrigin(props: RoomReviewProps) {
  return props.revealed?.adjusted.start ?? props.origin.point;
}

function RoomReview(props: RoomReviewProps): React.JSX.Element {
  const { state } = props;
  const { replay, rememberCameo } = useRoomReplay(props);
  useArrivalSearch(replay);
  const trivia = isTriviaAnswerRound(state, props.target);
  const flow = useReviewFlow(props, Boolean(replay), trivia);
  const film = useMemo(
    () => replayForReview(replay, flow.manualReplay),
    [flow.manualReplay, replay],
  );
  const { phase, panel } = flow;
  const roundLabel = <ReviewRoundLabel round={state.round} count={state.rounds} />;
  return (
    <section
      ref={panel}
      className="panel room-shot-review"
      aria-label={reviewLabel(phase)}
      data-review-phase={phase}
    >
      {state.turnTimedOut && <p role="status">Time’s up. Unfired shots score zero.</p>}
      {film ? (
        <div hidden={phase !== "replay"}>
          <LaunchPreview
            key={flow.manualReplay}
            costumeId={props.me?.costumeId}
            shot={film}
            origin={roomReplayOrigin(props)}
            roundLabel={roundLabel}
            onReplay={flow.replayAgain}
            onCameo={rememberCameo}
            onResult={flow.completeReplay}
          />
        </div>
      ) : null}
      {phase === "replay" && !trivia && <PersonalRoomScore {...props} />}
      {phase === "answer" && (
        <TriviaAnswerReveal
          target={props.target}
          costumeId={props.me?.costumeId}
          onDone={flow.completeAnswer}
        />
      )}
      {showNormalResults(phase) && (
        <RoundReveal
          {...props}
          finished={phase === "scores"}
          header={
            <ReviewActions
              label={roundLabel}
              canReplay={Boolean(film)}
              onReplay={flow.replayAgain}
            />
          }
          onDone={flow.completeGlobe}
          onSettled={flow.completePodium}
        />
      )}
    </section>
  );
}

function replayForReview(replay: ReturnType<typeof useRoomReplay>["replay"], attempt: number) {
  return attempt > 0 && replay
    ? {
        ...replay,
        cameo: undefined,
        fallbackCameo: undefined,
        builtInCameo: undefined,
        journeyCameo: undefined,
      }
    : replay;
}

type ReviewPhase = ReturnType<typeof reviewPhase>;
const showNormalResults = (phase: ReviewPhase): boolean => phase === "globe" || phase === "scores";

function reviewLabel(phase: ReturnType<typeof reviewPhase>): string {
  if (phase === "replay") return "Flight replay";
  if (phase === "answer") return "Trivia answer reveal";
  return "Round results";
}

function RoundReveal({
  header,
  onDone,
  onSettled,
  finished,
  ...props
}: RoomReviewProps & {
  header: React.ReactNode;
  onDone: () => void;
  onSettled: () => void;
  finished: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const { state, me, target, revealed, onNextRound } = props;
  const shot = state.results.find(({ playerId }) => playerId === me?.id);
  const score = personalScore(revealed, shot);
  const raw = revealed?.raw;
  const comparable = reviewedLaunch(raw, shot?.launch);
  const flightLauncher = raw?.mode === "flight" ? comparable?.launcherId : undefined;
  const idealLaunch = useIdealLaunch(
    props.origin.point,
    target.point,
    flightLauncher,
    score.aimError?.reference,
  );
  const trajectory = comparable && (
    <RoundAimComparison {...props} idealLaunch={idealLaunch} onExpanded={setExpanded} />
  );
  return (
    <Suspense fallback={<p role="status">Opening the globe…</p>}>
      <RoundGlobeReveal
        state={state}
        target={target}
        localId={me?.id}
        header={header}
        onDone={onDone}
        finished={finished}
        trajectoryExpanded={expanded}
        trajectory={trajectory}
        distance={<RoundDistance target={target.name} {...score} />}
        comparison={roundShotSummary(
          comparable,
          raw,
          props.origin.point,
          target.point,
          idealLaunch,
        )}
        points={<RoundPoints score={score.score} longRouteBonus={score.longRouteBonus} />}
        standings={(shots) => (
          <RoundStandingPanel state={state} me={me} onSettled={onSettled} shots={shots} />
        )}
        advance={<ReviewAdvance state={state} me={me} onNextRound={onNextRound} />}
      />
    </Suspense>
  );
}

function ReviewActions({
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

function RoundStandingPanel({
  state,
  me,
  onSettled,
  shots,
}: Pick<RoomReviewProps, "state" | "me"> & {
  shots: readonly RoundGlobeShot[] | undefined;
  onSettled: () => void;
}): React.JSX.Element {
  const podium = roomPodium(state);
  return (
    <div className="round-merged-standings">
      <div className="round-scores-podium">
        <ResultsPodium
          {...podium}
          hideRows
          localId={me?.id}
          onSettled={onSettled}
          pillowFight={podiumPillowAllowed(
            [state.code, state.matchSeed ?? 0, state.matchSerial ?? 0].join(":"),
            state.round,
            state.rounds,
          )}
        />
      </div>
      <RoundStandings entries={podium.after} localId={me?.id} shots={shots} />
    </div>
  );
}

function RoundAimComparison({
  state,
  me,
  origin,
  target,
  revealed,
  aimScene,
  phoneCameraHeading,
  idealLaunch,
  onExpanded,
}: RoomReviewProps & {
  idealLaunch: IdealLaunch | undefined;
  onExpanded: (expanded: boolean) => void;
}): React.JSX.Element | null {
  if (!revealed || revealed.raw.status === "no-shot") return null;
  const launch = state.results.find(({ playerId }) => playerId === me?.id)?.launch;
  if (!launch) return null;
  return (
    <ShotAimReplay
      launch={launch}
      origin={origin.point}
      target={target.point}
      raw={revealed.raw}
      idealLaunch={idealLaunch}
      snapshot={aimScene}
      heading={phoneCameraHeading}
      onExpanded={onExpanded}
      costume={me?.costumeId}
      round={state.round}
    />
  );
}

function isMissingShot(state: RoomRoundProps["state"], me: RoomRoundProps["me"]): boolean {
  return state.phase === "reveal" && me?.spectator === false;
}

function personalScore(
  revealed: RoomReviewProps["revealed"],
  shot: RoomRoundProps["state"]["results"][number] | undefined,
) {
  const { status, aimError, landingMissPercent } = revealed?.adjusted ?? {};
  return {
    score: shot?.score ?? 0,
    status: status ?? shot?.status ?? "no-shot",
    missMeters: shot?.missMeters,
    aimError,
    missPercent: landingMissPercent,
    longRouteBonus: shot?.longRouteBonus,
  };
}

function PersonalRoomScore({
  state,
  origin,
  target,
  me,
  revealed,
}: Pick<
  RoomReviewProps,
  "state" | "origin" | "target" | "me" | "revealed"
>): React.JSX.Element | null {
  const shot = state.results.find(({ playerId }) => playerId === me?.id);
  if (!shot && !isMissingShot(state, me)) return null;
  const score = personalScore(revealed, shot);
  return (
    <ShotScoreCard
      {...score}
      {...resultFacts(
        shot?.launch,
        origin.point,
        target.point,
        score.aimError?.reference,
        revealed?.raw,
      )}
      target={target.name}
    />
  );
}
