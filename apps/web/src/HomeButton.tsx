/** Top-right "Back home" button; leaving is confirmed in a custom modal so a stray tap can't end a game. */
import { useId, useRef } from "react";
import { useRoomNavigation } from "./roomNavigation";
import "./homeButton.css";

export function HomeButton({
  home,
  onReturnToLobby,
}: {
  home: string;
  onReturnToLobby?: (() => void) | undefined;
}): React.JSX.Element {
  const navigate = useRoomNavigation();
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const title = useId();
  const label = onReturnToLobby ? "Return to lobby" : "Back home";
  return (
    <>
      <button
        type="button"
        className="home-button"
        ref={trigger}
        aria-haspopup={onReturnToLobby ? undefined : "dialog"}
        aria-label={label}
        title={label}
        onClick={onReturnToLobby ?? (() => dialog.current?.showModal())}
      >
        <svg
          viewBox="0 0 24 24"
          width="24"
          height="24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M3 11.5 12 4l9 7.5" />
          <path d="M5.5 10v10h13V10" />
          <path d="M10 20v-6h4v6" />
        </svg>
      </button>
      {!onReturnToLobby && (
        <dialog
          className="home-dialog"
          ref={dialog}
          aria-labelledby={title}
          onClose={() => trigger.current?.focus()}
        >
          <h3 id={title}>Are you sure you want to leave?</h3>
          <p className="muted">Your current game will be left behind.</p>
          <div className="home-dialog-actions">
            <button
              type="button"
              autoFocus
              onClick={() => {
                dialog.current?.close();
                navigate(home);
              }}
            >
              Yes, go home
            </button>
            <button type="button" className="secondary" onClick={() => dialog.current?.close()}>
              No, keep playing
            </button>
          </div>
        </dialog>
      )}
    </>
  );
}
