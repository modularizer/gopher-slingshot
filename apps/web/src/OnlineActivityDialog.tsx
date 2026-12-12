/** An aggregate activity panel: no private-room directory or player identities. */
import { useId, useRef, useState, useSyncExternalStore } from "react";
import { publicGameLinks } from "./publicGameLinks";
import type { OnlineSummary } from "./onlinePresence";
import {
  setTelemetryConsent,
  subscribeTelemetryConsent,
  telemetryEnabled,
} from "./telemetryConsent";
import { OnlineActivityGlobe } from "./OnlineActivityGlobe";
import { PrivateHistorySettings } from "./telemetry/PrivateHistorySettings";
import { historyEndpoint } from "./telemetry/privateHistory";
import { OnlineCrowd } from "./OnlineCrowd";
import "./onlineActivity.css";

function PublicGames({ counts }: { counts: OnlineSummary["activity"] | undefined }) {
  const title = useId();
  const rooms = publicGameLinks(import.meta.env.BASE_URL, counts?.rooms ?? []);

  return (
    <section aria-labelledby={title}>
      <h3 id={title}>Public games</h3>
      <ul className="online-activity-list">
        {rooms.map((room) => (
          <li key={room.href}>
            <a href={room.href}>
              <span>
                {room.name}
                <small>{room.details}</small>
              </span>
              <span className="online-activity-room-status" data-waiting={room.waiting > 0}>
                {room.waiting > 0 ? room.waiting.toLocaleString() + " waiting" : "Join"}
              </span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

function GameplayStats() {
  const reporting = useSyncExternalStore(subscribeTelemetryConsent, telemetryEnabled);
  const privacy = useRef<HTMLDialogElement>(null);
  const info = useRef<HTMLButtonElement>(null);
  const title = useId();
  return (
    <section className="online-activity-footer" aria-label="Telemetry settings">
      <label className="online-activity-reporting">
        <input
          type="checkbox"
          checked={reporting}
          onChange={(event) => {
            setTelemetryConsent(event.currentTarget.checked);
          }}
        />
        Share basic telemetry
      </label>
      {historyEndpoint && (
        <>
          <button
            className="secondary online-activity-privacy-info"
            type="button"
            ref={info}
            aria-haspopup="dialog"
            onClick={() => privacy.current?.showModal()}
          >
            Privacy
          </button>
          <dialog
            className="online-activity-privacy"
            aria-labelledby={title}
            ref={privacy}
            onClose={() => info.current?.focus()}
          >
            <header>
              <h2 id={title}>Telemetry privacy</h2>
              <button
                className="secondary online-activity-close"
                type="button"
                aria-label="Close privacy"
                onClick={() => privacy.current?.close()}
              >
                ×
              </button>
            </header>
            <PrivateHistorySettings reporting={reporting} />
          </dialog>
        </>
      )}
    </section>
  );
}

export function OnlineActivityDialog({ summary }: { summary: OnlineSummary | undefined }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const title = useId();
  const [opened, setOpened] = useState(false);
  const counts = summary?.activity;
  return (
    <>
      <button
        type="button"
        className="secondary game-online-count"
        aria-haspopup="dialog"
        ref={trigger}
        onClick={() => {
          setOpened(true);
          dialog.current?.showModal();
        }}
      >
        {summary ? summary.count.toLocaleString() + " online" : "Activity"}
      </button>
      <dialog
        ref={dialog}
        className="online-activity"
        aria-labelledby={title}
        onClose={(event) => {
          if (event.target !== event.currentTarget) return;
          setOpened(false);
          trigger.current?.focus();
        }}
      >
        {opened && (
          <>
            <header>
              <h2 id={title}>Online activity</h2>
              <button
                type="button"
                className="secondary online-activity-close"
                aria-label="Close online activity"
                onClick={() => dialog.current?.close()}
              >
                ×
              </button>
            </header>
            <ActivityHero summary={summary} />
            <ActivityBreakdown counts={counts} />
            {counts && (
              <p className="online-match-totals">
                <strong>
                  {(counts.groupMatches + counts.soloMatches).toLocaleString()} active games
                </strong>
                <span>
                  {counts.groupMatches.toLocaleString()} group ·{" "}
                  {counts.soloMatches.toLocaleString()} solo
                </span>
              </p>
            )}
            <PublicGames counts={counts} />
            <GameplayStats />
          </>
        )}
      </dialog>
    </>
  );
}

function ActivityBreakdown({ counts }: { counts: OnlineSummary["activity"] | undefined }) {
  if (!counts) return <p role="status">Live counts aren’t available yet.</p>;
  return (
    <dl className="online-activity-stats">
      <div>
        <dt>In lobbies</dt>
        <dd>{counts.lobbies.toLocaleString()}</dd>
      </div>
      <div>
        <dt>In games</dt>
        <dd>{counts.games.toLocaleString()}</dd>
      </div>
      <div>
        <dt>Browsing</dt>
        <dd>{counts.browsing.toLocaleString()}</dd>
      </div>
    </dl>
  );
}

function ActivityHero({ summary }: { summary: OnlineSummary | undefined }) {
  const count = summary?.count ?? 0;
  const regions = summary?.activity.countries ?? [];
  return (
    <div className="online-activity-hero" data-crowd={regions.length === 0 && count > 0}>
      <OnlineActivityGlobe regions={regions} online={count} />
      {regions.length === 0 && count > 0 && <OnlineCrowd count={count} />}
      {summary && (
        <p>
          <strong>{count.toLocaleString()}</strong> online
        </p>
      )}
    </div>
  );
}
