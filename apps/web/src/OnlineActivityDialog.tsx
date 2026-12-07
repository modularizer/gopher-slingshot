/** An aggregate activity panel: no private-room directory or player identities. */
import { useId, useMemo, useRef, useState, useSyncExternalStore } from "react";
import {
  activityCountry,
  countries,
  setActivityCountry,
  subscribeActivityCountry,
} from "./activityCountry";
import type { OnlineSummary } from "./onlinePresence";
import {
  setTelemetryConsent,
  subscribeTelemetryConsent,
  telemetryEnabled,
} from "./telemetryConsent";
import { OnlineActivityGlobe } from "./OnlineActivityGlobe";
import { PrivateHistorySettings } from "./telemetry/PrivateHistorySettings";
import { OnlineCrowd } from "./OnlineCrowd";
import "./onlineActivity.css";

const labels = new Intl.DisplayNames(undefined, { type: "region", fallback: "code" });
const base = import.meta.env.BASE_URL;
const roomName = (path: string): string => path.split("/").at(-1) ?? "Public room";

function CountryChoice(): React.JSX.Element {
  const selected = useSyncExternalStore(subscribeActivityCountry, activityCountry);
  const [choice, setChoice] = useState(selected);
  const options = useMemo(
    () =>
      [...countries]
        .map((code) => ({ code, label: labels.of(code) ?? code }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    [],
  );
  return (
    <form
      className="online-activity-country"
      onSubmit={(event) => {
        event.preventDefault();
        setActivityCountry(choice);
      }}
    >
      <label>
        Your country (optional)
        <select
          value={choice}
          onChange={(event) => {
            setChoice(event.currentTarget.value);
          }}
        >
          <option value="">Don’t share</option>
          {options.map(({ code, label }) => (
            <option key={code} value={code}>
              {label}
            </option>
          ))}
        </select>
      </label>
      {choice !== selected && (
        <button type="submit" className="secondary">
          {choice ? "Share" : "Stop sharing"}
        </button>
      )}
    </form>
  );
}

export function OnlineActivityDialog({ summary }: { summary: OnlineSummary | undefined }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const title = useId();
  const [opened, setOpened] = useState(false);
  const reporting = useSyncExternalStore(subscribeTelemetryConsent, telemetryEnabled);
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
        onClose={() => {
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
            <section>
              <h3>Public waiting rooms</h3>
              {counts?.rooms.length ? (
                <ul className="online-activity-list">
                  {counts.rooms.map(({ path, count }) => (
                    <li key={path}>
                      <a href={base + path}>
                        {roomName(path)} <small>{path.split("/").slice(0, 2).join(" / ")}</small>
                      </a>
                      <span>{count.toLocaleString()} waiting</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p>No occupied public rooms reported.</p>
              )}
              <a href={base + "public"}>Browse public rooms</a>
            </section>
            <section aria-label="Country sharing">
              <CountryChoice />
              <p>No GPS. The map only shows countries shared by 5 or more people.</p>
            </section>
            <section>
              <h3>Gameplay statistics</h3>
              <label className="online-activity-reporting">
                <input
                  type="checkbox"
                  checked={reporting}
                  onChange={(event) => {
                    setTelemetryConsent(event.currentTarget.checked);
                  }}
                />
                Share anonymous gameplay counts
              </label>
              <p>
                Screen, round, character, feature, and error counts. No names, rooms, locations, or
                error text.
              </p>
              <a href={base + "telemetry"}>Open public telemetry</a>
            </section>
            <PrivateHistorySettings reporting={reporting} />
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
