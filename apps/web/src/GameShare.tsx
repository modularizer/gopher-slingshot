/** Separate the public homepage from the invitation for the lobby you're in. */
import { useId, useRef, useState } from "react";
import { gameShareUrl } from "./gameShareUrl";
import { ShareIcon } from "./ShareIcon";
import { nativeShare } from "./shareLinks";
import "./gameShare.css";

const destinations = {
  game: {
    label: "Game homepage",
    description: "Friends can start their own room.",
    field: "Game homepage link",
    copy: "Copy game link",
    share: "Share game link",
    email: "Email game link",
    title: "Try Gopher Slingshot",
    text: "Try Gopher Slingshot! Open the home screen to start a room of your own.",
  },
  room: {
    label: "Invite to this room",
    description: "Friends join your current lobby.",
    field: "Current room link",
    copy: "Copy invite link",
    share: "Share invite link",
    email: "Email invite link",
    title: "Join my Gopher Slingshot room",
    text: "Join my Gopher Slingshot room so we can play together.",
  },
};

function ShareDestination({
  kind,
  url,
  onShared,
}: {
  kind: keyof typeof destinations;
  url: string;
  onShared: () => void;
}): React.JSX.Element {
  const field = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState("");
  const label = destinations[kind];
  const shareAvailable = typeof navigator.share === "function";
  const email = `mailto:?subject=${encodeURIComponent(label.title)}&body=${encodeURIComponent(label.text + "\n\n" + url)}`;

  async function copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(url);
      setStatus("Link copied.");
    } catch {
      field.current?.focus();
      field.current?.select();
      setStatus("Copy the selected link.");
    }
  }

  async function share(): Promise<void> {
    const result = await nativeShare({ title: label.title, text: label.text, url });
    if (result === "shared") onShared();
    if (result === "unavailable") setStatus("Sharing unavailable. Try copying the link.");
  }

  return (
    <section className="game-share-destination">
      <h3>{label.label}</h3>
      <p>{label.description}</p>
      <div className="game-share-link-row">
        <input
          type="text"
          inputMode="none"
          ref={field}
          aria-label={label.field}
          readOnly
          value={url}
          onFocus={(event) => {
            event.currentTarget.select();
          }}
        />
        <button
          className="game-share-icon"
          type="button"
          title={label.copy}
          aria-label={label.copy}
          onClick={() => void copy()}
        >
          <ShareIcon icon={status === "Link copied." ? "done" : "copy"} />
        </button>
        {shareAvailable ? (
          <button
            className="game-share-icon"
            type="button"
            title={label.share}
            aria-label={label.share}
            onClick={() => void share()}
          >
            <ShareIcon icon="share" />
          </button>
        ) : (
          <a className="game-share-icon" title={label.email} aria-label={label.email} href={email}>
            <ShareIcon icon="email" />
          </a>
        )}
      </div>
      <p className="game-share-status" role="status">
        {status}
      </p>
    </section>
  );
}

/** Render both real share destinations directly in the opened settings section. */
export function GameShareOptions({
  base,
  roomUrl,
}: {
  base: string;
  roomUrl?: string | undefined;
}): React.JSX.Element {
  return (
    <div className="settings-share">
      {roomUrl && <ShareDestination kind="room" url={roomUrl} onShared={() => undefined} />}
      <ShareDestination
        kind="game"
        url={gameShareUrl(base, window.location.origin)}
        onShared={() => undefined}
      />
    </div>
  );
}

export function GameShare({
  base,
  roomUrl,
}: {
  base: string;
  roomUrl?: string | undefined;
}): React.JSX.Element {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const heading = useId();
  const [open, setOpen] = useState(false);
  const close = (): void => dialog.current?.close();

  return (
    <>
      <button
        ref={trigger}
        className="secondary game-share-button"
        type="button"
        aria-haspopup="dialog"
        onClick={() => {
          setOpen(true);
          dialog.current?.showModal();
        }}
      >
        <ShareIcon icon="share" />
        Share game
      </button>
      <dialog
        ref={dialog}
        className="game-share-sheet"
        aria-labelledby={heading}
        onClose={() => {
          setOpen(false);
          trigger.current?.focus();
        }}
      >
        <header className="game-share-header">
          <h2 id={heading}>Share game</h2>
          <button
            className="game-share-icon"
            type="button"
            aria-label="Close share sheet"
            title="Close"
            autoFocus
            onClick={close}
          >
            <ShareIcon icon="close" />
          </button>
        </header>
        {open && (
          <>
            <ShareDestination
              kind="game"
              url={gameShareUrl(base, window.location.origin)}
              onShared={close}
            />
            {roomUrl ? (
              <ShareDestination kind="room" url={roomUrl} onShared={close} />
            ) : (
              <p className="game-share-hint">
                Want to play together? Open a multiplayer room and share its invite link.
              </p>
            )}
          </>
        )}
      </dialog>
    </>
  );
}
