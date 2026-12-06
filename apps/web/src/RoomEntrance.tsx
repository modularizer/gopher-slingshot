/** First stop at the base URL: choose how to get into a room before requesting setup permissions. */
import { BuildVersion } from "./BuildVersion";
import { lazy, Suspense, useState } from "react";
import { defaultGame, gamePath } from "./games";
import { RoomBuilder } from "./RoomBuilder";
import { GuideEntry, useGuideIsOpen } from "./onboarding/GuideEntry";
import { HomeGopher } from "./onboarding/HomeGopher";
import { RoomNavigationLink, useRoomNavigation } from "./roomNavigation";
import { roomInviteDestination } from "./roomInviteDestination";
import "./roomEntrance.css";

const RoomQrScanner = lazy(() => import("./RoomQrScanner"));

export function RoomEntrance({ base }: { base: string }): React.JSX.Element {
  const navigate = useRoomNavigation();
  const guideOpen = useGuideIsOpen();
  const [code, setCode] = useState("");
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState("");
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
        <HomeGopher active={!guideOpen} />
        <RoomNavigationLink className="link-button" href={base + gamePath(defaultGame)}>
          Start a random room
        </RoomNavigationLink>
        <RoomBuilder
          base={base}
          onOpen={() => {
            setScanning(false);
          }}
        />
        <form
          className="room-code-entry"
          onSubmit={(event) => {
            event.preventDefault();
            if (!join(code)) setError("Enter a room code or paste a room invite link.");
          }}
        >
          <label htmlFor="entrance-room-code">Room code</label>
          <div>
            <input
              id="entrance-room-code"
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              value={code}
              onChange={(event) => {
                setCode(event.target.value);
                setError("");
              }}
            />
            <button type="submit" className="secondary" disabled={!code.trim()}>
              Join room
            </button>
          </div>
          {error && <p role="alert">{error}</p>}
        </form>
        <button
          className="secondary"
          type="button"
          aria-expanded={scanning}
          onClick={() => {
            setScanning(!scanning);
          }}
        >
          {scanning ? "Close scanner" : "Scan a room QR code"}
        </button>
        {scanning && (
          <Suspense fallback={<p role="status">Opening scanner…</p>}>
            <RoomQrScanner onCode={join} />
          </Suspense>
        )}
        <GuideEntry />
        <BuildVersion entry />
      </section>
    </main>
  );
}
