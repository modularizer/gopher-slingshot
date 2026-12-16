/** Explain one-shot links before sharing them, without holding up the room. */
import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { ShareIcon } from "../ShareIcon";
import { nativeShare } from "../shareLinks";
import { ChallengeLinkScope } from "./ChallengeLinkScope";
import { ChallengeShareActions } from "./ChallengeShareActions";
import "./challenge.css";
import { challengePath, type ShotChallenge } from "./shotChallenge";

interface ShareRequest {
  challenge: ShotChallenge;
  isResult: boolean;
  opener: HTMLButtonElement;
  finalShot?: ShotChallenge | undefined;
  recapUrl?: string | undefined;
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
  recapUrl,
  finalShot,
}: {
  challenge: ShotChallenge;
  label?: string;
  finalShot?: ShotChallenge | undefined;
  recapUrl?: string | undefined;
}): React.JSX.Element {
  const name = label ?? (challenge.game ? "Copy challenge link" : "Share this shot");
  return (
    <button
      type="button"
      className={
        label
          ? "secondary"
          : challenge.game
            ? "secondary recap-copy-button challenge-share-trigger"
            : "secondary challenge-share-trigger"
      }
      aria-label={name}
      title={name}
      aria-haspopup="dialog"
      onClick={(event) => {
        setRequest({
          challenge,
          isResult: label !== undefined,
          opener: event.currentTarget,
          recapUrl,
          finalShot,
        });
      }}
    >
      {label ?? <ShareIcon icon={challenge.game ? "link" : "share"} />}
    </button>
  );
}

function ChallengeShareDialog({ request }: { request: ShareRequest }): React.JSX.Element {
  const { challenge, isResult, opener, recapUrl, finalShot } = request;
  const [finalOnly, setFinalOnly] = useState(false);
  const selected = finalOnly && finalShot ? finalShot : challenge;
  const fullGame = Boolean(selected.game);
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const explanation = useId();
  const [status, setStatus] = useState<"copied" | "manual" | "unavailable">();
  const url = new URL(challengePath(import.meta.env.BASE_URL, selected), location.origin).href;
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
      title: fullGame ? "Gopher Game Challenge" : "One-shot Gopher Challenge",
      text: fullGame ? "Can you beat my score on this course?" : "Can you beat my shot?",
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
        <h2 id={title}>
          {isResult ? "Share your result" : challenge.game ? "Challenge link" : "Share this shot"}
        </h2>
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
      {finalShot && (
        <ChallengeLinkScope
          finalOnly={finalOnly}
          select={(value) => {
            setFinalOnly(value);
            setStatus(undefined);
          }}
        />
      )}
      <p id={explanation}>
        {isResult
          ? "Send the same challenge with your score added. Anyone with the link can play and compare scores."
          : fullGame
            ? "Friends play the same rounds and try to beat your total. New players get a quick tutorial."
            : "Friends try to beat this shot. New players get a quick aiming tutorial."}
      </p>
      <ChallengeShareActions
        key={url}
        url={url}
        feedback={<ShareFeedback status={status} url={url} />}
      >
        <button type="button" className="secondary" onClick={() => void copy()}>
          <ShareIcon icon={status === "copied" ? "done" : "link"} />
          Copy link
        </button>
        <button type="button" onClick={() => void share()}>
          <ShareIcon icon="share" />
          Share
        </button>
      </ChallengeShareActions>
      {recapUrl && (
        <a className="room-copy-fallback" href={recapUrl}>
          Open results recap
        </a>
      )}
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
