/** A wordless handle on the sling pouch; its parent owns pointer and keyboard input. */
import "./slingGrip.css";

export function SlingGrip({ digging, holding }: { digging: boolean; holding: boolean }) {
  return (
    <span data-sling-grip="" data-digging={digging} data-holding={holding} aria-hidden="true">
      <svg viewBox="0 0 36 30" fill="none">
        <rect className="sling-grip-tab" x="2" y="1" width="32" height="19" rx="7" />
        <path className="sling-grip-ridges" d="M12 8v5m6-5v5m6-5v5" />
        <path className="sling-grip-arrow" d="m13 23 5 4 5-4" />
      </svg>
    </span>
  );
}
