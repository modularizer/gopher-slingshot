/** Room settings, location photos and extra pregame options, inside the shared settings modal. */
import { lazy, Suspense, useContext } from "react";
import { newCode } from "./peer";
import { useRoomNavigation } from "./roomNavigation";
import { SoloContext } from "./soloContext";
import { changeOfflinePlay, useOfflinePlay } from "./offlinePlay";
import { openOfflineSettingsAfterSwitch } from "./OfflinePlaySettings";
import { switchRoomAddress } from "./offlineRoom";
import { launchPhotoOrigin } from "./mapillaryPhotos";
import { parsePublicRoom } from "./publicLobby";
import type { RoomState } from "./room";
import { GameStrips } from "./GameStrips";
import { gameOf, settingsFor, type Game } from "./games";
import { configureRoomRules, RoomRuleFields } from "./RoomRuleFields";
import { roomInviteUrl } from "./shareLinks";
import { SettingsModal } from "./SettingsModal";
import { SettingsWell } from "./SettingsWell";
import { DevicePermissionSettings, type DevicePermissions } from "./DevicePermissionSettings";
import { LaunchPrivacySettings } from "./LaunchPrivacySettings";
import { maskedPublicRoom } from "./publicLaunchPrivacy";

const MapillarySettings = lazy(async () => ({
  default: (await import("./MapillarySettings")).MapillarySettings,
}));

/** Public lobbies run on fixed default rules, so strangers cannot be handed custom settings. */
function settingsOpen(state: RoomState): boolean {
  return !parsePublicRoom(state.code);
}

export function RoomLobbySettings({
  state,
  onSettings,
  permissions,
  children,
}: {
  state: RoomState;
  onSettings: (state: RoomState) => void;
  permissions: DevicePermissions;
  children?: React.ReactNode;
}): React.JSX.Element {
  const config = configureRoomRules(state, onSettings);
  const navigate = useRoomNavigation();
  const solo = useContext(SoloContext);
  const { offline } = useOfflinePlay();
  function switchOffline(value: boolean): void {
    if (state.phase !== "lobby") return;
    changeOfflinePlay({ offline: value });
    if (solo === value) return;
    openOfflineSettingsAfterSwitch();
    navigate(
      switchRoomAddress(state, import.meta.env.BASE_URL, newCode(), value, location.search),
      true,
    );
  }
  /** A game is two choices; the room settings that realise it follow from them. */
  const chooseGame = (game: Game): void => {
    const next = settingsFor(game, state.originId);
    config(
      next.modeId,
      next.originId,
      next.rounds ?? state.rounds,
      state.blind,
      state.toleranceDegrees,
      next.allowPlayerOrigins,
      next.difficulty,
    );
  };
  return (
    <SettingsModal
      roomUrl={roomInviteUrl(state.code, gameOf(state))}
      offlineSwitch={{ withOthers: !solo && state.players.length > 1, onSwitch: switchOffline }}
      aiming={
        <>
          {children}
          {maskedPublicRoom(state.code) && <LaunchPrivacySettings />}
        </>
      }
      permissions={<DevicePermissionSettings devices={permissions} />}
      game={
        settingsOpen(state) && (
          <RoomRuleFields
            state={state}
            onSettings={onSettings}
            courseOptions={<GameStrips state={state} onGame={chooseGame} />}
          />
        )
      }
      photos={
        <>
          <Suspense fallback={<p role="status">Opening location photos…</p>}>
            <MapillarySettings
              onLaunchFrom={(photo) => {
                const id = launchPhotoOrigin(photo);
                if (id) config(state.modeId, id, state.rounds, state.blind);
              }}
            />
          </Suspense>
          {!offline && settingsOpen(state) && (
            <SettingsWell title="Street View Lab" icon="lab">
              <a
                className="link-button secondary settings-action"
                href={
                  import.meta.env.BASE_URL +
                  "street-view-lab/index.html?room=" +
                  encodeURIComponent(state.code)
                }
                target="_blank"
                rel="noopener noreferrer"
              >
                Open Street View Lab
              </a>
            </SettingsWell>
          )}
        </>
      }
    />
  );
}
