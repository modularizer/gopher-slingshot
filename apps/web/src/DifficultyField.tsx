/** Shared row explaining how much help each aiming preset gives players. */
import { ChoiceStrip } from "./ChoiceStrip";
import { difficultyChoices, type Difficulty } from "./roomDifficulty";

const descriptions: Record<Difficulty, string> = {
  easy: "Heading and map compasses. Explore the globe and reveal the route.",
  medium: "Heading and map compasses. Explore the globe, but find the route yourself.",
  hard: "Heading compass only. No aiming globe.",
  expert: "No compasses or aiming globe.",
};

const withoutCompass: Record<Difficulty, string> = {
  easy: "Explore the globe without revealing the route.",
  medium: "Explore the globe without revealing the route.",
  hard: "No aiming globe.",
  expert: "No aiming globe.",
};

export function DifficultyField({
  value,
  compassAllowed,
  onChange,
}: {
  value: Difficulty;
  compassAllowed?: boolean | undefined;
  onChange: (value: Difficulty) => void;
}): React.JSX.Element {
  return (
    <div>
      <ChoiceStrip
        label="Difficulty"
        options={difficultyChoices}
        value={value}
        onChange={onChange}
      />
      <small>
        {compassAllowed === false
          ? withoutCompass[value]
          : compassAllowed === true && value === "expert"
            ? descriptions.hard
            : descriptions[value]}
      </small>
    </div>
  );
}
