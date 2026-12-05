/** Lobby choices for how much of each destination and launch origin the aim screen shows. */
import { ChoiceStrip } from "./ChoiceStrip";
import {
  configurePlaceDisplay,
  originDetailChoices,
  placeDisplayOf,
  targetDetailChoices,
} from "./placeDisplay";
import type { RoomState } from "./room";

export function PlaceDisplaySettings({
  state,
  onSettings,
}: {
  state: RoomState;
  onSettings: (next: RoomState) => void;
}): React.JSX.Element {
  const display = placeDisplayOf(state);
  return (
    <>
      <ChoiceStrip
        label="Destination shows"
        value={display.target}
        options={targetDetailChoices}
        onChange={(target) => {
          onSettings(configurePlaceDisplay(state, { ...display, target }));
        }}
      />
      {display.target === "pano" && (
        <p className="muted room-builder-hint">
          Players see a view of the destination, not its name, until the round is revealed. It uses
          a panorama or an aerial view when online, and shows the name when neither is available.
        </p>
      )}
      <ChoiceStrip
        label="Launch origin shows"
        value={display.origin}
        options={originDetailChoices}
        onChange={(origin) => {
          onSettings(configurePlaceDisplay(state, { ...display, origin }));
        }}
      />
    </>
  );
}
