/** The room code in the lobby header: click it to type a different code and go to that room. */
import { useState } from "react";
import { roomAddress, validRoomCode } from "./roomRouting";

export function RoomCodeEditor({ code }: { code: string }): React.JSX.Element {
  const [draft, setDraft] = useState<string | null>(null);
  if (draft === null) {
    return (
      <button
        type="button"
        className="secondary room-code-edit"
        aria-label={`Room code ${code}. Edit to join another room`}
        title="Join another room"
        onClick={() => {
          setDraft(code);
        }}
      >
        {code}
      </button>
    );
  }
  const next = draft.trim().toUpperCase();
  const valid = validRoomCode(next);
  const go = (): void => {
    if (next === code) setDraft(null);
    else if (valid) location.assign(roomAddress(import.meta.env.BASE_URL, next));
  };
  return (
    <form
      className="room-code-form"
      onSubmit={(event) => {
        event.preventDefault();
        go();
      }}
    >
      <input
        value={draft}
        autoFocus
        spellCheck={false}
        autoCapitalize="characters"
        aria-label="Room code to join"
        aria-invalid={!valid}
        onFocus={(event) => {
          event.currentTarget.select();
        }}
        onChange={(event) => {
          setDraft(event.target.value);
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") setDraft(null);
        }}
      />
      <button type="submit" disabled={!valid}>
        Join
      </button>
      <button
        type="button"
        className="secondary"
        onClick={() => {
          setDraft(null);
        }}
      >
        Cancel
      </button>
    </form>
  );
}
