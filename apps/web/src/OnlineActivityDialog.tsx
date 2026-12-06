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
  telemetryOptedIn,
} from "./telemetryConsent";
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
    <div className="online-activity-country">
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
      <button
        type="button"
        className="secondary"
        disabled={choice === selected}
        onClick={() => {
          setActivityCountry(choice);
        }}
      >
        {choice ? "Share country" : "Stop sharing"}
      </button>
    </div>
  );
}

export function OnlineActivityDialog({ summary }: { summary: OnlineSummary | undefined }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const title = useId();
  const [opened, setOpened] = useState(false);
  const optedIn = useSyncExternalStore(subscribeTelemetryConsent, telemetryOptedIn);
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
                className="secondary"
                aria-label="Close online activity"
                onClick={() => dialog.current?.close()}
              >
                ×
              </button>
            </header>
            {counts ? (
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
            ) : (
              <p role="status">Live counts aren’t available yet.</p>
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
            <section>
              <h3>Countries</h3>
              {counts?.countries.length ? (
                <ul className="online-activity-list">
                  {counts.countries.map(({ country, count }) => (
                    <li key={country}>
                      <span>{labels.of(country)}</span>
                      <span>{count.toLocaleString()}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p>No country has enough opt-in reports to show yet.</p>
              )}
              <details>
                <summary>Share a country</summary>
                <p>
                  Sends only the country you choose to the public presence channel. GPS is never
                  used. A country appears here once five browsers have shared it.
                </p>
                <CountryChoice />
              </details>
            </section>
            <section>
              <h3>Gameplay statistics</h3>
              <label className="online-activity-opt-in">
                <input
                  type="checkbox"
                  checked={optedIn}
                  onChange={(event) => {
                    setTelemetryConsent(event.currentTarget.checked);
                  }}
                />
                Contribute anonymous gameplay counts
              </label>
              <p>
                Shares only predefined screen, round, and error categories. No names, room codes,
                location, or error text.
              </p>
              <a href={base + "telemetry"}>Open public telemetry</a>
            </section>
          </>
        )}
      </dialog>
    </>
  );
}
