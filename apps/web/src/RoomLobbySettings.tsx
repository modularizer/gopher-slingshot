/** Room settings, location photos and extra pregame options, inside the shared settings modal. */
import { lazy, Suspense } from "react";
import { launchPhotoOrigin } from "./mapillaryPhotos";
import { parsePublicRoom } from "./publicLobby";
import type { RoomState } from "./room";
import { GameStrips } from "./GameStrips";
import { gameOf, settingsFor, type Game } from "./games";
import { configureRoomRules, RoomRuleFields } from "./RoomRuleFields";
import { roomInviteUrl } from "./shareLinks";
import { SettingsModal } from "./SettingsModal";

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
  children,
}: {
  state: RoomState;
  onSettings: (state: RoomState) => void;
  children?: React.ReactNode;
}): React.JSX.Element {
  const config = configureRoomRules(state, onSettings);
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
      aiming={children}
      game={
        settingsOpen(state) && (
          <div className="room-settings-rows">
            <GameStrips state={state} onGame={chooseGame} />
            <RoomRuleFields state={state} onSettings={onSettings} />
          </div>
        )
      }
      photos={
        <>
          {settingsOpen(state) && (
            <a
              className="link-button secondary"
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
          )}
          <Suspense fallback={<p role="status">Opening location photos…</p>}>
            <MapillarySettings
              onLaunchFrom={(photo) => {
                const id = launchPhotoOrigin(photo);
                if (id) config(state.modeId, id, state.rounds, state.blind);
              }}
            />
          </Suspense>
        </>
      }
    />
  );
}
