/** Small, opt-in aiming aid; downloading the globe never delays the first shot. */
import { useCallback, useState, type ComponentType } from "react";
import type { Place } from "./locations";

type StudyGlobe = ComponentType<{
  origin: Place;
  target: Place;
  allowReveal: boolean;
  onClose: () => void;
}>;
type Panel =
  { phase: "closed" | "loading" | "unavailable" } | { phase: "open"; Dialog: StudyGlobe };

export function AimGlobeControl({
  origin,
  target,
  allowReveal,
}: {
  origin: Place;
  target: Place;
  allowReveal: boolean;
}): React.JSX.Element {
  const [panel, setPanel] = useState<Panel>({ phase: "closed" });
  const close = useCallback(() => {
    setPanel({ phase: "closed" });
  }, []);
  function show(): void {
    if (panel.phase === "loading" || panel.phase === "open") return;
    setPanel({ phase: "loading" });
    void import("./AimGlobeDialog")
      .then(({ default: Dialog }) => {
        setPanel({ phase: "open", Dialog });
      })
      .catch(() => {
        setPanel({ phase: "unavailable" });
      });
  }

  return (
    <>
      <button
        type="button"
        className="aim-globe-toggle"
        aria-label="Open aiming globe"
        aria-haspopup="dialog"
        aria-expanded={panel.phase === "open"}
        aria-busy={panel.phase === "loading"}
        title="Aiming globe"
        onClick={show}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.55"
        >
          <circle cx="12" cy="12" r="9" />
          <ellipse cx="12" cy="12" rx="4" ry="9" />
          <path d="M3 12h18M5.3 6.3a14 14 0 0 0 13.4 0m-13.4 11.4a14 14 0 0 1 13.4 0" />
        </svg>
      </button>
      {panel.phase === "open" && (
        <panel.Dialog origin={origin} target={target} allowReveal={allowReveal} onClose={close} />
      )}
      {panel.phase === "loading" && (
        <span className="aim-globe-wait" role="status">
          Opening globe…
        </span>
      )}
      {panel.phase === "unavailable" && (
        <span className="aim-globe-wait" role="status">
          Globe unavailable. Tap to retry.
        </span>
      )}
    </>
  );
}
