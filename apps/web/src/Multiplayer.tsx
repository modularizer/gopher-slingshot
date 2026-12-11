/** Join, configure and play a synchronized room from this device. */
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { createRoomShotArchive } from "./matchHistory";
import type { FinishedMatch } from "./MatchResults";
import { MobileSetupScreen } from "./LobbyPermissionPrompt";
import { RoomPanel } from "./RoomPanel";
import { MatchVoice } from "./voice/RoomVoice";
import { canFireRoom } from "./roomAimEligibility";
import { ConnectingLobby } from "./ConnectingLobby";
import { useControllerReceiver } from "./PhoneControllerSession";
import { FinalResultsPending, RoomConnectionStatus } from "./RoomConnectionStatus";
import { roomView, type RoomView } from "./roomView";
import { launchers } from "./locations";
import { startingLauncher } from "./roundAimPlan";
import { pullAfterLauncherSwitch } from "./launcherSuggestion";
import { turnHasEnded } from "./turnTiming";
import { useFlightPlanner } from "./useFlightPlanner";
import type { Game } from "./games";
import { useLobbyPlayMode } from "./useLobbyPlayMode";
import type { RoomRuleDraft } from "./roomRuleQuery";
import { restrictElevation } from "./roomControls";
import { useRoomGame } from "./useRoomGame";
import { useShareLocation } from "./useShareLocation";
import { useRoomAimDirection } from "./useRoomAimDirection";
import { useCourseSeed } from "./useCourseSeed";
import { useRoomDeviceSetup } from "./useRoomDeviceSetup";
import { useLobbyReadiness } from "./useLobbyReadiness";
import { playerLaunchOrigin, useRoomAimResume, useSaveRoomAim, useRoomPull } from "./roomAimResume";
import { localPeerId } from "./peer";
import { canContinueEarly, type RoomState } from "./room";
import { RoomConnection } from "./roomConnection";
import { roomPlayerName } from "./roomNames";
import { persistRoomName, storedRoomName, wireRoomName } from "./roomName";
import { admitsGuest, parsePublicRoom, playAgainFor } from "./publicLobby";
import type { MatchLaunch } from "./matchLaunch";
import {
  publicLobbyMarker,
  noteRoundFired,
  noteMatchRestart,
  roundMarker,
  usePlayMilestones,
  localPlaying,
} from "./telemetry/playSignals";
import { activeMatchPresence } from "./activeMatchPresence";
import { useMatchHandoff } from "./useMatchHandoff";
import { storeRoomPick } from "./gopher/costumeHistory";
import { usePlayedRoomCostume } from "./usePlayedRoomCostume";
const FinishedRoomReview = lazy(async () => ({
  default: (await import("./MatchResults")).FinishedRoomReview,
}));
function usePendingWardrobe(
  state: RoomState | null,
  view: RoomView | null,
  connectionRef: React.RefObject<RoomConnection | null>,
) {
  const pendingCostume = useRef<string | undefined>(undefined);
  const joinedLobby = state?.phase === "lobby" && Boolean(view?.me);
  useEffect(() => {
    if (!joinedLobby || !pendingCostume.current || !connectionRef.current) return;
    const costumeId = pendingCostume.current;
    pendingCostume.current = undefined;
    connectionRef.current.send({ kind: "costume", costumeId });
  }, [joinedLobby, connectionRef]);
  return (costumeId: string): void => {
    pendingCostume.current = costumeId;
  };
}
async function loadScoring(onError: (message: string) => void) {
  try {
    return (await import("./roomScoring")).sendScoredShot;
  } catch (error) {
    console.warn("Shot scoring unavailable", error);
    onError("Couldn't load shot scoring. Try firing again.");
    return () => false;
  }
}
function roomIsFull(state: RoomState | null, view: RoomView | null): boolean {
  return state !== null && !view?.me && !admitsGuest(state, false);
}
function usesLegacySeed(seed: number | undefined, game: Game | undefined): boolean {
  return seed !== undefined && !game;
}
interface Props {
  code: string;
  game?: Game | undefined;
  rules?: RoomRuleDraft | undefined;
  launch?: MatchLaunch | undefined;
  watchOnly: boolean;
  seed?: number | undefined;
  solo?: boolean | undefined;
  fresh: boolean;
}
export function Multiplayer({
  code,
  game,
  rules,
  watchOnly,
  launch,
  seed,
  solo,
  fresh,
}: Props): React.JSX.Element {
  const [id] = useState(localPeerId);
  const [name, setName] = useState(storedRoomName);
  const nameRef = useRef(name);
  const archive = useMemo(() => createRoomShotArchive(code, id), [code, id]);
  const resume = useRoomAimResume(code, id);
  const [personalOrigin, setPersonalOrigin] = useState<string | undefined>(resume.personalOrigin);
  const personalOriginRef = useRef(personalOrigin);
  personalOriginRef.current = personalOrigin;
  const [state, setState] = useState<RoomState | null>(null);
  const [finished, setFinished] = useState<FinishedMatch | null>(null);
  const connectionRef = useRef<RoomConnection | null>(null);
  const [connection, setConnection] = useState("Connecting to room…");
  const [canRetry, setCanRetry] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const mode = useLobbyPlayMode({
    game,
    state,
    id,
    fresh,
    legacySeed: usesLegacySeed(seed, game),
    publish,
  });
  const direction = useRoomAimDirection(resume, state, mode.phone);
  const { aim, heading, elevation, automaticLoft, onHeading, onElevation, receive } = direction;
  const [submittedRound, setSubmittedRound] = useState<number | null>(null);
  const view = useMemo(
    () => (state ? roomView(state, id, submittedRound, personalOrigin) : null),
    [state, id, submittedRound, personalOrigin],
  );
  usePlayMilestones(state, id, localPlaying(view, solo), view, solo);
  const {
    devices: lobbyDevices,
    mayJoin,
    tutorial,
  } = useRoomDeviceSetup({
    state,
    view,
    ...mode.setup,
    watchOnly,
    personalOrigin,
    chooseOrigin: setPersonalOrigin,
    aim,
  });
  useEffect(() => {
    const room = new RoomConnection({
      code,
      watchOnly,
      solo,
      launch,
      id,
      name: wireRoomName(nameRef.current),
      mayJoin: (known) => mayJoin.current(known),
      tutorialOpen: () => tutorial.current,
      onState(next) {
        archive.record(next, personalOriginRef.current);
        if (next.phase === "complete") {
          setFinished(
            (prior) => prior ?? { state: next, shots: archive.shots(), allShots: archive.all() },
          );
        }
        setState(next);
      },
      onStatus(message, retry = false) {
        setConnection(message);
        setCanRetry(retry);
      },
    });
    connectionRef.current = room;
    const pagehide = (event: PageTransitionEvent): void => {
      if (!event.persisted) room.pageHidden();
    };
    window.addEventListener("pagehide", pagehide);
    return () => {
      window.removeEventListener("pagehide", pagehide);
      room.close();
      connectionRef.current = null;
    };
  }, [archive, attempt, code, id, launch, mayJoin, solo, tutorial, watchOnly]);
  useMatchHandoff(state, id, () => {
    setState(null);
    setAttempt((value) => value + 1);
  });
  function rename(next: string): void {
    setName(next);
    nameRef.current = next;
    persistRoomName(next);
    connectionRef.current?.rename(wireRoomName(next));
  }
  function publish(next: RoomState): void {
    connectionRef.current?.settings(next);
  }
  useRoomGame(state, id, mode.setup.game, publish, rules);
  const takeSeed = useCourseSeed(seed);
  useShareLocation(state, id, personalOrigin, (body) => connectionRef.current?.send(body));
  const [chosenLauncher, setLauncherId] = useState<string | undefined>(resume.launcherId);
  const launcherId = chosenLauncher ?? startingLauncher(state?.modeId);
  const [power, setPower] = useRoomPull(state, resume);
  useSaveRoomAim(code, id, state, {
    launcherId: chosenLauncher,
    heading,
    elevation,
    power,
    locked: direction.locked,
    personalOrigin,
  });
  const planner = useFlightPlanner();
  usePlayedRoomCostume(state?.phase, view);
  useLobbyReadiness(state, view, personalOrigin, lobbyDevices.blocked, connectionRef, attempt);
  const previewCostume = usePendingWardrobe(state, view, connectionRef);
  async function fire(
    pullPower: number,
    direction: { heading: number; elevation: number },
    preferManualElevation: boolean,
  ): Promise<void> {
    if (!state || !view?.origin || !canFireRoom(state, view, submittedRound)) return;
    const launcher = launchers.find(({ id }) => id === launcherId);
    if (!launcher) return;
    const [launchInput, sendScoredShot] = await Promise.all([
      planner.prepare(
        { origin: view.origin.point, launcher, heading: direction.heading },
        restrictElevation(state.shotMode, direction.elevation),
        pullPower,
        preferManualElevation,
      ),
      loadScoring(setConnection),
    ]);
    if (!launchInput || turnHasEnded(state.turnEndsAt, Date.now())) return;
    const sent = sendScoredShot(connectionRef.current, state, id, {
      launcherId,
      azimuthDeg: direction.heading,
      elevationDeg: launchInput.elevation,
      power: launchInput.power / 100,
      ...playerLaunchOrigin(state, personalOrigin),
    });
    if (!sent) return;
    noteRoundFired(state.round, localPlaying(view, solo), solo);
    setSubmittedRound(state.round);
  }
  useControllerReceiver((input) => {
    if (!mode.personal || view?.me?.spectator !== false) return;
    if (input.kind === "origin") {
      setPersonalOrigin(input.originId);
      return;
    }
    const {
      heading: nextHeading,
      elevation: nextElevation,
      power: nextPower,
      fire: shouldFire,
    } = input;
    receive({ heading: nextHeading, elevation: nextElevation });
    setPower(nextPower);
    if (shouldFire) void fire(nextPower, { heading: nextHeading, elevation: nextElevation }, false);
  });
  const voice = <MatchVoice state={state} selfId={id} solo={solo} />;
  if (finished)
    return (
      <>
        {voice}
        <Suspense fallback={<FinalResultsPending />}>
          <FinishedRoomReview
            match={finished}
            live={state}
            localId={id}
            playAgain={playAgainFor(state, () => {
              noteMatchRestart(localPlaying(view, solo), solo);
              setFinished(null);
              setSubmittedRound(null);
              connectionRef.current?.send({ kind: "reset" });
              connectionRef.current?.start(false, undefined, personalOrigin);
            })}
            close={() => {
              setFinished(null);
              if (state?.phase === "complete") {
                setSubmittedRound(null);
                connectionRef.current?.send({ kind: "reset" });
              }
            }}
          />
        </Suspense>
      </>
    );
  if (lobbyDevices.blocked)
    return <MobileSetupScreen devices={lobbyDevices} options={mode.picker(view?.me)} />;
  return (
    <>
      {voice}
      <main
        data-public-waiting={publicLobbyMarker(state, localPlaying(view))}
        data-active-match={activeMatchPresence(state, id)}
        data-telemetry-round={roundMarker(state, localPlaying(view))}
      >
        <RoomConnectionStatus
          code={code}
          connection={connection}
          active={Boolean(state)}
          watchOnly={watchOnly}
          lobby={
            <ConnectingLobby
              id={id}
              code={code}
              name={name}
              onName={rename}
              onCostume={previewCostume}
              devices={lobbyDevices}
            />
          }
          name={name}
          current={roomPlayerName(state, id)}
          onName={rename}
          canRetry={canRetry}
          onRetry={() => {
            setConnection("Connecting to room…");
            setCanRetry(false);
            setAttempt((value) => value + 1);
          }}
        />
        {roomIsFull(state, view) && <p role="status">This room is full.</p>}
        {state && view && (
          <RoomPanel
            state={state}
            view={view}
            lobbyDevices={lobbyDevices}
            playOptions={mode.picker(view.me)}
            phoneMode={mode.phone}
            onPersonalOrigin={setPersonalOrigin}
            personalOrigin={personalOrigin}
            launcherId={launcherId}
            heading={heading}
            elevation={elevation}
            power={power}
            phoneCameraHeading={direction.phoneCameraHeading}
            onCommitPull={direction.commitPull}
            planning={planner.planning}
            planningMessage={planner.message}
            motionEnabled={aim.enabled}
            motionTracking={aim.tracking}
            automaticLoft={automaticLoft}
            motionMessage={aim.status}
            reference={aim.reference}
            onReference={aim.setReference}
            onCalibrate={aim.calibrate}
            calibrator={aim.calibrator}
            name={name}
            onName={rename}
            onSettings={publish}
            onPreviewCostume={(preferences) => {
              connectionRef.current?.send({ kind: "preview", preferences });
            }}
            onCostume={(costumeId) => {
              connectionRef.current?.send({ kind: "costume", costumeId });
            }}
            onObserve={(observing) => {
              if (observing) {
                storeRoomPick(code, id);
                aim.disable();
              }
              connectionRef.current?.send({ kind: "observer", observing });
            }}
            lobbyStartDeadline={() => connectionRef.current?.lobbyStartDeadline(state)}
            onStart={() => {
              if (lobbyDevices.blocked || !view.me) return;
              const pub = Boolean(parsePublicRoom(state.code));
              connectionRef.current?.start(pub, pub ? undefined : takeSeed(), personalOrigin);
            }}
            onLauncher={(value) => {
              planner.clear();
              if (elevation >= 0)
                setPower((previous) => pullAfterLauncherSwitch(launcherId, value, previous));
              setLauncherId(value);
            }}
            onHeading={onHeading}
            onElevation={onElevation}
            onPower={(value) => {
              planner.clear();
              setPower(value);
            }}
            onFire={(value) => {
              void fire(value, { heading, elevation }, !automaticLoft);
            }}
            onMotion={mode.toggleOn(direction.startPhone, power)}
            onMotionOff={mode.withDrag(direction.turnOff)}
            onReveal={() => {
              if (canContinueEarly(state, Date.now())) {
                connectionRef.current?.send({ kind: "early", round: state.round });
              }
            }}
            onNext={() => connectionRef.current?.nextRound(state.round)}
            onTriviaReplay={(replay) => connectionRef.current?.replayTrivia(state.round, replay)}
            onReviewReady={(ready) => connectionRef.current?.review(state.round, ready)}
          />
        )}
      </main>
    </>
  );
}
