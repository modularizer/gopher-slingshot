/** Room rules shared by the pre-creation builder and the live host settings. */
import type { ReactNode } from "react";
import { SettingsWell } from "./SettingsWell";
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
  courseOptions,
}: {
  state: RoomState;
  onSettings: (state: RoomState) => void;
  showDifficulty?: boolean;
  /** Only the settings sheet uses the task-based layout; the room builder keeps its form. */
  courseOptions?: ReactNode;
}): React.JSX.Element {
  const resultDelays = resultDelaysFor(state);
  const config = configureRoomRules(state, onSettings);
  const origin = (
    <div className="room-origin-row">
      {!courseOptions && <strong>Launch origin</strong>}
      <LaunchOriginPicker
        id={state.originId}
        sharing="room"
        allowDeviceLocation={false}
        compactSummary
        inlinePresets={Boolean(courseOptions)}
        available={places.filter((place) => findMode(state.modeId)?.ids.includes(place.id))}
        onChange={(originId) => {
          config(state.modeId, originId, state.rounds, state.blind);
        }}
      />
    </div>
  );
  const placeDisplay = <PlaceDisplaySettings state={state} onSettings={onSettings} />;
  const timing = (
    <ChoiceStrip
      label="Turn time limit"
      value={state.turnSeconds ?? 0}
      options={turnLimitChoices}
      onChange={(seconds) => {
        onSettings(configureRoomTurnLimit(state, seconds));
      }}
    />
  );
  const shotReveal = (
    <ChoiceStrip
      label="Round shot reveal"
      value={state.roundGlobeMode ?? defaultRoundGlobeMode}
      options={roundGlobeModeChoices}
      onChange={(mode) => {
        onSettings(configureRoundGlobe(state, mode));
      }}
    />
  );
  const holds = (
    <>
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
    </>
  );
  const difficulty = showDifficulty && (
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
  );
  const tolerance = (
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
  );
  const scoreReveal = (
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
  );
  return courseOptions ? (
    <>
      <SettingsWell title="Course" icon="course">
        {courseOptions}
        {origin}
      </SettingsWell>
      <SettingsWell title="Playing the round" icon="aim">
        {difficulty}
        {timing}
        {tolerance}
        {placeDisplay}
      </SettingsWell>
      <SettingsWell title="Between rounds" icon="timer">
        {shotReveal}
        {scoreReveal}
        <div className="settings-holds">{holds}</div>
      </SettingsWell>
    </>
  ) : (
    <>
      {origin}
      {placeDisplay}
      {timing}
      {shotReveal}
      {holds}
      {difficulty}
      {tolerance}
      {scoreReveal}
    </>
  );
}
