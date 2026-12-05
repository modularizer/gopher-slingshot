/** The lesson on a short lesson on launch heading versus map direction. */
import { useId } from "react";
import "./compassExplainer.css";

/** Flat-top globe: a start point, the curved real path, and the straight line a map would draw. */
function Diagram(): React.JSX.Element {
  return (
    <svg
      className="compass-explainer-diagram"
      viewBox="0 0 320 220"
      role="img"
      aria-label="A globe with the curved path a long shot takes and the straight line to the same landing"
    >
      <defs>
        <radialGradient id="explainer-ball" cx="35%" cy="30%" r="80%">
          <stop offset="0" stopColor="#3b7d67" />
          <stop offset="1" stopColor="#10291f" />
        </radialGradient>
      </defs>
      <circle cx="160" cy="112" r="96" fill="url(#explainer-ball)" stroke="#d9e8c4" />
      <ellipse cx="160" cy="112" rx="96" ry="28" fill="none" stroke="#d9e8c466" />
      <ellipse cx="160" cy="112" rx="96" ry="62" fill="none" stroke="#d9e8c444" />
      <ellipse cx="160" cy="112" rx="34" ry="96" fill="none" stroke="#d9e8c444" />
      <path d="M92 66 Q176 70 204 158" fill="none" stroke="#ffd36c" strokeWidth="4" />
      <line
        x1="92"
        y1="66"
        x2="204"
        y2="158"
        stroke="#7fe3ff"
        strokeWidth="3"
        strokeDasharray="7 5"
      />
      <line x1="92" y1="66" x2="150" y2="68" stroke="#ffd36c" strokeWidth="2" />
      <circle cx="92" cy="66" r="6" fill="#fff6d8" />
      <circle cx="204" cy="158" r="6" fill="#ff7a6b" />
      <text x="62" y="52" fill="#fff6d8" fontSize="13">
        Launch
      </text>
      <text x="208" y="176" fill="#ff7a6b" fontSize="13">
        Lands
      </text>
      <text x="170" y="62" fill="#ffd36c" fontSize="12">
        launch heading
      </text>
      <text x="152" y="130" fill="#7fe3ff" fontSize="12">
        map direction
      </text>
    </svg>
  );
}

/** The lesson dialog; the compass menu owns the ref and opens it from its "What do the needles mean?" entry. */
export function CompassExplainer({
  dialog,
}: {
  dialog: React.RefObject<HTMLDialogElement | null>;
}): React.JSX.Element {
  const title = useId();
  return (
    <dialog className="compass-explainer" ref={dialog} aria-labelledby={title}>
      <h3 id={title}>Two needles, two directions</h3>
      <Diagram />
      <dl>
        <dt className="launch">Launch heading (gold)</dt>
        <dd>
          The way the gopher points when it leaves the slingshot. This is what you aim with when you
          drag the scenery.
        </dd>
        <dt className="map">Map direction (blue)</dt>
        <dd>
          The straight line from where you launch to where the shot lands, as you would draw it on a
          flat map.
        </dd>
      </dl>
      <p>
        Earth is a ball, and a path that goes straight ahead on a ball doesn&apos;t keep to one
        compass line. Launch due east from New York and you curve steadily south of east. On a short
        shot the needles agree. On a long shot they spread apart, and the blue one tells you where
        you will really land. As you pull back, the blue needle moves with the distance.
      </p>
      <button type="button" autoFocus onClick={() => dialog.current?.close()}>
        Got it
      </button>
    </dialog>
  );
}
