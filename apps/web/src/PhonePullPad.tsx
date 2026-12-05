/** A paired controller loads a shot with a swipe instead of a slider. */
import { useRef, useState } from "react";

interface Props {
  pull: number;
  onPull: (value: number) => void;
}

export function PhonePullPad({ pull, onPull }: Props): React.JSX.Element {
  const active = useRef<{ id: number; y: number; pull: number }>(null);
  const [holding, setHolding] = useState(false);
  const adjust = (value: number): void => {
    onPull(Math.max(0, Math.min(100, value)));
  };
  return (
    <div
      role="group"
      tabIndex={0}
      className="phone-pull-pad"
      data-loading={holding ? "true" : undefined}
      aria-label={`Pull distance ${Math.round(pull).toString()} percent. Drag to load or use up and down arrows.`}
      onPointerDown={(event) => {
        if (!event.isPrimary || event.button !== 0) return;
        active.current = { id: event.pointerId, y: event.clientY, pull };
        setHolding(true);
        event.currentTarget.setPointerCapture(event.pointerId);
        event.preventDefault();
      }}
      onPointerMove={(event) => {
        const start = active.current;
        if (start?.id === event.pointerId) {
          adjust(start.pull + (event.clientY - start.y) * 0.65);
        }
      }}
      onPointerCancel={() => {
        if (active.current) adjust(active.current.pull);
      }}
      onLostPointerCapture={() => {
        active.current = null;
        setHolding(false);
      }}
      onKeyDown={(event) => {
        if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
        event.preventDefault();
        adjust(pull + (event.key === "ArrowUp" ? 2 : -2));
      }}
    >
      <strong>{Math.round(pull)}% pull</strong>
      <small>{holding ? "Release to lock" : "Drag down to pull back"}</small>
    </div>
  );
}
