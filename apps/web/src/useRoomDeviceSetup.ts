/** Start app permissions after onboarding, while room discovery runs but before full mobile setup. */
import { useEffect, useRef, useState } from "react";
import { defaultGame, gameOf, type Game } from "./games";
import { usesDeviceOrigin } from "./lobbyDevicePolicy";
import { useGuideIsOpen } from "./onboarding/GuideEntry";
import type { RoomState } from "./room";
import { ownsLocation } from "./roomEach";
import type { RoomView } from "./roomView";
import { useLobbyDevices } from "./useLobbyDevices";

type DeviceInputs = Parameters<typeof useLobbyDevices>[0];
interface Setup extends Pick<DeviceInputs, "personalOrigin" | "chooseOrigin" | "aim"> {
  state: RoomState | null;
  view: RoomView | null;
  game: Game | undefined;
  watchOnly: boolean;
  fresh: boolean;
}

export function useRoomDeviceSetup({ state, view, game, watchOnly, fresh, ...inputs }: Setup) {
  const guideOpen = useGuideIsOpen();
  const awaitingGame = useGameDiscovery(!state && !game && !fresh, guideOpen);
  const player = isPlayer(watchOnly, view);
  const lobby = player && (!state || state.phase === "lobby");
  const usesLocation = !awaitingGame && usesDeviceOrigin(originSet(state, view, game));
  const devices = useLobbyDevices({
    ...inputs,
    lobby,
    guideOpen,
    cameraAllowed: player && state?.phase !== "complete",
    resumeCamera: canResumeCamera(state, view, inputs.personalOrigin),
    usesLocation,
  });
  const mayJoin = useRef<(known: RoomState | undefined) => boolean>(() => false);
  mayJoin.current = (known) => {
    if (guideOpen && !watchOnly) return known !== undefined;
    if (isUnrestrictedJoin(watchOnly, devices.mobile, known)) return true;
    if (!devices.motionReady) return false;
    if (known) return !usesDeviceOrigin(gameOf(known).origins) || devices.locationReady;
    return !awaitingGame && (!usesLocation || devices.locationReady);
  };
  const tutorial = useRef(guideOpen);
  tutorial.current = guideOpen;
  return {
    tutorial,
    devices: {
      ...devices,
      blocked: devices.blocked || waitingOnMobile(devices.mobile, player, awaitingGame),
    },
    mayJoin,
  };
}

function canResumeCamera(
  state: RoomState | null,
  view: RoomView | null,
  personal?: string,
): boolean {
  return state?.phase === "aim" && ownsLocation(view?.origin?.id, personal);
}

function isUnrestrictedJoin(watchOnly: boolean, mobile: boolean, known: RoomState | undefined) {
  return watchOnly || !mobile || Boolean(known && known.phase !== "lobby");
}

function waitingOnMobile(mobile: boolean, player: boolean, awaitingGame: boolean): boolean {
  return mobile && player && awaitingGame;
}

function isPlayer(watchOnly: boolean, view: RoomView | null): boolean {
  return !watchOnly && view?.me?.spectator !== true;
}

function originSet(state: RoomState | null, view: RoomView | null, game: Game | undefined): string {
  // A just-created room initially has defaults; its address's game is applied next.
  if (state && !(state.revision === 0 && state.hostId === view?.me?.id && game))
    return gameOf(state).origins;
  return (game ?? defaultGame).origins;
}

function useGameDiscovery(unknown: boolean, guideOpen: boolean): boolean {
  const [discoveryElapsed, setDiscoveryElapsed] = useState(false);
  const waiting = unknown && !discoveryElapsed;
  useEffect(() => {
    if (!waiting || guideOpen) return;
    const timer = window.setTimeout(() => {
      setDiscoveryElapsed(true);
    }, 1_800);
    return () => {
      window.clearTimeout(timer);
    };
  }, [waiting, guideOpen]);
  return waiting;
}
