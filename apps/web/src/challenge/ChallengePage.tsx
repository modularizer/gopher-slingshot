/** Play every round in a shared challenge with the live aiming and replay components. */
import { useMemo, useRef, useState } from "react";
import { motionAccess } from "../controls";
import { LaunchPreview } from "../gopher/LaunchPreview";
import { roundScenery } from "../roundAimPlan";
import type { LaunchPresentation } from "../gopher/launchPresentation";
import { scoredPresentation } from "../gopher/scoredPresentation";
import { resolveOrigin } from "../launchOrigins";
import { launchers, type Place } from "../locations";
import { RoomNavigationLink } from "../roomNavigation";
import { RoundAim } from "../RoundAim";
import { shotOutcome } from "../shotScoring";
import { useFlightPlanner } from "../useFlightPlanner";
import { useRoomAimDirection } from "../useRoomAimDirection";
import { TriviaAnswerReveal } from "../TriviaAnswerReveal";
import { reconstructRoomShot } from "../roomShotReplay";
import { restrictElevation } from "../roomControls";
import { challengeAimSettings } from "./challengeAimSettings";
import { ChallengeIntro } from "./ChallengeIntro";
import { randomChallengeCostume } from "./challengeCharacters";
import { hasAimedBefore, rememberChallengePlayed } from "./challengeFirstRun";
import { ChallengeResults, ChallengeRoundResult, GameChallengeResults } from "./ChallengeResults";
import { challengeSender, personalChallengeOrigin, type ShotChallenge } from "./shotChallenge";
import "./challenge.css";

type Aim = ReturnType<typeof useRoomAimDirection>;
type Film = NonNullable<ReturnType<typeof reconstructRoomShot>>;

interface PlayProps {
  challenge: ShotChallenge;
  origin: Place;
  target: Place;
  base: string;
  index?: number | undefined;
}

export default function ChallengePage({
  challenge,
  base,
}: {
  challenge: ShotChallenge | undefined;
  base: string;
}): React.JSX.Element {
  const origin = challenge && resolveOrigin(challenge.originId);
  const target = challenge && resolveOrigin(challenge.targetId);
  if (!challenge || !origin || !target) {
    return (
      <main className="challenge-results panel">
        <h1>This challenge link isn’t playable</h1>
        <RoomNavigationLink className="primary-link" href={base + "cities/world"}>
          Go to the lobby
        </RoomNavigationLink>
      </main>
    );
  }
  return (
    <ChallengeEntry
      key={location.search + location.hash}
      {...{ challenge, base, origin, target }}
    />
  );
}

function ChallengeEntry(props: PlayProps): React.JSX.Element {
  const [picked, setPicked] = useState<Place>();
  const [costume, choose] = useState(() => randomChallengeCostume(props.challenge));
  const [scores, setScores] = useState<number[]>([]);
  const [preset, setPreset] = useState(false);
  if (!picked)
    return <ChallengeIntro {...props} costume={costume} choose={choose} start={setPicked} />;
  const course = props.challenge.game;
  if (!course) return <ChallengeGame {...props} origin={picked} costume={costume} />;
  const round = course.rounds[scores.length];
  if (!round)
    return (
      <GameChallengeResults
        challenge={props.challenge}
        base={props.base}
        scores={scores}
        costume={costume}
        preset={preset}
      />
    );
  const origin =
    round.originMode === "personal" && personalChallengeOrigin(picked.id)
      ? picked
      : resolveOrigin(round.originId);
  const target = resolveOrigin(round.targetId);
  if (!origin || !target)
    return <main className="challenge-results panel">This course is no longer available.</main>;
  return (
    <ChallengeGame
      key={scores.length}
      {...props}
      challenge={{
        ...props.challenge,
        ...round,
        trivia: round.trivia,
        originMode: round.originMode,
      }}
      index={scores.length}
      origin={origin}
      target={target}
      costume={costume}
      onNext={(score) => {
        if (round.originMode === "personal" && !personalChallengeOrigin(origin.id)) setPreset(true);
        setScores((current) => (current.length === scores.length ? [...current, score] : current));
      }}
    />
  );
}

function useChallengeGame({ challenge, origin, target, index = 0 }: PlayProps) {
  const mode = challenge.game?.mode ?? challenge.mode;
  const [launcherId, setLauncher] = useState("planet");
  const [power, setPower] = useState(0);
  const [motion, setMotion] = useState(false);
  const [play, setPlay] = useState<{
    simulation: Film;
    film: LaunchPresentation;
  }>();
  const [error, setError] = useState("");
  const fired = useRef(false);
  const phase = useMemo(
    () => ({ phase: "aim" as const, round: index, shotMode: mode }),
    [index, mode],
  );
  const aim = useRoomAimDirection(
    {
      round: index,
      heading: 0,
      elevation: mode === "dig" ? -12 : 12,
      power: 0,
      launcherId: undefined,
      personalOrigin: undefined,
    },
    play ? null : phase,
    motion,
  );
  const planner = useFlightPlanner();

  async function fire(load: number): Promise<void> {
    if (fired.current) return;
    const launcher = launchers.find(({ id }) => id === launcherId);
    if (!launcher) return;
    fired.current = true;
    setError("");
    try {
      const input = await planner.prepare(
        { origin: origin.point, launcher, heading: aim.heading },
        restrictElevation(mode, aim.elevation),
        load,
        !aim.automaticLoft,
      );
      if (!input) return;
      const launch = {
        launcherId,
        azimuthDeg: aim.heading,
        elevationDeg: input.elevation,
        power: input.power / 100,
      };
      const simulation = reconstructRoomShot(
        launch,
        origin,
        target,
        challenge.tolerance,
        challenge.rule,
      );
      if (simulation) {
        rememberChallengePlayed();
        // Keep the shot's identity stable: rebuilding it resets the 3D replay stage.
        const film = scoredPresentation(
          {
            launcher: launcherId,
            power: launch.power,
            elevation: input.elevation,
            mode: simulation.raw.mode,
            scenery: roundScenery(index),
          },
          simulation.adjusted,
        );
        setPlay({ simulation, film });
      } else setError("Couldn’t score that shot. Try pulling back again.");
    } catch {
      setError("Couldn’t score that shot. Try pulling back again.");
    } finally {
      fired.current = false;
    }
  }
  function startMotion(): void {
    aim.startPhone(power, () => {
      setMotion(true);
    });
  }
  function turnOff(): void {
    aim.turnOff();
    setMotion(false);
  }
  return {
    launcherId,
    setLauncher,
    power,
    setPower,
    aim,
    planner,
    play,
    fire,
    error,
    startMotion,
    turnOff,
  };
}

function ChallengeGame(
  props: PlayProps & { costume: string; onNext?: (score: number) => void },
): React.JSX.Element {
  const game = useChallengeGame(props);
  const [finished, setFinished] = useState(false);
  const [answered, setAnswered] = useState(false);
  if (!game.play) return <ChallengeAim {...props} game={game} />;
  const { simulation, film } = game.play;
  if (finished && props.challenge.trivia && !answered)
    return (
      <TriviaAnswerReveal
        target={props.target}
        costumeId={props.costume}
        onDone={() => {
          setAnswered(true);
        }}
      />
    );
  if (finished && props.onNext && props.challenge.game)
    return (
      <ChallengeRoundResult
        origin={props.origin}
        target={props.target}
        index={props.index ?? 0}
        rounds={props.challenge.game.rounds.length}
        score={shotOutcome(simulation)}
        result={simulation.adjusted}
        onNext={props.onNext}
      />
    );
  if (finished)
    return (
      <ChallengeResults
        {...props}
        score={shotOutcome(simulation)}
        result={simulation.adjusted}
        film={film}
      />
    );
  return (
    <main className="panel challenge-replay">
      <LaunchPreview
        shot={film}
        origin={props.origin.point}
        costumeId={props.costume}
        fullPlayback
        onResult={() => {
          setFinished(true);
        }}
      />
    </main>
  );
}

function ChallengeAim({
  challenge,
  origin,
  target,
  game,
  costume,
  index = 0,
}: PlayProps & { game: ReturnType<typeof useChallengeGame>; costume: string }): React.JSX.Element {
  const { aim } = game;
  const settings = challengeAimSettings(challenge);
  return (
    <main className="challenge-play">
      <RoundAim
        origin={origin}
        target={target}
        {...settings}
        round={index}
        launcherId={game.launcherId}
        costumeId={costume}
        heading={aim.heading}
        elevation={aim.elevation}
        power={game.power}
        planning={game.planner.planning}
        planningMessage={game.error || game.planner.message}
        motionEnabled={aim.aim.enabled}
        motionTracking={aim.aim.tracking}
        motionMessage={aim.aim.status}
        automaticLoft={aim.automaticLoft}
        phoneCameraHeading={aim.phoneCameraHeading}
        calibrator={aim.aim.calibrator}
        onLauncher={game.setLauncher}
        onHeading={aim.onHeading}
        onElevation={aim.onElevation}
        onPower={game.setPower}
        onCommitPull={aim.commitPull}
        onFire={(power) => {
          void game.fire(power);
        }}
        onMotion={game.startMotion}
        onMotionOff={game.turnOff}
        ownLocation={false}
      />
      <ChallengeCoach
        challenge={challenge}
        target={target}
        aim={aim}
        loaded={game.power > 0}
        motion={game.startMotion}
      />
    </main>
  );
}

function ChallengeCoach({
  challenge,
  target,
  aim,
  loaded,
  motion,
}: {
  challenge: ShotChallenge;
  target: Place;
  aim: Aim;
  loaded: boolean;
  motion: () => void;
}): React.JSX.Element {
  const canMovePhone = motionAccess() !== "none";
  const [hidden, setHidden] = useState(hasAimedBefore);
  if (hidden)
    return (
      <button
        type="button"
        className="challenge-coach-restore"
        onClick={() => {
          setHidden(false);
        }}
      >
        Aim help
      </button>
    );
  const instruction = loaded
    ? "Let go of the sling, then tap " + (challenge.mode === "dig" ? "Dig." : "Launch.")
    : aim.aim.tracking
      ? "Point your phone toward the target. Pull back, then fire."
      : "Drag to aim. Pull back on the sling, then fire.";
  return (
    <aside className="challenge-coach" aria-label="Challenge aiming tutorial">
      <header>
        <strong>{challengeSender(challenge).name}’s challenge</strong>
        <button
          type="button"
          aria-label="Hide aim help"
          onClick={() => {
            setHidden(true);
          }}
        >
          ×
        </button>
      </header>
      <p>
        {challenge.game ? (
          challenge.trivia ? (
            "Aim at your answer."
          ) : (
            <>
              Aim at <strong>{target.name}</strong>.
            </>
          )
        ) : challenge.trivia ? (
          "One shot at your answer."
        ) : (
          <>
            One shot at <strong>{target.name}</strong>.
          </>
        )}{" "}
        {instruction}
      </p>
      {canMovePhone && !aim.aim.enabled && (
        <button className="secondary" type="button" onClick={motion}>
          Allow motion to aim by phone
        </button>
      )}
    </aside>
  );
}
