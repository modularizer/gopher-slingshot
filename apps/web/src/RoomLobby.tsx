/** Casual room lobby: every player can start and gets ready by completing setup. */
import { useLobbyMusic } from "./audio/AudioUi";
import { OnlineCount } from "./GameOnlineCount";
import { BuildVersion } from "./BuildVersion";
import { AppleInstallHint } from "./AppleInstallHint";
import { GuideEntry } from "./onboarding/GuideEntry";
import { RoomBuilder } from "./RoomBuilder";
import { canStartLobby, lobbyPlayers, parsePublicRoom } from "./publicLobby";
import type { RoomPlayer, RoomState } from "./room";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { RoomNameEditor } from "./RoomNameEditor";
import { shownName } from "./roomNames";
import { RoomObserverToggle } from "./RoomObserverToggle";
import { gameOf } from "./games";
import { chooseLobbyPlayMode, lobbyPlayMode } from "./lobbyPlayMode";
import { LobbyPlayModePicker } from "./LobbyPlayModePicker";
import { RoomCoursePicker } from "./RoomCoursePicker";
import { RoomRoster } from "./RoomRoster";
import { canShareCostumes, lobbyWardrobeAllocation } from "./roomCostumes";
import { costumeHistory, savedRoomPick, storeRoomPick } from "./gopher/costumeHistory";
import { urlCostume } from "./gopher/costumeUrl";
import { useRoundAssetWarmup } from "./useRoundAssetWarmup";
import "./roomLobby.css";

import CharacterTurntable from "./gopher/CharacterTurntable";
const RoomObserverSeat = lazy(async () => {
  const { RoomObserverSeat: Seat } = await import("./RoomObserverSeat");
  return { default: Seat };
});

interface Props {
  state: RoomState;
  name: string;
  connecting?: boolean;
  onName: (name: string) => void;
  me: RoomPlayer | undefined;
  onSettings: (state: RoomState) => void;
  onObserve: (observing: boolean) => void;
  onCostume: (id: string) => void;
  onPreviewCostume: (preferences: string[]) => void;
  onStart: () => void;
  personalOrigin?: string | undefined;
  personalCamera?: boolean | undefined;
  deviceSetup?: React.ReactNode;
  compactDeviceSetup?: boolean | undefined;
  setupBlocked?: boolean;
  onWardrobeSettled?: ((full: boolean) => void) | undefined;
}
function PublicProgress({ state }: { state: RoomState }): React.JSX.Element | null {
  const rules = parsePublicRoom(state.code);
  if (!rules) return null;
  const here = lobbyPlayers(state).toString();
  return (
    <p className="muted room-lobby-wait" role="status">
      {here} of {rules.max.toString()} players (needs {rules.min.toString()}). Starts automatically
      when full.
    </p>
  );
}
function LobbyActions({ state, onStart, connecting, setupBlocked, me }: Props): React.JSX.Element {
  return (
    <>
      <PublicProgress state={state} />
      <button
        type="button"
        className="room-lobby-start"
        onClick={onStart}
        disabled={connecting || setupBlocked || !me || !canStartLobby(state)}
      >
        Start game
      </button>
    </>
  );
}

function useLobbyWardrobeChoice(
  { state, me, onCostume, connecting }: Props,
  occupied: ReadonlySet<string>,
) {
  const [recent] = useState(costumeHistory);
  const [linked] = useState(() => urlCostume());
  const [saved] = useState(() => savedRoomPick(state.code, me?.id ?? ""));
  const restored = useRef(false);
  const canRestore = Boolean(saved && !occupied.has(saved));
  const playerId = me?.id;
  const selected = me?.costumeId;
  useEffect(() => {
    if (!playerId || connecting) return;
    if (selected) {
      restored.current = true;
      storeRoomPick(state.code, playerId, selected);
    } else if (!restored.current) {
      restored.current = true;
      if (saved && canRestore && (!linked || linked === saved)) onCostume(saved);
    } else {
      storeRoomPick(state.code, playerId);
    }
  }, [selected, playerId, state.code, saved, linked, canRestore, onCostume, connecting]);

  const preferred = [
    ...new Set([
      ...[linked, saved].filter((id): id is string => Boolean(id)),
      ...(me?.costumePreferences ?? []),
      ...recent,
    ]),
  ];
  return { selected, preferred };
}

function LobbyWardrobe(props: Props): React.JSX.Element {
  const { state, me, onCostume, onObserve, onPreviewCostume, onWardrobeSettled, connecting } =
    props;
  const { assigned, owners, occupied } = lobbyWardrobeAllocation(state.players, me?.id);
  const { selected, preferred } = useLobbyWardrobeChoice(props, occupied);
  const reconciled = me?.costumePreferences?.length ? assigned : undefined;
  return (
    <CharacterTurntable
      value={selected}
      onSettled={onWardrobeSettled}
      preferred={preferred}
      assigned={reconciled}
      stageEnabled={!connecting}
      phoneMotion={lobbyPlayMode(gameOf(state)) === "from-here"}
      stageControl={!connecting && <RoomObserverToggle player={me} onChange={onObserve} />}
      onChoose={onCostume}
      onPreview={(id) => {
        onPreviewCostume([...new Set([id, ...preferred])]);
      }}
      claims={owners}
      occupied={occupied}
    />
  );
}

function RoomWardrobeStage(props: Props): React.JSX.Element | null {
  const { me, onObserve } = props;
  if (!me) return null;
  if (!me.spectator) return <LobbyWardrobe {...props} />;
  const control = <RoomObserverToggle player={me} onChange={onObserve} />;
  return (
    <Suspense fallback={<div className="room-wardrobe-loading">{control}</div>}>
      <RoomObserverSeat control={control} onSettled={props.onWardrobeSettled} />
    </Suspense>
  );
}

export function RoomLobby(props: Props): React.JSX.Element {
  const { state, me } = props;
  useLobbyMusic("lobby");
  const [settled, setSettled] = useState<boolean>();
  useRoundAssetWarmup(
    state,
    props.connecting ? undefined : me,
    props.personalOrigin,
    settled,
    props.personalCamera,
  );
  const sharing = canShareCostumes(state.players);
  return (
    <div className="room-lobby-landing" data-lobby-placements data-has-stage={Boolean(me)}>
      <aside className="room-lobby-roster" aria-label="Room members">
        <RoomNameEditor name={props.name} current={shownName(me)} onSave={props.onName} />
        <RoomRoster state={state} localId={me?.id} />
        {sharing && <p className="muted room-lobby-wait">Costumes can be shared in this room.</p>}
        {!props.compactDeviceSetup && props.deviceSetup}
        {me && !props.connecting && !parsePublicRoom(state.code) && (
          <>
            <LobbyPlayModePicker
              mode={lobbyPlayMode(gameOf(state))}
              onChange={(mode) => {
                props.onSettings(chooseLobbyPlayMode(state, mode));
              }}
            />
            <RoomCoursePicker state={state} onSettings={props.onSettings} />
          </>
        )}
        <LobbyActions {...props} />
        <div className="lobby-help-actions">
          <GuideEntry />
          {props.compactDeviceSetup && props.deviceSetup}
          <RoomBuilder base={import.meta.env.BASE_URL} compact />
        </div>
        <div className="game-entry-meta">
          <BuildVersion entry />
          <AppleInstallHint />
          <OnlineCount />
        </div>
      </aside>
      <RoomWardrobeStage {...props} onWardrobeSettled={setSettled} />
    </div>
  );
}
