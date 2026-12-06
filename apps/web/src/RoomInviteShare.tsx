/** Share the current room through the device, with a copy/email dialog where sharing is unavailable. */
import { useId, useRef } from "react";

const SHARE_ICON =
  "M12 15V3m-4 4 4-4 4 4M8 10H6a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7a2 2 0 0 0-2-2h-2";

export function RoomInviteShare({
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
  const description = "Join my Gopher Slingshot room";
  const email = `mailto:?subject=${encodeURIComponent(description)}&body=${encodeURIComponent(url)}`;
  async function share(): Promise<void> {
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title: description, url });
        return;
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") return;
      }
    }
    const element = dialog.current;
    if (element && !element.open) element.showModal();
  }

  return (
    <>
      <button
        className="secondary room-invite-link"
        type="button"
        ref={trigger}
        aria-label="Share room link"
        title="Share room link"
        onClick={() => void share()}
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d={SHARE_ICON} />
        </svg>
      </button>
      <dialog
        ref={dialog}
        className="room-share-dialog"
        aria-labelledby={title}
        onClose={() => trigger.current?.focus()}
      >
        <h3 id={title}>Share room link</h3>
        <input ref={address} aria-label="Room invite link" type="url" readOnly value={url} />
        <div className="room-share-actions">
          <button
            className="secondary"
            type="button"
            onClick={() =>
              void onCopy().then((ok) => {
                if (ok) dialog.current?.close();
                else {
                  address.current?.focus();
                  address.current?.select();
                }
              })
            }
          >
            {copied ? "Link copied" : "Copy link"}
          </button>
          <a className="link-button secondary" href={email}>
            Email
          </a>
          <button className="secondary" type="button" onClick={() => dialog.current?.close()}>
            Close
          </button>
        </div>
      </dialog>
    </>
  );
}
