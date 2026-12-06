/** Casual WebRTC multiplayer room: every player is equal; rounds, scores and spectators come from a shared event log. */
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { createRoomShotArchive } from "./matchHistory";
import type { FinishedMatch } from "./MatchResults";
import { MobileSetupScreen } from "./LobbyPermissionPrompt";
import { RoomPanel } from "./RoomPanel";
import { ConnectingLobby } from "./ConnectingLobby";
import { useControllerReceiver } from "./PhoneControllerSession";
import { FinalResultsPending, RoomConnectionStatus } from "./RoomConnectionStatus";
import { roomView, type RoomView } from "./roomView";
import { launchers } from "./locations";
import { startingLauncher } from "./roundAim";
import { pullAfterLauncherSwitch } from "./launcherSuggestion";
import { turnHasEnded } from "./turnTiming";
import { useFlightPlanner } from "./useFlightPlanner";
import type { Game } from "./games";
import type { RoomRuleDraft } from "./roomRuleQuery";
import { useRoomGame } from "./useRoomGame";
import { useShareLocation } from "./useShareLocation";
import { useRoomAimDirection } from "./useRoomAimDirection";
import { useCourseSeed } from "./useCourseSeed";
import { useRoomDeviceSetup } from "./useRoomDeviceSetup";
import { useLobbyReadiness } from "./useLobbyReadiness";
import { useRoomAimResume, useSaveRoomAim, type RoomAimResume } from "./roomAimResume";
import { localPeerId } from "./peer";
import { canContinueEarly, type RoomState } from "./room";
import { RoomConnection } from "./roomConnection";
import { roomPlayerName } from "./roomNames";
import { persistRoomName, storedRoomName, wireRoomName } from "./roomName";
import { admitsGuest, parsePublicRoom, playAgainFor } from "./publicLobby";
import type { MatchLaunch } from "./matchLaunch";
import { useMatchHandoff } from "./useMatchHandoff";
import { recordPlayedCostume, storeRoomPick } from "./gopher/costumeHistory";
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
function canFireRoom(
  state: RoomState,
  view: RoomView | null,
  submittedRound: number | null,
): boolean {
  return (
    state.phase === "aim" &&
    !turnHasEnded(state.turnEndsAt, Date.now()) &&
    view?.me?.spectator === false &&
    submittedRound !== state.round
  );
}
function useRoomPull(state: RoomState | null, resume: RoomAimResume) {
  const [power, setPower] = useState(resume.power);
  const phase = state?.phase;
  const round = state?.round;
  const resumedRound = useRef(resume.round);
  useEffect(() => {
    if (phase !== "aim") return;
    if (round === resumedRound.current) resumedRound.current = -1;
    else setPower(0);
  }, [phase, round]);
  return [power, setPower] as const;
}
function playerLaunchOrigin(state: RoomState, id?: string): { originId?: string } {
  return state.allowPlayerOrigins && id ? { originId: id } : {};
}

function usePlayedRoomCostume(phase: RoomState["phase"] | undefined, view: RoomView | null): void {
  const costume = view?.me?.costumeId;
  useEffect(() => {
    if (phase === "aim" && costume) recordPlayedCostume(costume);
  }, [phase, costume]);
}

function RoomCapacityMessage({
  state,
  joined,
}: {
  state: RoomState | null;
  joined: boolean;
}): React.JSX.Element | null {
  if (joined || !state || admitsGuest(state, false)) return null;
  return <p role="status">This room is full.</p>;
}
interface Props {
  code: string;
  game?: Game | undefined;
  rules?: RoomRuleDraft | undefined;
  watchOnly: boolean;
  launch?: MatchLaunch | undefined;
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
  const direction = useRoomAimDirection(resume, state);
  const { aim, heading, elevation, automaticLoft, onHeading, onElevation, receive } = direction;
  const [submittedRound, setSubmittedRound] = useState<number | null>(null);
  const view = useMemo(
    () => (state ? roomView(state, id, submittedRound, personalOrigin) : null),
    [state, id, submittedRound, personalOrigin],
  );
  const { devices: lobbyDevices, mayJoin } = useRoomDeviceSetup({
    state,
    view,
    game,
    fresh,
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
  }, [archive, attempt, code, id, launch, mayJoin, solo, watchOnly]);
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
  useRoomGame(state, id, game, publish, rules);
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
  const previewCostumeWhileConnecting = usePendingWardrobe(state, view, connectionRef);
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
        direction.elevation,
        pullPower,
        preferManualElevation,
      ),
      loadScoring(setConnection),
    ]);
    if (!canSendPlannedShot(launchInput, state)) return;
    const sent = sendScoredShot(connectionRef.current, state, id, {
      launcherId,
      azimuthDeg: direction.heading,
      elevationDeg: launchInput.elevation,
      power: launchInput.power / 100,
      ...playerLaunchOrigin(state, personalOrigin),
    });
    if (!sent) return;
    setSubmittedRound(state.round);
  }
  useControllerReceiver((input) => {
    if (view?.me?.spectator !== false) return;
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
  if (finished)
    return (
      <Suspense fallback={<FinalResultsPending />}>
        <FinishedRoomReview
          match={finished}
          live={state}
          localId={id}
          playAgain={playAgainFor(state, () => {
            setFinished(null);
            setSubmittedRound(null);
            connectionRef.current?.send({ kind: "reset" });
            connectionRef.current?.start(false);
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
    );
  if (lobbyDevices.blocked) return <MobileSetupScreen devices={lobbyDevices} />;
  return (
    <main>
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
            onCostume={previewCostumeWhileConnecting}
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
      <RoomCapacityMessage state={state} joined={Boolean(view?.me)} />
      {state && view && (
        <RoomPanel
          state={state}
          view={view}
          lobbyDevices={lobbyDevices}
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
          onStart={() => {
            if (lobbyDevices.blocked || !view.me) return;
            const publicLobby = Boolean(parsePublicRoom(state.code));
            connectionRef.current?.start(publicLobby, publicLobby ? undefined : takeSeed());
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
          onMotion={() => void aim.enable()}
          onMotionOff={direction.turnOff}
          phoneManual={aim.manual}
          onReveal={() => {
            if (canContinueEarly(state, Date.now())) {
              connectionRef.current?.send({ kind: "early", round: state.round });
            }
          }}
          onNext={() => {
            connectionRef.current?.review(state.round);
          }}
          onReviewReady={(ready) => {
            connectionRef.current?.review(state.round, ready);
          }}
        />
      )}
    </main>
  );
}
function canSendPlannedShot<T>(launch: T | undefined, state: RoomState): launch is T {
  return launch !== undefined && !turnHasEnded(state.turnEndsAt, Date.now());
}
