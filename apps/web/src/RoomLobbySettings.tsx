/** Room settings, location photos and extra pregame options, inside the shared settings modal. */
import { lazy, Suspense } from "react";
import { launchPhotoOrigin } from "./mapillaryPhotos";
import { ChoiceStrip } from "./ChoiceStrip";
import {
  configureRoundGlobe,
  defaultRoundGlobeMode,
  roundGlobeModeChoices,
} from "./roundGlobeMode";
import {
  configureResultDelays,
  resultDelaysFor,
  globeDelayChoices,
  podiumDelayChoices,
} from "./resultDelays";
import { turnLimitChoices } from "./turnTiming";
import { CompassRules } from "./CompassRules";
import { defaultCompassRules, type CompassRules as Rules } from "./compassPolicy";
import { configureRoom, configureRoomTurnLimit } from "./room";
import { parsePublicRoom } from "./publicLobby";
import type { RoomState } from "./room";
import { findMode, places } from "./locations";
import { LaunchOriginPicker } from "./LaunchOriginPicker";
import { GameStrips } from "./GameStrips";
import { PlaceDisplaySettings } from "./PlaceDisplaySettings";
import { settingsFor, type Game } from "./games";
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
  const resultDelays = resultDelaysFor(state);

  const config = (
    modeId: string,
    originId: string,
    rounds: number,
    blind: boolean,
    tolerance = state.toleranceDegrees,
    allowPlayerOrigins = state.allowPlayerOrigins ?? false,
    compassRules: Rules = state.compassRules ?? defaultCompassRules,
  ): void => {
    onSettings(
      configureRoom(
        state,
        modeId,
        originId,
        rounds,
        blind,
        tolerance,
        allowPlayerOrigins,
        compassRules,
      ),
    );
  };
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
      next.compassRules,
    );
  };
  return (
    <SettingsModal>
      {settingsOpen(state) && (
        <>
          <h4>Game settings</h4>
          <div className="room-settings-rows">
            <GameStrips state={state} onGame={chooseGame} />
            <div className="room-origin-row">
              <strong>Launch origin</strong>
              <LaunchOriginPicker
                id={state.originId}
                sharing="room"
                allowDeviceLocation={false}
                compactSummary
                available={places.filter((place) => findMode(state.modeId)?.ids.includes(place.id))}
                onChange={(originId) => {
                  config(state.modeId, originId, state.rounds, state.blind);
                }}
              />
            </div>
            <PlaceDisplaySettings state={state} onSettings={onSettings} />
            <ChoiceStrip
              label="Turn time limit"
              value={state.turnSeconds ?? 0}
              options={turnLimitChoices}
              onChange={(seconds) => {
                onSettings(configureRoomTurnLimit(state, seconds));
              }}
            />
            <ChoiceStrip
              label="Round shot reveal"
              value={state.roundGlobeMode ?? defaultRoundGlobeMode}
              options={roundGlobeModeChoices}
              onChange={(mode) => {
                onSettings(configureRoundGlobe(state, mode));
              }}
            />
            <ChoiceStrip
              label="After globe"
              value={resultDelays.globeSeconds}
              options={globeDelayChoices}
              onChange={(globeSeconds) => {
                onSettings(
                  configureResultDelays(state, {
                    ...resultDelays,
                    globeSeconds,
                  }),
                );
              }}
            />
            <ChoiceStrip
              label="After podium"
              value={resultDelays.podiumSeconds}
              options={podiumDelayChoices}
              onChange={(podiumSeconds) => {
                onSettings(
                  configureResultDelays(state, {
                    ...resultDelays,
                    podiumSeconds,
                  }),
                );
              }}
            />
            <CompassRules
              value={state.compassRules ?? defaultCompassRules}
              onChange={(value) => {
                config(
                  state.modeId,
                  state.originId,
                  state.rounds,
                  state.blind,
                  state.toleranceDegrees,
                  state.allowPlayerOrigins,
                  value,
                );
              }}
            />
            <ChoiceStrip
              label="Sensor tolerance"
              value={state.toleranceDegrees}
              options={[0, 0.5, 1, 2, 3].map((id) => ({
                id,
                label: `${id.toString()}°`,
              }))}
              onChange={(value) => {
                config(state.modeId, state.originId, state.rounds, state.blind, value);
              }}
            />
            <ChoiceStrip
              label="Reveal scores"
              value={state.blind ? "blind" : "live"}
              options={[
                { id: "blind", label: "After everyone fires" },
                { id: "live", label: "As shots arrive" },
              ]}
              onChange={(value) => {
                config(state.modeId, state.originId, state.rounds, value === "blind");
              }}
            />
          </div>
          <p>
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
          </p>
        </>
      )}
      <h4>Location photos</h4>
      <Suspense fallback={<p role="status">Opening location photos…</p>}>
        <MapillarySettings
          onLaunchFrom={(photo) => {
            const id = launchPhotoOrigin(photo);
            if (id) config(state.modeId, id, state.rounds, state.blind);
          }}
        />
      </Suspense>
      {children}
    </SettingsModal>
  );
}
