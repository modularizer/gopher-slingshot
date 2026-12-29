/** Shared options and join capabilities for room connections. */
import type { RoomPackBus } from "./creatorPacks/roomPackBus";
import type { MatchLaunch } from "./matchLaunch";
import type { RoomPlayer, RoomState } from "./room";
import type { RoomEventBody } from "./roomLog";

type RoomStatus = (message: string, retry?: boolean) => void;
export interface RoomConnectOptions {
  code: string;
  id: string;
  /** Set on the first load of a room a public lobby handed this player to. */
  launch?: MatchLaunch | undefined;
  watchOnly: boolean;
  /** An invitation must discover the existing history, not start a rival room. */
  joinExisting?: boolean;
  /** Never open MQTT signalling or WebRTC: the room is this browser alone. */
  solo?: boolean | undefined;
  name: string;
  packBus?: RoomPackBus;
  mayJoin?: (known: RoomState | undefined) => boolean;
  tutorialOpen?: () => boolean;
  /** Configure a room this connection actually creates, before showing its lobby. */
  initialRoom?: (room: RoomState) => RoomState;
  onState: (state: RoomState) => void;
  onStatus: RoomStatus;
}
export function sameShotRound(live: RoomState, expected: RoomState): boolean {
  return (
    live.code === expected.code &&
    live.hostId === expected.hostId &&
    live.matchSerial === expected.matchSerial &&
    live.matchSeed === expected.matchSeed &&
    live.triviaPlayback?.replay === expected.triviaPlayback?.replay
  );
}
export function needsCapabilityRefresh(player: RoomPlayer): boolean {
  return (
    !player.supportsLongRouteScoring ||
    !player.supportsSharedAim ||
    !player.supportsGagConsent ||
    !player.supportsSharedCourt
  );
}

export function helloBody(
  options: RoomConnectOptions,
  name: string,
  room: RoomState | undefined,
): Extract<RoomEventBody, { kind: "hello" }> {
  const tutorial = room?.phase === "lobby" && options.tutorialOpen?.() === true;
  return {
    kind: "hello",
    name,
    spectator: options.watchOnly,
    aimScoring: true,
    routeScoring: true,
    landingScoring: true,
    longRouteScoring: true,
    sharedAim: true,
    scoreAppeals: true,
    sharedCourt: true,
    robinHood: true,
    sabotage: true,
    prankGifts: true,
    gagOGram: true,
    gagConsent: true,
    ...(tutorial && { tutorial: true }),
  };
}
