/** Choose a lobby or homepage address before copying or sharing it. */
import { useId, useRef, useState } from "react";
import { ShareIcon } from "./ShareIcon";
import { ShareDestinationToggle } from "./ShareDestinationToggle";
import { qrShareTarget } from "./qrShareTarget";
import { playCue } from "./audio/gameAudio";
import { SceneAudioToggle } from "./audio/SceneAudioToggle";
import { nativeShare } from "./shareLinks";
import "./linkShare.css";

type Mode = "copy" | "share";
const chain =
  "M10 13a4 4 0 0 0 6 0l4-4a4 4 0 0 0-6-6l-2 2m2 6a4 4 0 0 0-6 0l-4 4a4 4 0 0 0 6 6l2-2";

export function LinkShare({ url }: { url: string }): React.JSX.Element {
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const address = useRef<HTMLInputElement>(null);
  const title = useId();
  const [mode, setMode] = useState<Mode>("copy");
  const [homepage, setHomepage] = useState(false);
  const [status, setStatus] = useState("");
  const [shareFailed, setShareFailed] = useState(false);
  const selected = qrShareTarget(url, homepage, import.meta.env.BASE_URL, location.origin);
  const canShare = typeof navigator.share === "function" && !shareFailed;
  const email = `mailto:?subject=${encodeURIComponent(selected.title)}&body=${encodeURIComponent(selected.url)}`;

  function show(nextMode: Mode, button: HTMLButtonElement): void {
    opener.current = button;
    setMode(nextMode);
    setHomepage(false);
    setStatus("");
    setShareFailed(false);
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

  async function share(): Promise<void> {
    const result = await nativeShare({ title: selected.title, url: selected.url });
    if (result === "shared") dialog.current?.close();
    if (result === "unavailable") {
      setShareFailed(true);
      setStatus("Sharing unavailable. Copy or email the link.");
    }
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
          show("copy", event.currentTarget);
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
        aria-haspopup="dialog"
        onClick={(event) => {
          show("share", event.currentTarget);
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
          <h3 id={title}>{mode === "copy" ? "Copy a link" : "Share a link"}</h3>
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
          {mode === "share" && canShare ? (
            <button className="primary" type="button" onClick={() => void share()}>
              Share link
            </button>
          ) : (
            <button className="primary" type="button" onClick={() => void copy()}>
              Copy link
            </button>
          )}
          {mode === "share" && !canShare && (
            <a className="link-button secondary" href={email}>
              Email link
            </a>
          )}
        </div>
        {status && <p role="status">{status}</p>}
      </dialog>
    </>
  );
}
