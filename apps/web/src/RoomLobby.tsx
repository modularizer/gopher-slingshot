/** Casual room lobby: every player can start and gets ready by completing setup. */
import { canUseCharacter } from "./gopher/specialCharacters";
import { AdvanceCountdownButton } from "./AdvanceCountdownButton";
import { launchGraceMs } from "./roomLobbyAutomation";
import { LobbyPackMusic } from "./creatorPacks/LobbyPackMusic";
import { OnlineCount } from "./GameOnlineCount";
import { BuildVersion } from "./BuildVersion";
import { AppleInstallHint } from "./AppleInstallHint";
import { GuideEntry } from "./onboarding/GuideEntry";
import { BuilderShotRules } from "./BuilderShotRules";
import { gameOf } from "./games";
import { RoomBuilder } from "./RoomBuilder";
import { canStartLobby, lobbyPlayers, parsePublicRoom } from "./publicLobby";
import type { RoomPlayer, RoomState } from "./room";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { LeagueShortcut } from "./playerProgress/LeagueShortcut";
import { RoomNameEditor } from "./RoomNameEditor";
import { shownName } from "./roomNames";
import { RoomObserverToggle } from "./RoomObserverToggle";
import { RoomCoursePicker } from "./RoomCoursePicker";
import { RoomRoster, RoomHeadcount } from "./RoomRoster";
import { hasOpenPlayerSeat, lobbyWardrobeAllocation } from "./roomCostumes";
import { costumeHistory, savedRoomPick, storeRoomPick } from "./gopher/costumeHistory";
import { urlCostume } from "./gopher/costumeUrl";
import { useRoundAssetWarmup } from "./useRoundAssetWarmup";
import "./roomLobby.css";

import CharacterTurntable from "./gopher/CharacterTurntable";
const RoomObserverSeat = lazy(async () => {
  const { RoomObserverSeat: Seat } = await import("./RoomObserverSeat");
  return { default: Seat };
});

export interface LobbyPlayOptions {
  inline: React.ReactNode;
  extra: React.ReactNode;
}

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
  startDeadline?: number | undefined;
  personalOrigin?: string | undefined;
  personalCamera?: boolean | undefined;
  deviceSetup?: React.ReactNode;
  playOptions?: LobbyPlayOptions | undefined;
  stageSettings?: React.ReactNode;
  connectionWarning?: React.ReactNode;
  phoneMotion?: boolean | undefined;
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
function LobbyExtras({
  deviceSetup,
  extra,
}: {
  deviceSetup: React.ReactNode;
  extra: React.ReactNode;
}): React.JSX.Element {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button
        type="button"
        className="secondary lobby-more"
        aria-label="More lobby options"
        aria-haspopup="dialog"
        onClick={() => dialog.current?.showModal()}
      >
        ⋯
      </button>
      <dialog className="lobby-extras-dialog" aria-label="Lobby options" ref={dialog}>
        <header>
          <h2>Lobby options</h2>
          <form method="dialog">
            <button type="submit" className="secondary" autoFocus aria-label="Close lobby options">
              ×
            </button>
          </form>
        </header>
        {extra}
        <div className="lobby-help-actions">
          <GuideEntry />
          {deviceSetup}
          <RoomBuilder base={import.meta.env.BASE_URL} compact />
        </div>
        <div className="game-entry-meta">
          <BuildVersion entry />
          <AppleInstallHint />
          <OnlineCount />
        </div>
      </dialog>
    </>
  );
}
function LobbyActions({
  state,
  onStart,
  connecting,
  setupBlocked,
  me,
  startDeadline,
  compactDeviceSetup,
  deviceSetup,
  playOptions,
  leagueReady,
}: Props & { leagueReady: boolean }): React.JSX.Element {
  return (
    <>
      <PublicProgress state={state} />
      <div className="room-lobby-actions">
        <AdvanceCountdownButton
          className="room-lobby-start"
          label="Start game"
          onClick={onStart}
          deadline={startDeadline}
          durationMs={launchGraceMs}
          disabled={connecting || setupBlocked || !me || !canStartLobby(state)}
        />
        <LeagueShortcut
          state={state}
          localId={me?.id}
          enabled={!connecting && Boolean(me) && leagueReady}
        />
        <LobbyExtras deviceSetup={compactDeviceSetup && deviceSetup} extra={playOptions?.extra} />
      </div>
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
  const canRestore = Boolean(saved && canUseCharacter(saved) && !occupied.has(saved));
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
    ...new Set(
      [
        ...[linked, saved].filter((id): id is string => Boolean(id)),
        ...(me?.costumePreferences ?? []),
        ...recent,
      ].filter(canUseCharacter),
    ),
  ];
  return { selected, preferred };
}

function LobbyWardrobe(props: Props): React.JSX.Element {
  const { state, me, onCostume, onObserve, onPreviewCostume, onWardrobeSettled, connecting } =
    props;
  const { assigned, owners, occupied } = lobbyWardrobeAllocation(
    state.players,
    me?.id,
    state.costumeSharing,
  );
  const { selected, preferred } = useLobbyWardrobeChoice(props, occupied);
  const reconciled = me?.costumePreferences?.length ? assigned : undefined;
  return (
    <CharacterTurntable
      value={selected}
      onSettled={onWardrobeSettled}
      preferred={preferred}
      assigned={reconciled}
      stageEnabled={!connecting}
      phoneMotion={props.phoneMotion ?? false}
      stageSettings={props.stageSettings}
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
  const { state, me, onObserve } = props;
  if (!me) return null;
  if (!me.spectator) return <LobbyWardrobe {...props} />;
  const control = (
    <RoomObserverToggle
      player={me}
      onChange={onObserve}
      canPlay={hasOpenPlayerSeat(state.players)}
    />
  );
  return (
    <Suspense
      fallback={
        <div className="room-wardrobe-loading">
          {control}
          {props.stageSettings}
        </div>
      }
    >
      <RoomObserverSeat
        control={control}
        stageSettings={props.stageSettings}
        onSettled={props.onWardrobeSettled}
      />
    </Suspense>
  );
}

function LobbyIdentity(props: Props): React.JSX.Element {
  const { state, me } = props;
  return (
    <div className="room-lobby-identity">
      <RoomNameEditor name={props.name} current={shownName(me)} onSave={props.onName} />
      {!props.connecting && <RoomHeadcount state={state} />}
      {props.connectionWarning}
    </div>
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
  return (
    <div className="room-lobby-landing" data-lobby-placements data-has-stage={Boolean(me)}>
      <LobbyPackMusic state={state} {...(me && { localId: me.id })} />
      <aside className="room-lobby-roster" aria-label="Room members">
        {!me && props.stageSettings}
        <LobbyIdentity {...props} />
        <RoomRoster state={state} localId={me?.id} />
        {!props.compactDeviceSetup && props.deviceSetup}
        {me && !props.connecting && (
          <>
            {props.playOptions?.inline}
            <RoomCoursePicker state={state} onSettings={props.onSettings} />
            {!parsePublicRoom(state.code) && (
              <BuilderShotRules
                inline
                game={gameOf(state)}
                onGame={({ shotMode, compassAllowed }) => {
                  props.onSettings({
                    ...state,
                    ...(shotMode !== undefined && { shotMode }),
                    ...(compassAllowed !== undefined && { compassAllowed }),
                  });
                }}
              />
            )}
          </>
        )}
        <LobbyActions {...props} leagueReady={settled !== undefined} />
      </aside>
      <RoomWardrobeStage {...props} onWardrobeSettled={setSettled} />
    </div>
  );
}
