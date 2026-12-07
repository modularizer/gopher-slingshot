/** Enrollment is a separate, informed choice; the existing gameplay switch still stops all history. */
import { useState, useSyncExternalStore } from "react";
import {
  hasHistoryEnrollment,
  historyEndpoint,
  rememberHistoryEnrollment,
  subscribeHistoryEnrollment,
  validateHistoryEnrollment,
} from "./privateHistory";

export function PrivateHistorySettings({
  reporting,
}: {
  reporting: boolean;
}): React.JSX.Element | null {
  const enrolled = useSyncExternalStore(subscribeHistoryEnrollment, hasHistoryEnrollment);
  const [key, setKey] = useState("");
  const [invalid, setInvalid] = useState(false);
  const [checking, setChecking] = useState(false);
  if (!historyEndpoint) return null;
  async function enable(): Promise<void> {
    setChecking(true);
    const accepted = (await validateHistoryEnrollment(key)) && rememberHistoryEnrollment(key);
    setInvalid(!accepted);
    if (accepted) setKey("");
    setChecking(false);
  }
  return (
    <section aria-label="Private playtest history">
      <h3>Private playtest history</h3>
      <p>
        For invited testers. Shares this browser’s play sessions and error codes with the collector
        operator, not the public dashboard. No names, room links, or GPS.
      </p>
      {!reporting && enrolled && <p>Paused because gameplay statistics are off.</p>}
      {enrolled ? (
        <button
          type="button"
          className="secondary"
          onClick={() => {
            rememberHistoryEnrollment("");
          }}
        >
          Stop private history
        </button>
      ) : (
        <>
          <label>
            Playtest key
            <input
              type="password"
              autoComplete="off"
              maxLength={128}
              value={key}
              onChange={(event) => {
                setKey(event.currentTarget.value);
              }}
            />
          </label>
          <button
            type="button"
            className="secondary"
            disabled={!key || !reporting || checking}
            onClick={() => {
              void enable();
            }}
          >
            Enable private history
          </button>
          {invalid && (
            <p role="status">
              The collector didn’t accept this key. Check it or ask the playtest organizer.
            </p>
          )}
        </>
      )}
    </section>
  );
}
