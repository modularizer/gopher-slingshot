/** The lobby display name is saved immediately as the player edits it. */
import { useId, useRef, useState } from "react";
import { cleanRoomName } from "./roomName";

export function RoomNameEditor({
  name,
  current,
  onSave,
}: {
  /** The name the player typed ("" when using the character's name). */
  name: string;
  /** The name currently shown to the room; displayed as the placeholder. */
  current: string;
  onSave: (name: string) => void;
}): React.JSX.Element {
  const [draft, setDraft] = useState(name);
  const composing = useRef(false);
  const id = useId();

  function update(value: string): void {
    setDraft(value);
    const clean = cleanRoomName(value);
    if (!composing.current && clean !== name) onSave(clean);
  }

  return (
    <div className="room-name-editor">
      <label htmlFor={id}>Your name</label>
      <input
        id={id}
        value={draft}
        maxLength={40}
        placeholder={current}
        autoComplete="nickname"
        onChange={(event) => {
          update(event.currentTarget.value);
        }}
        onCompositionStart={() => {
          composing.current = true;
        }}
        onCompositionEnd={(event) => {
          composing.current = false;
          update(event.currentTarget.value);
        }}
        onBlur={() => {
          setDraft(cleanRoomName(draft));
        }}
      />
    </div>
  );
}
