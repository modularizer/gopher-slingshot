/** Copy the raw room code or a direct invite without leaving the room. */
import { useContext, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { parsePublicRoom } from "./publicLobby";
import type { Game } from "./games";
import { plainRoomCode } from "./publicLobby";
import { roomAddress } from "./roomRouting";
import { SoloContext } from "./soloContext";
import { RoomCodeEditor } from "./RoomCodeEditor";
import { LinkShare } from "./LinkShare";
import { RoomQRCodes } from "./RoomQRCodes";
import { SettingsExtras } from "./settingsExtras";

type CopyKind = "code" | "link";
type CopyFeedback = { kind: CopyKind; success: boolean; text: string };
const icons = {
  link: "M10 13a4 4 0 0 0 6 0l4-4a4 4 0 0 0-6-6l-2 2m2 6a4 4 0 0 0-6 0l-4 4a4 4 0 0 0 6 6l2-2",
  code: "M8 8h12v12H8zM16 4H4v12",
  check: "m5 12 4 4L19 6",
  globe:
    "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c2.6 2.4 4 5.6 4 9s-1.4 6.6-4 9c-2.6-2.4-4-5.6-4-9s1.4-6.6 4-9",
  lock: "M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3",
};

function inviteUrl(code: string, game?: Game): string {
  return new URL(
    roomAddress(import.meta.env.BASE_URL, plainRoomCode(code), game),
    window.location.origin,
  ).href;
}

function CopyIcon({ kind }: { kind: keyof typeof icons }): React.JSX.Element {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={icons[kind]} />
    </svg>
  );
}

function ClipboardFeedback({ feedback }: { feedback: CopyFeedback | null }): React.JSX.Element {
  if (feedback && !feedback.success) {
    return (
      <p className="room-copy-fallback">
        Copy manually: <code>{feedback.text}</code>
      </p>
    );
  }
  const success = {
    code: "Room code copied.",
    link: "Invite link copied.",
  }[feedback?.kind ?? "link"];
  return (
    <span className="room-copy-status" role="status">
      {feedback ? success : null}
    </span>
  );
}

/** Public lobbies lead to a fresh private room; private rooms lead to the public lobby list. */
function RoomPrivacyLink({
  code,
  slot,
}: {
  code: string;
  slot: HTMLElement | null;
}): React.JSX.Element {
  const isPublic = parsePublicRoom(code) !== null;
  const label = isPublic ? "Start a private room" : "Join a public room";
  const link = (
    <a
      className="link-button secondary room-invite-link"
      // The room chooser has the private-room and invite entry points.
      href={isPublic ? import.meta.env.BASE_URL : import.meta.env.BASE_URL + "public"}
      aria-label={label}
      title={label}
    >
      <CopyIcon kind={isPublic ? "lock" : "globe"} />
      {slot && <span>{label}</span>}
    </a>
  );
  return slot ? createPortal(link, slot) : link;
}

interface InviteProps {
  /** The room's game, so the copied link reads `/<origins>/<targets>/<room>`. */
  game?: Game | undefined;
  code: string;
  actions?: React.ReactNode;
}

/** What each copy button puts on the clipboard, and what the page says about the attempt. */
function useCopy({ code, game }: InviteProps) {
  const [feedback, setFeedback] = useState<CopyFeedback | null>(null);
  useEffect(() => {
    if (!feedback) return;
    // A failed copy leaves the address on screen longer so it can be selected by hand.
    const timeout = window.setTimeout(
      () => {
        setFeedback(null);
      },
      feedback.success ? 2200 : 9000,
    );
    return () => {
      window.clearTimeout(timeout);
    };
  }, [feedback]);
  async function copy(kind: CopyKind): Promise<boolean> {
    const text = kind === "code" ? code : inviteUrl(code, game);
    try {
      await navigator.clipboard.writeText(text);
      setFeedback({ kind, success: true, text });
      return true;
    } catch {
      setFeedback({ kind, success: false, text });
      return false;
    }
  }
  const copied = (kind: CopyKind): boolean => feedback?.kind === kind && feedback.success;
  return { feedback, copy, copied };
}

const ignoreExtras = (): void => undefined;

/** A solo room has no peers: nothing to invite, pair or discover. */
function SoloInvite(props: InviteProps): React.JSX.Element {
  return (
    <header className="room-invite room-invite-solo">
      <h2>
        Solo <span>· Offline</span>
      </h2>
      <SettingsExtras.Provider value={ignoreExtras}>{props.actions}</SettingsExtras.Provider>
    </header>
  );
}

function SharedInvite(props: InviteProps): React.JSX.Element {
  const { code, game } = props;
  const { feedback, copy, copied } = useCopy(props);
  const [extras, setExtras] = useState<HTMLElement | null>(null);
  return (
    <header className="room-invite">
      <h2>
        <span className="room-invite-label">Room</span>
        <RoomCodeEditor
          code={code}
          copy={
            <button
              type="button"
              className="secondary room-code-copy"
              aria-label={`Copy room code ${code}`}
              title="Copy room code"
              onClick={() => void copy("code")}
            >
              <CopyIcon kind={copied("code") ? "check" : "code"} />
            </button>
          }
        />
      </h2>
      <RoomPrivacyLink code={code} slot={extras} />
      <button
        type="button"
        className="secondary room-invite-link"
        aria-label="Copy room link"
        title="Copy room link"
        onClick={() => void copy("link")}
      >
        <CopyIcon kind={copied("link") ? "check" : "link"} />
      </button>
      <LinkShare
        kind="room"
        url={inviteUrl(code, game)}
        copied={copied("link")}
        onCopy={() => copy("link")}
      />
      <RoomQRCodes roomURL={inviteUrl(code, game)} controllerSlot={extras} />
      <ClipboardFeedback feedback={feedback} />
      <SettingsExtras.Provider value={setExtras}>{props.actions}</SettingsExtras.Provider>
    </header>
  );
}

export function RoomInvite(props: InviteProps): React.JSX.Element {
  return useContext(SoloContext) ? <SoloInvite {...props} /> : <SharedInvite {...props} />;
}
