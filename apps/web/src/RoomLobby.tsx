/** Casual room lobby: every player can start, set up and mark themselves ready. */
import { GuideEntry } from "./onboarding/GuideEntry";
import { RoomBuilder } from "./RoomBuilder";
import { canStartLobby, lobbyPlayers, parsePublicRoom } from "./publicLobby";
import type { RoomPlayer, RoomState } from "./room";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { RoomNameEditor } from "./RoomNameEditor";
import { shownName } from "./roomNames";
import { RoomObserverToggle } from "./RoomObserverToggle";
import { RoomRoster } from "./RoomRoster";
import { canShareCostumes, roomClaims } from "./roomCostumes";
import { costumeHistory, savedRoomPick, storeRoomPick } from "./gopher/costumeHistory";
import { costumes } from "./gopher/costumes";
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
  onReady: (ready: boolean) => void;
  onObserve: (observing: boolean) => void;
  onCostume: (id: string) => void;
  onPreviewCostume: (preferences: string[]) => void;
  onStart: () => void;
  personalOrigin?: string | undefined;
  personalCamera?: boolean | undefined;
  deviceSetup?: React.ReactNode;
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
function LobbyActions({ state, me, onReady, onStart, connecting }: Props): React.JSX.Element {
  return (
    <>
      <PublicProgress state={state} />
      <button
        type="button"
        className="room-lobby-start"
        onClick={onStart}
        disabled={connecting || !canStartLobby(state)}
      >
        Start game
      </button>
      {me && !me.spectator && !connecting && (
        <button
          type="button"
          className="secondary"
          onClick={() => {
            onReady(!me.ready);
          }}
        >
          {me.ready ? "Not ready" : "I'm ready"}
        </button>
      )}
    </>
  );
}

function useInitialWardrobePreview(
  player: RoomPlayer | undefined,
  preferred: readonly string[],
  claims: ReadonlyMap<string, string>,
  sharing: boolean,
  send: (preferences: string[]) => void,
): void {
  const sent = useRef(false);
  useEffect(() => {
    if (sent.current || !player) return;
    sent.current = true;
    if (player.costumeId || player.costumePreferences?.length) return;
    const order = [...new Set([...preferred, ...costumes.map(({ id }) => id)])];
    const first = order.find((id) => sharing || !claims.has(id));
    if (first) send([first, ...preferred.filter((id) => id !== first)]);
  }, [player, claims, sharing, send, preferred]);
}

function LobbyWardrobe({
  state,
  me,
  onCostume,
  onObserve,
  onPreviewCostume,
  onWardrobeSettled,
  connecting,
}: Props): React.JSX.Element {
  const sharing = canShareCostumes(state.players);
  const claims = roomClaims(state.players);
  const [recent] = useState(costumeHistory);
  const [linked] = useState(() => urlCostume());
  const [saved] = useState(() => savedRoomPick(state.code, me?.id ?? ""));
  const restored = useRef(false);
  const canRestore = Boolean(saved && (sharing || !claims.has(saved)));
  const playerId = me?.id;
  const selected = me?.costumeId;
  useEffect(() => {
    if (!playerId) return;
    if (selected) {
      restored.current = true;
      storeRoomPick(state.code, playerId, selected);
    } else if (!restored.current) {
      restored.current = true;
      if (saved && canRestore && !linked) onCostume(saved);
    } else {
      storeRoomPick(state.code, playerId);
    }
  }, [selected, playerId, state.code, saved, linked, canRestore, onCostume]);

  const preferred = [
    ...new Set([
      ...(linked ? [linked] : []),
      ...(saved ? [saved] : []),
      ...(me?.costumePreferences ?? []),
      ...recent,
    ]),
  ];
  useInitialWardrobePreview(me, preferred, claims, sharing, onPreviewCostume);
  return (
    <CharacterTurntable
      value={selected}
      onSettled={onWardrobeSettled}
      preferred={preferred}
      stageEnabled={!connecting}
      stageControl={!connecting && <RoomObserverToggle player={me} onChange={onObserve} />}
      onChoose={onCostume}
      onPreview={(id) => {
        onPreviewCostume([...new Set([id, ...recent])]);
      }}
      claims={claims}
      allowShared={sharing}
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
    <div className="room-lobby-landing" data-has-stage={Boolean(me)}>
      <aside className="room-lobby-roster" aria-label="Room members">
        <RoomNameEditor name={props.name} current={shownName(me)} onSave={props.onName} />
        <RoomRoster state={state} localId={me?.id} />
        {sharing && <p className="muted room-lobby-wait">Costumes can be shared in this room.</p>}
        {props.deviceSetup}
        <LobbyActions {...props} />
        <GuideEntry />
        <RoomBuilder base={import.meta.env.BASE_URL} />
      </aside>
      <RoomWardrobeStage {...props} onWardrobeSettled={setSettled} />
    </div>
  );
}
