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
  options: readonly { id: T; label: string; shortLabel?: string; disabled?: boolean | undefined }[];
  onChange: (value: T) => void;
}): React.JSX.Element {
  const name = useId();
  return (
    <fieldset className="choice-strip">
      <legend>{label}</legend>
      <div>
        {options.map(({ id, label: text, shortLabel, disabled }) => (
          <label key={id}>
            <input
              type="radio"
              aria-label={shortLabel ? text : undefined}
              name={name}
              checked={id === value}
              disabled={disabled}
              onChange={() => {
                onChange(id);
              }}
            />
            <span>
              {shortLabel ? (
                <>
                  <b className="choice-strip-full" aria-hidden="true">
                    {text}
                  </b>
                  <b className="choice-strip-short" aria-hidden="true">
                    {shortLabel}
                  </b>
                </>
              ) : (
                text
              )}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
