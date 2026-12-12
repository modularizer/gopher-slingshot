/** First stop at the base URL: choose how to get into a room before requesting setup permissions. */
import { useLobbyMusic } from "./audio/AudioUi";
import { useOfflinePlay } from "./offlinePlay";
import { OnlineCount } from "./GameOnlineCount";
import { BuildVersion } from "./BuildVersion";
import { AppleInstallHint } from "./AppleInstallHint";
import { useState } from "react";
import { gamePath } from "./games";
import { newLobbyGame } from "./lobbyPlayMode";
import { GameShare } from "./GameShare";
import { RoomQRCodes } from "./RoomQRCodes";
import { RoomBuilder } from "./RoomBuilder";
import { GuideEntry, useGuideIsOpen } from "./onboarding/GuideEntry";
import { HomeGopher } from "./onboarding/HomeGopher";
import { useRoomNavigation } from "./roomNavigation";
import { SwipeToPlay } from "./SwipeToPlay";
import { roomInviteDestination } from "./roomInviteDestination";
import "./roomEntrance.css";

const invalidInvite = "Enter a room code or paste a room invite link.";

export function RoomEntrance({ base }: { base: string }): React.JSX.Element {
  const navigate = useRoomNavigation();
  const { offline } = useOfflinePlay();
  const guideOpen = useGuideIsOpen();
  useLobbyMusic("home", !guideOpen);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const hasCode = code.trim() !== "";
  const enteredRoom = hasCode ? roomInviteDestination(code, base, location.origin) : undefined;
  const playHref = hasCode
    ? (enteredRoom ?? "#entrance-room-code")
    : base + gamePath(newLobbyGame()) + (offline ? "?solo=1" : "");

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
        {offline ? (
          <p role="status">Offline only · Play solo</p>
        ) : (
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
              <RoomQRCodes base={base} phoneMode={false} />
            </div>
            {error && <p role="alert">{error}</p>}
          </form>
        )}
        <div className="room-create-actions">
          <SwipeToPlay
            href={playHref}
            label={hasCode ? "Swipe to play. Join the entered room" : undefined}
            onActivate={hasCode && !enteredRoom ? showInvalidInvite : undefined}
          />
          <RoomBuilder base={base} />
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
