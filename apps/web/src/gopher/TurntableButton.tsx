/** Reusable launch button for the studio and the local player's costume picker. */
import { useState } from "react";
import CharacterTurntable from "./CharacterTurntable";

interface Props {
  value: string;
  onChoose: (id: string) => void;
}

export function TurntableButton({ value, onChoose }: Props): React.JSX.Element {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className="secondary"
        aria-haspopup="dialog"
        onClick={() => {
          setOpen(true);
        }}
      >
        Choose character
      </button>
      {open && (
        <CharacterTurntable
          value={value}
          onChoose={onChoose}
          onClose={() => {
            setOpen(false);
          }}
        />
      )}
    </>
  );
}
