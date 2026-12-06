/** Share an invitation to the current room, with a copy/email fallback. */
import { useId, useRef, useState } from "react";
import { ShareIcon } from "./ShareIcon";
import { nativeShare } from "./shareLinks";
import "./linkShare.css";

export function LinkShare({
  url,
  onCopy,
  copied,
}: {
  url: string;
  onCopy: () => Promise<boolean>;
  copied: boolean;
}): React.JSX.Element {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const address = useRef<HTMLInputElement>(null);
  const title = useId();
  const [copyFailed, setCopyFailed] = useState(false);
  const description = "Join my Gopher Slingshot room";
  const email = `mailto:?subject=${encodeURIComponent(description)}&body=${encodeURIComponent(url)}`;

  async function copy(): Promise<void> {
    if (await onCopy()) {
      dialog.current?.close();
    } else {
      setCopyFailed(true);
      address.current?.focus();
      address.current?.select();
    }
  }

  function show(): void {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
  }

  async function share(): Promise<void> {
    const result = await nativeShare({ title: description, url });
    if (result === "unavailable") show();
  }

  return (
    <>
      <button
        className="secondary room-invite-link"
        type="button"
        ref={trigger}
        aria-label="Share room link"
        title="Share room link"
        aria-haspopup="dialog"
        onClick={() => void share()}
      >
        <ShareIcon icon="share" />
      </button>
      <dialog
        ref={dialog}
        className="room-share-dialog"
        aria-labelledby={title}
        onClose={() => {
          setCopyFailed(false);
          trigger.current?.focus();
        }}
      >
        <h3 id={title}>Share room link</h3>
        <input ref={address} aria-label="Room invite link" type="url" readOnly value={url} />
        <div className="room-share-actions">
          <button className="secondary" type="button" onClick={() => void copy()}>
            {copied ? "Link copied" : "Copy link"}
          </button>
          <a className="link-button secondary" href={email}>
            Email
          </a>
          <button className="secondary" type="button" onClick={() => dialog.current?.close()}>
            Close
          </button>
        </div>
        {copyFailed && <p role="status">Copy the selected link to share it.</p>}
      </dialog>
    </>
  );
}
