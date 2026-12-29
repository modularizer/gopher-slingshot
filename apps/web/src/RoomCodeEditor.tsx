/** The room code in the lobby header: click it to type a different code and go to that room. */
import { useState } from "react";
import { useRoomNavigation } from "./roomNavigation";
import { pastedLink, roomAddress, validRoomCode } from "./roomRouting";

function Icon({ path }: { path: string }): React.JSX.Element {
  return (
    <svg
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={path} />
    </svg>
  );
}

export function RoomCodeEditor({
  code,
  copy,
}: {
  code: string;
  copy: React.ReactNode;
}): React.JSX.Element {
  const navigate = useRoomNavigation();
  const [draft, setDraft] = useState<string | null>(null);
  if (draft === null) {
    return (
      <span className="room-code-group">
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
        {copy}
      </span>
    );
  }
  const next = draft.trim().toUpperCase();
  const valid = validRoomCode(next) || pastedLink(draft) !== undefined;
  const go = (): void => {
    const link = pastedLink(draft);
    if (link) navigate(link);
    else if (next === code) setDraft(null);
    else if (valid) navigate(roomAddress(import.meta.env.BASE_URL, next));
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
        onPaste={(event) => {
          const link = pastedLink(event.clipboardData.getData("text"));
          if (!link) return;
          event.preventDefault();
          navigate(link);
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") setDraft(null);
        }}
      />
      <button
        type="submit"
        className="room-code-action"
        disabled={!valid}
        aria-label="Join room"
        title="Join room"
      >
        <Icon path="m5 12 4 4L19 6" />
      </button>
      <button
        type="button"
        className="secondary room-code-action"
        aria-label="Cancel"
        title="Cancel"
        onClick={() => {
          setDraft(null);
        }}
      >
        <Icon path="M6 6l12 12M18 6 6 18" />
      </button>
    </form>
  );
}
