/** A tiny Shotbook vending machine with exactly three very literal points. */
import { lazy, Suspense, useCallback, useId, useRef, useState } from "react";
import { playCue } from "../audio/gameAudio";
import "./freePointsPrank.css";

const FreePointsScene = lazy(() => import("./FreePointsScene"));

function PrankReveal({ id, close }: { id: string; close: () => void }) {
  const [dispensed, setDispensed] = useState(false);
  const complete = useCallback(() => {
    setDispensed(true);
  }, []);

  return (
    <div className="free-points-reveal" id={id}>
      <button
        type="button"
        className="free-points-close"
        aria-label="Close free points prank"
        onClick={close}
      >
        ×
      </button>
      <Suspense fallback={<span className="free-points-scene" />}>
        <FreePointsScene complete={complete} />
      </Suspense>
      <p className="free-points-receipt" role="status">
        {dispensed ? (
          <>
            <strong>Three points. Technically.</strong>
            <small>Traffic cones. Your score is unchanged.</small>
          </>
        ) : (
          "Dispensing points…"
        )}
      </p>
    </div>
  );
}

/** A local, optional joke; mounting it cannot touch rankings or gameplay. */
export function FreePointsPrank() {
  const id = useId();
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  function close(): void {
    setOpen(false);
    trigger.current?.focus();
  }
  return (
    <div
      className="free-points-prank"
      onKeyDown={(event) => {
        if (!open || event.key !== "Escape") return;
        event.preventDefault();
        event.stopPropagation();
        close();
      }}
    >
      <button
        type="button"
        ref={trigger}
        className="free-points-trigger"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => {
          if (!open) playCue("shuffle_lever", { gain: 0.17 });
          setOpen(!open);
        }}
      >
        <svg viewBox="0 0 20 20" width="14" height="14" fill="none" aria-hidden="true">
          <path
            d="M3 6h14v2.5a1.5 1.5 0 0 0 0 3V14H3v-2.5a1.5 1.5 0 0 0 0-3Z"
            stroke="currentColor"
            strokeWidth="1.4"
          />
          <path
            d="M10 7.8v4.4m-2.2-2.2h4.4"
            stroke="currentColor"
            strokeWidth="1.25"
            strokeLinecap="round"
          />
        </svg>
        Get free points
      </button>
      {open && <PrankReveal id={id} close={close} />}
    </div>
  );
}
