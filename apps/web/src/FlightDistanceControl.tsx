/** A range slider in distance mode and the original power slider while digging. */
import { displayRange, requestedRange } from "./rangeIntent";

interface Props {
  range: number;
  value: number;
  onChange: (pull: number) => void;
}

export function FlightDistanceControl({ range, value, onChange }: Props): React.JSX.Element {
  const description = displayRange(requestedRange(range, value));
  return (
    <label>
      Landing distance: {description}
      <input
        type="range"
        min={0}
        max={100}
        step="any"
        value={value}
        aria-valuetext={description}
        onChange={(event) => {
          onChange(Number(event.target.value));
        }}
      />
    </label>
  );
}

export function LaunchModeControl({
  elevation,
  onChange,
}: {
  elevation: number;
  onChange: (elevation: number) => void;
}): React.JSX.Element {
  return (
    <label>
      Route
      <select
        value={elevation < 0 ? "dig" : "flight"}
        onChange={(event) => {
          onChange(event.target.value === "dig" ? -30 : 38);
        }}
      >
        <option value="flight">Through the air</option>
        <option value="dig">Through the ground</option>
      </select>
    </label>
  );
}
