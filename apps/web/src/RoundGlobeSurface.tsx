/** The globe canvas expands on a tap, but drag and pinch remain orbit controls. */
import { useRef, type PointerEvent, type ReactNode, type RefObject } from "react";
import { RoundExpandButton } from "./roundViewFullscreen";

interface Props {
  canvas: RefObject<HTMLCanvasElement | null>;
  fallback: boolean;
  full: boolean;
  viewportClass: string;
  toggle: () => void;
  findLanding?: (() => void) | undefined;
  children?: ReactNode;
}

export function RoundGlobeSurface({
  canvas,
  fallback,
  full,
  viewportClass,
  toggle,
  findLanding,
  children,
}: Props): React.JSX.Element {
  const tap = useRef<{ id: number; x: number; y: number } | undefined>(undefined);
  const clear = (): void => {
    tap.current = undefined;
  };
  function start(event: PointerEvent<HTMLCanvasElement>): void {
    tap.current =
      event.isPrimary && event.button === 0 && !full
        ? { id: event.pointerId, x: event.clientX, y: event.clientY }
        : undefined;
  }
  function move(event: PointerEvent<HTMLCanvasElement>): void {
    const origin = tap.current;
    if (origin && Math.hypot(event.clientX - origin.x, event.clientY - origin.y) > 7) clear();
  }
  function end(event: PointerEvent<HTMLCanvasElement>): void {
    move(event);
    const matches = tap.current?.id === event.pointerId;
    clear();
    if (matches) toggle();
  }
  return (
    <div
      className={`match-globe-viewport ${viewportClass}`}
      data-stage={fallback ? "fallback" : "globe"}
    >
      <canvas
        ref={canvas}
        aria-label="Draggable globe of this round's shots"
        onPointerDown={start}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={clear}
      />
      {!fallback && (
        <RoundExpandButton
          full={full}
          label={full ? "Exit globe full screen" : "Open globe full screen"}
          onClick={toggle}
        />
      )}
      {findLanding && (
        <button
          className="secondary find-gopher-button"
          type="button"
          onClick={findLanding}
          aria-label="Find my gopher"
          title="Find my gopher"
        >
          <svg
            viewBox="0 0 20 20"
            fill="none"
            aria-hidden="true"
            stroke="currentColor"
            strokeWidth="1.6"
          >
            <path d="M10 2.5v3m0 9v3m7.5-7.5h-3m-9 0h-3" />
            <circle cx="10" cy="10" r="4.5" />
            <circle cx="10" cy="10" r="1.3" fill="currentColor" stroke="none" />
          </svg>
          {full && <span>Find my gopher</span>}
        </button>
      )}
      {children}
    </div>
  );
}
