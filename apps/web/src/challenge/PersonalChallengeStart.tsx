/** A location challenge keeps the visitor's coordinates local and offers a public fallback. */
import { useEffect, useRef, useState } from "react";
import { readDeviceOrigin } from "../deviceOrigin";
import type { Place } from "../locations";

export function PersonalChallengeStart({
  fallback,
  start,
}: {
  fallback: Place;
  start: (place: Place) => void;
}): React.JSX.Element {
  const pending = useRef<AbortController | null>(null);
  const [waiting, setWaiting] = useState(false);
  const [error, setError] = useState("");
  useEffect(
    () => () => {
      pending.current?.abort();
    },
    [],
  );
  async function locate(): Promise<void> {
    if (pending.current) return;
    const request = new AbortController();
    pending.current = request;
    setWaiting(true);
    setError("");
    try {
      const { place } = await readDeviceOrigin({ signal: request.signal, cancellable: true });
      if (!request.signal.aborted) start(place);
    } catch {
      if (!request.signal.aborted)
        setError("Couldn’t find your location. Try again or use the public starting point.");
    } finally {
      if (pending.current === request) pending.current = null;
      if (!request.signal.aborted) setWaiting(false);
    }
  }
  return (
    <>
      <p>
        Play from where you are. Your location is used to score the shot on this device and stays
        out of the link.
      </p>
      <div className="challenge-start-actions">
        <button
          type="button"
          disabled={waiting}
          onClick={() => {
            void locate();
          }}
        >
          {waiting ? "Finding your location…" : "Use my location"}
        </button>
        <button
          type="button"
          className="secondary"
          onClick={() => {
            pending.current?.abort();
            start(fallback);
          }}
        >
          Start from {fallback.name} instead
        </button>
      </div>
      {error && <p role="status">{error}</p>}
    </>
  );
}
