/** First stop at the base URL: choose how to get into a room before requesting setup permissions. */
import { useLobbyMusic } from "./audio/AudioUi";
import { OnlineCount } from "./GameOnlineCount";
import { BuildVersion } from "./BuildVersion";
import { AppleInstallHint } from "./AppleInstallHint";
import { lazy, Suspense, useId, useState } from "react";
import { gamePath } from "./games";
import { newLobbyGame } from "./lobbyPlayMode";
import { GameShare } from "./GameShare";
import { RoomBuilder } from "./RoomBuilder";
import { GuideEntry, useGuideIsOpen } from "./onboarding/GuideEntry";
import { HomeGopher } from "./onboarding/HomeGopher";
import { useRoomNavigation } from "./roomNavigation";
import { SwipeToPlay } from "./SwipeToPlay";
import { roomInviteDestination } from "./roomInviteDestination";
import "./roomEntrance.css";

const RoomQrScanner = lazy(() => import("./RoomQrScanner"));
const invalidInvite = "Enter a room code or paste a room invite link.";

function QrButton({
  scanning,
  onToggle,
  scannerId,
}: {
  scanning: boolean;
  onToggle: () => void;
  scannerId: string;
}): React.JSX.Element {
  const label = scanning ? "Close QR scanner" : "Scan a room QR code";
  return (
    <button
      className="secondary room-qr-icon"
      type="button"
      aria-label={label}
      title={label}
      aria-expanded={scanning}
      aria-controls={scanning ? scannerId : undefined}
      onClick={onToggle}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinejoin="round"
          d="M3 3h6v6H3zm12 0h6v6h-6zM3 15h6v6H3z"
        />
        <path
          fill="currentColor"
          d="M5 5h2v2H5zm12 0h2v2h-2zM5 17h2v2H5zM11 3h2v4h-2zm0 7h4v2h-4zM3 11h5v2H3zm15 0h3v2h-3zm-7 4h3v3h-3zm5-1h2v4h-2zm3 2h2v5h-2zm-8 3h6v2h-6z"
        />
      </svg>
    </button>
  );
}

export function RoomEntrance({ base }: { base: string }): React.JSX.Element {
  const navigate = useRoomNavigation();
  const guideOpen = useGuideIsOpen();
  useLobbyMusic("home", !guideOpen);
  const scannerId = useId();
  const [code, setCode] = useState("");
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState("");
  const hasCode = code.trim() !== "";
  const enteredRoom = hasCode ? roomInviteDestination(code, base, location.origin) : undefined;
  const playHref = hasCode
    ? (enteredRoom ?? "#entrance-room-code")
    : base + gamePath(newLobbyGame());

  function showInvalidInvite(): void {
    setError(invalidInvite);
  }
  function join(value: string): boolean {
    const destination = roomInviteDestination(value, base, location.origin);
    if (!destination) return false;
    navigate(destination);
    return true;
  }

  return (
    <main className="room-entrance">
      <section className="panel room-entrance-card" aria-labelledby="room-entrance-title">
        <h1 id="room-entrance-title">Gopher Slingshot</h1>
        <div className="room-entrance-intro">
          <HomeGopher active={!guideOpen} />
          <div className="room-entrance-links">
            <GuideEntry />
            <GameShare base={base} />
          </div>
        </div>
        <form
          className="room-code-entry"
          onSubmit={(event) => {
            event.preventDefault();
            if (!join(code)) showInvalidInvite();
          }}
        >
          <label htmlFor="entrance-room-code">Room code</label>
          <div className="room-code-controls">
            <input
              className="room-code-input"
              id="entrance-room-code"
              type="text"
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              value={code}
              onChange={(event) => {
                setCode(event.target.value);
                setError("");
              }}
            />
            <button
              type="submit"
              className="secondary"
              aria-label="Join room"
              disabled={!code.trim()}
            >
              Join
            </button>
            <QrButton
              scanning={scanning}
              scannerId={scannerId}
              onToggle={() => {
                setScanning((open) => !open);
              }}
            />
          </div>
          {error && <p role="alert">{error}</p>}
        </form>
        {scanning && (
          <div id={scannerId}>
            <Suspense fallback={<p role="status">Opening scanner…</p>}>
              <RoomQrScanner onCode={join} />
            </Suspense>
          </div>
        )}
        <div className="room-create-actions">
          <SwipeToPlay
            href={playHref}
            label={hasCode ? "Swipe to play. Join the entered room" : undefined}
            onActivate={hasCode && !enteredRoom ? showInvalidInvite : undefined}
          />
          <RoomBuilder
            base={base}
            onOpen={() => {
              setScanning(false);
            }}
          />
        </div>
        <div className="game-entry-meta">
          <BuildVersion entry />
          <AppleInstallHint />
          <OnlineCount />
        </div>
      </section>
    </main>
  );
}
