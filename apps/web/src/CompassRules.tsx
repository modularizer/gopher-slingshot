/** Pregame-only rules: whether each compass (launch heading, flat-map direction) is allowed. */
import { ChoiceStrip } from "./ChoiceStrip";
import type { CompassRules as Rules } from "./compassPolicy";

const yesNo = [
  { id: "yes", label: "Yes" },
  { id: "no", label: "No" },
] as const;

export function CompassRules({
  value,
  onChange,
}: {
  value: Rules;
  onChange: (value: Rules) => void;
}): React.JSX.Element {
  return (
    <>
      <ChoiceStrip
        label="Heading compass allowed"
        options={yesNo}
        value={value.heading ? "yes" : "no"}
        onChange={(choice) => {
          const heading = choice === "yes";
          onChange({ heading, map: heading && value.map });
        }}
      />
      <ChoiceStrip
        label="Map compass allowed"
        options={yesNo}
        value={value.map ? "yes" : "no"}
        onChange={(choice) => {
          const map = choice === "yes";
          onChange({ heading: map || value.heading, map });
        }}
      />
    </>
  );
}
