/** Visible, keyboard-native choices for optional setup; never a gameplay dropdown. */
import { useId } from "react";
import "./choiceStrip.css";

export function ChoiceStrip<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly { id: T; label: string }[];
  onChange: (value: T) => void;
}): React.JSX.Element {
  const name = useId();
  return (
    <fieldset className="choice-strip">
      <legend>{label}</legend>
      <div>
        {options.map(({ id, label: text }) => (
          <label key={id}>
            <input
              type="radio"
              name={name}
              checked={id === value}
              onChange={() => {
                onChange(id);
              }}
            />
            <span>{text}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
