/** Share a room invite or a clean new-game link, with a copy/email fallback. */
import { useId, useRef, useState } from "react";
import "./linkShare.css";

const SHARE_ICON =
  "M12 15V3m-4 4 4-4 4 4M8 10H6a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7a2 2 0 0 0-2-2h-2";

const labels = {
  room: {
    action: "Share room link",
    title: "Join my Gopher Slingshot room",
    field: "Room invite link",
  },
  game: { action: "Share game", title: "Try Gopher Slingshot", field: "New game link" },
};

async function nativeShare(data: ShareData): Promise<"shared" | "cancelled" | "unavailable"> {
  if (typeof navigator.share !== "function") return "unavailable";
  try {
    await navigator.share(data);
    return "shared";
  } catch (error) {
    return error instanceof Error && error.name === "AbortError" ? "cancelled" : "unavailable";
  }
}

function shareDetails(kind: "room" | "game", url: string) {
  const isGame = kind === "game";
  const label = labels[kind];
  const text = isGame ? "Try Gopher Slingshot! This link opens a new room of your own." : undefined;
  const body = text ? `${text}\n\n${url}` : url;
  const email = `mailto:?subject=${encodeURIComponent(label.title)}&body=${encodeURIComponent(body)}`;
  return { isGame, label, email, data: { title: label.title, url, ...(text && { text }) } };
}

type CopyResult = "copied" | "failed";
const copyMessages: Record<CopyResult, string> = {
  copied: "New game link copied.",
  failed: "Copy the selected link to share it.",
};

function copyLabel(copied: boolean | undefined, result: CopyResult | undefined): string {
  return copied || result === "copied" ? "Link copied" : "Copy link";
}

export function LinkShare({
  kind,
  url,
  onCopy,
  copied,
}: {
  kind: "room" | "game";
  url: string;
  onCopy?: () => Promise<boolean>;
  copied?: boolean;
}): React.JSX.Element {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const address = useRef<HTMLInputElement>(null);
  const title = useId();
  const note = useId();
  const [copyResult, setCopyResult] = useState<CopyResult>();
  const { isGame, label, email, data } = shareDetails(kind, url);

  async function copy(): Promise<void> {
    try {
      if (onCopy) {
        if (!(await onCopy())) throw new Error("Clipboard unavailable");
        dialog.current?.close();
      } else {
        await navigator.clipboard.writeText(url);
        setCopyResult("copied");
      }
    } catch {
      setCopyResult("failed");
      address.current?.focus();
      address.current?.select();
    }
  }

  function show(): void {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
  }

  async function share(): Promise<void> {
    const result = await nativeShare(data);
    if (result === "unavailable") show();
    if (result === "shared" && isGame) dialog.current?.close();
  }

  return (
    <>
      <button
        className={isGame ? "secondary game-share-button" : "secondary room-invite-link"}
        type="button"
        ref={trigger}
        aria-label={label.action}
        title={label.action}
        aria-haspopup="dialog"
        onClick={isGame ? show : () => void share()}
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
        {isGame && <span>{label.action}</span>}
      </button>
      <dialog
        ref={dialog}
        className="room-share-dialog"
        aria-labelledby={title}
        aria-describedby={isGame ? note : undefined}
        onClose={() => {
          setCopyResult(undefined);
          trigger.current?.focus();
        }}
      >
        <h3 id={title}>{label.action}</h3>
        {isGame && <p id={note}>Friends open a new room of their own, not yours.</p>}
        <input ref={address} aria-label={label.field} type="url" readOnly value={url} />
        <div className="room-share-actions">
          {isGame && typeof navigator.share === "function" && (
            <button type="button" onClick={() => void share()}>
              Share with friends
            </button>
          )}
          <button className="secondary" type="button" onClick={() => void copy()}>
            {copyLabel(copied, copyResult)}
          </button>
          <a className="link-button secondary" href={email}>
            Email
          </a>
          <button className="secondary" type="button" onClick={() => dialog.current?.close()}>
            Close
          </button>
        </div>
        {copyResult && <p role="status">{copyMessages[copyResult]}</p>}
      </dialog>
    </>
  );
}
