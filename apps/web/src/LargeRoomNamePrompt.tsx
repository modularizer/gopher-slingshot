/** Interrupt only the local player, once per large room, to confirm their chosen display name. */
import { useEffect, useId, useRef, useState } from "react";
import {
  isChosenRoomName,
  sameRoomNameCount,
  confirmedRoomName,
  confirmRoomName,
  requiresChosenRoomName,
} from "./roomDisplayName";
import { cleanRoomName } from "./roomName";
import type { RoomPlayer, RoomState } from "./room";
import "./largeRoomNamePrompt.css";

interface Props {
  state: RoomState;
  me: RoomPlayer;
  name: string;
  onName: (name: string) => void;
}

export function LargeRoomNamePrompt(props: Props): React.JSX.Element | null {
  const { state, name } = props;
  const [confirmed, setConfirmed] = useState(() => confirmedRoomName(state.code));
  // Someone else can start the room while this player is typing. Never block a timed shot.
  if (state.phase !== "lobby" || !requiresChosenRoomName(state.players)) return null;
  if (confirmed && isChosenRoomName(name)) return null;
  return (
    <NameDialog
      {...props}
      onConfirm={(name) => {
        confirmRoomName(state.code, name);
        setConfirmed(name);
        props.onName(name);
      }}
    />
  );
}

function NameDialog({
  state,
  me,
  name,
  onConfirm,
}: Props & {
  onConfirm: (name: string) => void;
}): React.JSX.Element {
  const [draft, setDraft] = useState(name);
  const [error, setError] = useState(false);
  const duplicates = sameRoomNameCount(draft, state.players, me.id);
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const input = useId();
  const hint = useId();
  const problem = useId();
  useEffect(() => {
    const modal = dialog.current;
    if (modal && !modal.open) modal.showModal();
    return () => {
      if (modal?.open) modal.close();
    };
  }, []);
  return (
    <dialog
      className="large-room-name"
      ref={dialog}
      aria-labelledby={title}
      aria-describedby={hint}
      onCancel={(event) => {
        event.preventDefault();
      }}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (!isChosenRoomName(draft)) setError(true);
          else onConfirm(cleanRoomName(draft));
        }}
      >
        <h2 id={title}>What should we call you?</h2>
        <p id={hint}>Pick a name or nickname. Everyone in this room will see it.</p>
        <label htmlFor={input}>Your name in this room</label>
        <input
          id={input}
          value={draft}
          onChange={(e) => {
            setDraft(e.currentTarget.value);
            setError(false);
          }}
          autoFocus
          autoComplete="nickname"
          maxLength={40}
          placeholder="Name or nickname"
          aria-invalid={error}
          aria-describedby={problem}
        />
        <p id={problem} role={error ? "alert" : "status"}>
          {error
            ? "Enter a name or nickname you chose."
            : duplicates > 0 &&
              `${duplicates.toString()} other ${duplicates === 1 ? "player uses" : "players use"} this name. You can still use it.`}
        </p>
        <button type="submit">Use this name</button>
      </form>
    </dialog>
  );
}
