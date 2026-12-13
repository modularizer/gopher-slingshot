/** Explain one-shot links before sharing them, without holding up the room. */
import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { ShareIcon } from "../ShareIcon";
import { nativeShare } from "../shareLinks";
import { ChallengeShareActions } from "./ChallengeShareActions";
import "./challenge.css";
import { challengePath, type ShotChallenge } from "./shotChallenge";

interface ShareRequest {
  challenge: ShotChallenge;
  isResult: boolean;
  opener: HTMLButtonElement;
}

let active: ShareRequest | null = null;
const subscribers = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  subscribers.add(listener);
  return () => {
    subscribers.delete(listener);
  };
}

function setRequest(request: ShareRequest | null): void {
  active = request;
  subscribers.forEach((listener) => {
    listener();
  });
}

const activeRequest = () => active;

/** Mounted outside the round so the current link stays open when the game advances. */
export function ChallengeShareHost(): React.JSX.Element | null {
  const request = useSyncExternalStore(subscribe, activeRequest);
  return request ? <ChallengeShareDialog request={request} /> : null;
}

/** The regular shot review uses just the icon; forwarding a result keeps its explicit label. */
export function ChallengeShare({
  challenge,
  label,
}: {
  challenge: ShotChallenge;
  label?: string;
}): React.JSX.Element {
  const name = label ?? "Share this shot";
  return (
    <button
      type="button"
      className={label ? "secondary" : "secondary challenge-share-trigger"}
      aria-label={name}
      title={name}
      aria-haspopup="dialog"
      onClick={(event) => {
        setRequest({ challenge, isResult: label !== undefined, opener: event.currentTarget });
      }}
    >
      {label ?? <ShareIcon icon="share" />}
    </button>
  );
}

function ChallengeShareDialog({ request }: { request: ShareRequest }): React.JSX.Element {
  const { challenge, isResult, opener } = request;
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const explanation = useId();
  const [status, setStatus] = useState<"copied" | "manual" | "unavailable">();
  const url = new URL(challengePath(import.meta.env.BASE_URL, challenge), location.origin).href;
  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);

  async function copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(url);
      setStatus("copied");
    } catch {
      setStatus("manual");
    }
  }

  async function share(): Promise<void> {
    const result = await nativeShare({
      title: "One-shot Gopher Challenge",
      text: "Can you beat my shot?",
      url,
    });
    if (result === "shared") dialog.current?.close();
    if (result === "unavailable") setStatus("unavailable");
  }

  return (
    <dialog
      ref={dialog}
      className="room-qr-dialog challenge-share-dialog"
      aria-labelledby={title}
      aria-describedby={explanation}
      onClose={() => {
        setRequest(null);
        if (opener.isConnected) opener.focus();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) event.currentTarget.close();
      }}
    >
      <header>
        <h2 id={title}>{isResult ? "Share your result" : "Share this shot"}</h2>
        <button
          type="button"
          className="secondary"
          aria-label="Close"
          autoFocus
          onClick={() => dialog.current?.close()}
        >
          <ShareIcon icon="close" />
        </button>
      </header>
      <p id={explanation}>
        {isResult
          ? "Send the same challenge with your score added. Anyone with the link can play and compare scores."
          : "The link opens a one-shot challenge to beat your score. New players get a quick tutorial on how to aim and fire."}
      </p>
      <ChallengeShareActions url={url} feedback={<ShareFeedback status={status} url={url} />}>
        <button type="button" className="secondary" onClick={() => void copy()}>
          <ShareIcon icon={status === "copied" ? "done" : "copy"} />
          Copy link
        </button>
        <button type="button" onClick={() => void share()}>
          <ShareIcon icon="share" />
          Share
        </button>
      </ChallengeShareActions>
    </dialog>
  );
}

function ShareFeedback({
  status,
  url,
}: {
  status: "copied" | "manual" | "unavailable" | undefined;
  url: string;
}) {
  return (
    <>
      <p role="status" className="challenge-share-status">
        {status === "copied" && "Link copied."}
        {status === "manual" && "Select the link below to copy it."}
        {status === "unavailable" && "Sharing isn’t available here. Use Copy link instead."}
      </p>
      {status === "manual" && (
        <input
          aria-label="Challenge link"
          readOnly
          type="url"
          value={url}
          onFocus={(event) => {
            event.currentTarget.select();
          }}
        />
      )}
    </>
  );
}
