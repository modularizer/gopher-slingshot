/** Choose what to copy, or send the current room directly to the native share sheet. */
import { useId, useRef, useState } from "react";
import { ShareIcon } from "./ShareIcon";
import { ShareDestinationToggle } from "./ShareDestinationToggle";
import { qrShareTarget } from "./qrShareTarget";
import { playCue } from "./audio/gameAudio";
import { SceneAudioToggle } from "./audio/SceneAudioToggle";
import { nativeShare } from "./shareLinks";
import "./linkShare.css";

const chain =
  "M10 13a4 4 0 0 0 6 0l4-4a4 4 0 0 0-6-6l-2 2m2 6a4 4 0 0 0-6 0l-4 4a4 4 0 0 0 6 6l2-2";

export function LinkShare({ url }: { url: string }): React.JSX.Element {
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const address = useRef<HTMLInputElement>(null);
  const title = useId();
  const [homepage, setHomepage] = useState(false);
  const [status, setStatus] = useState("");
  const selected = qrShareTarget(url, homepage, import.meta.env.BASE_URL, location.origin);

  function showCopy(button: HTMLButtonElement, message = ""): void {
    opener.current = button;
    setHomepage(false);
    setStatus(message);
    dialog.current?.showModal();
  }

  async function copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(selected.url);
      playCue("compass_confirm", { gain: 0.27 });
      setStatus("Link copied.");
    } catch {
      address.current?.focus();
      address.current?.select();
      setStatus("Copy the selected link.");
    }
  }

  async function share(button: HTMLButtonElement): Promise<void> {
    const room = qrShareTarget(url, false, import.meta.env.BASE_URL, location.origin);
    const result = await nativeShare({ title: room.title, url: room.url });
    if (result === "unavailable") showCopy(button, "Sharing unavailable. Copy a link instead.");
  }

  return (
    <>
      <button
        className="secondary room-invite-link"
        type="button"
        aria-label="Copy a link"
        title="Copy a link"
        aria-haspopup="dialog"
        onClick={(event) => {
          showCopy(event.currentTarget);
        }}
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          aria-hidden="true"
        >
          <path d={chain} />
        </svg>
      </button>
      <button
        className="secondary room-invite-link"
        type="button"
        aria-label="Share a link"
        title="Share a link"
        onClick={(event) => {
          void share(event.currentTarget);
        }}
      >
        <ShareIcon icon="share" />
      </button>
      <dialog
        ref={dialog}
        className="room-qr-dialog room-share-dialog"
        aria-labelledby={title}
        onClose={() => opener.current?.focus()}
        onClick={(event) => {
          if (event.target === event.currentTarget) dialog.current?.close();
        }}
      >
        <header>
          <SceneAudioToggle className="share-audio-toggle" />
          <h3 id={title}>Copy a link</h3>
          <button
            className="secondary"
            type="button"
            aria-label="Close"
            autoFocus
            onClick={() => dialog.current?.close()}
          >
            ×
          </button>
        </header>
        <ShareDestinationToggle
          homepage={homepage}
          setHomepage={(value) => {
            setHomepage(value);
            setStatus("");
          }}
        />
        <div className="room-qr-share">
          <input
            ref={address}
            aria-label="Selected link"
            type="url"
            readOnly
            value={selected.url}
          />
        </div>
        <div className="room-share-actions">
          <button className="primary" type="button" onClick={() => void copy()}>
            Copy link
          </button>
        </div>
        {status && <p role="status">{status}</p>}
      </dialog>
    </>
  );
}
