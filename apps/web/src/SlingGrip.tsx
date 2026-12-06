/** A wordless handle on the sling pouch; its parent owns pointer and keyboard input. */
import "./slingGrip.css";

export function SlingGrip({
  digging,
  holding,
  unloaded,
}: {
  digging: boolean;
  holding: boolean;
  unloaded: boolean;
}) {
  const showDirection = unloaded && !holding;
  return (
    <span
      data-sling-grip=""
      data-digging={digging}
      data-holding={holding}
      data-direction-hint={showDirection}
      aria-hidden="true"
    >
      <svg viewBox="0 0 36 30" fill="none">
        <rect className="sling-grip-tab" x="2" y="1" width="32" height="26" rx="8" />
        {showDirection ? (
          <path
            className="sling-grip-arrow"
            d="M18 6v14m-6-6 6 6 6-6"
            transform={digging ? "rotate(180 18 13)" : undefined}
          />
        ) : (
          <path className="sling-grip-ridges" d="M12 10v8m6-8v8m6-8v8" />
        )}
      </svg>
    </span>
  );
}
