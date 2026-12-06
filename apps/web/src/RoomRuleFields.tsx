/** Room rules shared by the pre-creation builder and the live host settings. */
import { DifficultyField } from "./DifficultyField";
import { difficultyOf, difficultyRules, type Difficulty } from "./roomDifficulty";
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
import { configureRoom, configureRoomTurnLimit } from "./room";
import { toleranceChoices } from "./roomRuleQuery";
import type { RoomState } from "./room";
import { findMode, places } from "./locations";
import { LaunchOriginPicker } from "./LaunchOriginPicker";
import { PlaceDisplaySettings } from "./PlaceDisplaySettings";
export function configureRoomRules(state: RoomState, onSettings: (state: RoomState) => void) {
  const config = (
    modeId: string,
    originId: string,
    rounds: number,
    blind: boolean,
    tolerance = state.toleranceDegrees,
    allowPlayerOrigins = state.allowPlayerOrigins ?? false,
    difficulty: Difficulty = difficultyOf(state),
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
        difficultyRules(difficulty).compass,
        difficulty,
      ),
    );
  };
  return config;
}

export function RoomRuleFields({
  state,
  onSettings,
  showDifficulty = true,
}: {
  state: RoomState;
  onSettings: (state: RoomState) => void;
  showDifficulty?: boolean;
}): React.JSX.Element {
  const resultDelays = resultDelaysFor(state);
  const config = configureRoomRules(state, onSettings);
  return (
    <>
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
      {showDifficulty && (
        <DifficultyField
          value={difficultyOf(state)}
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
      )}
      <ChoiceStrip
        label="Sensor tolerance"
        value={state.toleranceDegrees}
        options={toleranceChoices.map((id) => ({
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
    </>
  );
}
