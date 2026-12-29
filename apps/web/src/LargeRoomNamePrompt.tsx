/** Require a chosen display name before the local guest joins any multiplayer room. */
import { useEffect, useId, useRef, useState } from "react";
import { isChosenRoomName, multiplayerNameRequired, sameRoomNameCount } from "./roomDisplayName";
import { cleanRoomName } from "./roomName";
import type { RoomPlayer, RoomState } from "./room";
import "./largeRoomNamePrompt.css";

interface Props {
  players: readonly RoomPlayer[];
  localId: string;
  onName: (name: string) => void;
}

export function MultiplayerNamePrompt({ players, localId, onName }: Props): React.JSX.Element {
  const [draft, setDraft] = useState("");
  const [error, setError] = useState(false);
  const duplicates = sameRoomNameCount(draft, players, localId);
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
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
      onCancel={(event) => {
        event.preventDefault();
      }}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (!isChosenRoomName(draft)) setError(true);
          else onName(cleanRoomName(draft));
        }}
      >
        <h2 id={title}>Your name</h2>
        <input
          aria-label="Your name"
          value={draft}
          onChange={(event) => {
            setDraft(event.currentTarget.value);
            setError(false);
          }}
          autoFocus
          autoComplete="nickname"
          enterKeyHint="done"
          maxLength={40}
          placeholder="Name or nickname"
          aria-invalid={error}
          aria-describedby={problem}
        />
        <p id={problem} role={error ? "alert" : "status"}>
          {error
            ? "Choose a name or nickname."
            : duplicates > 0 &&
              `${duplicates.toString()} other ${duplicates === 1 ? "player uses" : "players use"} this name.`}
        </p>
        <button type="submit">Continue</button>
      </form>
    </dialog>
  );
}

export function MultiplayerNameGate({
  solo,
  name,
  guideOpen,
  state,
  localId,
  onName,
}: Omit<Props, "players"> & {
  solo: boolean | undefined;
  name: string;
  guideOpen: boolean;
  state: RoomState | null;
}): React.JSX.Element | null {
  if (guideOpen || !multiplayerNameRequired(solo, name)) return null;
  return <MultiplayerNamePrompt players={state?.players ?? []} localId={localId} onName={onName} />;
}
