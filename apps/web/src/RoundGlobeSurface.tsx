/** The globe canvas expands on a tap, but drag and pinch remain orbit controls. */
import { useRef, type PointerEvent, type ReactNode, type RefObject } from "react";
import { RoundExpandButton } from "./roundViewFullscreen";

interface Props {
  canvas: RefObject<HTMLCanvasElement | null>;
  fallback: boolean;
  full: boolean;
  viewportClass: string;
  toggle: () => void;
  children?: ReactNode;
}

export function RoundGlobeSurface({
  canvas,
  fallback,
  full,
  viewportClass,
  toggle,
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
      {children}
    </div>
  );
}
