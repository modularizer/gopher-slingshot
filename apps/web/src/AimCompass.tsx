/** Direct drag and keyboard aiming with no form controls. */
import { useRef } from "react";
import { wrapHeading } from "./controls";

interface Gesture {
  id: number;
  x: number;
  y: number;
  heading: number;
  elevation: number;
}

interface Props {
  heading: number;
  elevation: number;
  onAim: (heading: number, elevation: number) => void;
  onEnableMotion?: (() => void) | undefined;
  motionActive?: boolean;
  compactMotion?: boolean;
}

const steps: Record<string, readonly [number, number]> = {
  ArrowLeft: [-2, 0],
  ArrowRight: [2, 0],
  ArrowUp: [0, 3],
  ArrowDown: [0, -3],
};

export function AimCompass({
  heading,
  elevation,
  onAim,
  onEnableMotion,
  motionActive = false,
  compactMotion = false,
}: Props): React.JSX.Element {
  const gesture = useRef<Gesture>(null);
  const dragged = useRef(false);
  const change = (bearing: number, tilt: number): void => {
    onAim(wrapHeading(bearing), Math.max(-90, Math.min(90, tilt)));
  };

  const { Surface, ...surfaceProps } = onEnableMotion
    ? ({ Surface: "button", type: "button" } as const)
    : ({ Surface: "div", tabIndex: 0, role: "group" } as const);
  return (
    <Surface
      {...surfaceProps}
      className="round-aim-compass-control"
      aria-label={`Aim: ${elevation < 0 ? "through Earth" : "through the air"}. Drag or use arrow keys.${onEnableMotion ? " Tap to enable phone aiming." : ""}`}
      title={onEnableMotion ? "Drag to aim. Tap for phone aiming." : "Drag to aim."}
      data-motion={motionActive ? "on" : undefined}
      data-compact-motion={compactMotion}
      onClick={(event) => {
        if (event.detail === 0 || !dragged.current) onEnableMotion?.();
      }}
      onPointerDown={(event) => {
        if (event.button !== 0 || !event.isPrimary) return;
        dragged.current = false;
        gesture.current = {
          id: event.pointerId,
          x: event.clientX,
          y: event.clientY,
          heading,
          elevation,
        };
        event.currentTarget.setPointerCapture(event.pointerId);
        event.preventDefault();
      }}
      onPointerMove={(event) => {
        const drag = gesture.current;
        if (drag?.id !== event.pointerId) return;
        const x = event.clientX - drag.x;
        const y = event.clientY - drag.y;
        if (!dragged.current && Math.hypot(x, y) < 5) return;
        dragged.current = true;
        change(drag.heading + x * 1.25, drag.elevation - y * 0.85);
      }}
      onLostPointerCapture={() => {
        gesture.current = null;
      }}
      onKeyDown={(event) => {
        const step = steps[event.key];
        if (!step) return;
        event.preventDefault();
        const speed = event.shiftKey ? 5 : 1;
        change(heading + step[0] * speed, elevation + step[1] * speed);
      }}
    >
      <AimControlArt compactMotion={compactMotion} digging={elevation < 0} />
    </Surface>
  );
}

function AimControlArt({
  compactMotion,
  digging,
}: {
  compactMotion: boolean;
  digging: boolean;
}): React.JSX.Element {
  if (compactMotion) {
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
      >
        <rect x="8" y="3" width="8" height="18" rx="2" />
        <path d="M11 17h2M4 7l-2 4 2 4m16-8 2 4-2 4" />
      </svg>
    );
  }
  return (
    <>
      <span className="round-aim-compass" aria-hidden="true">
        ◎
      </span>
      <span>
        <strong>Aim</strong>
        <small>{digging ? "Through Earth" : "Through the air"}</small>
      </span>
    </>
  );
}
