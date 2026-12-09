/** Landing-page launch slider with drag, click, and keyboard access to the same destination. */
import { useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { useRoomNavigation } from "./roomNavigation";
import "./swipeToPlay.css";

const slop = 7;
type SwipeDirection = "waiting" | "horizontal" | "cancelled";

export function chooseSwipeDirection(x: number, y: number): SwipeDirection {
  if (Math.max(Math.abs(x), Math.abs(y)) < slop) return "waiting";
  if (Math.abs(y) >= Math.abs(x) || x < 0) return "cancelled";
  return "horizontal";
}

export function isCompleteSwipe(offset: number, distance: number): boolean {
  return distance > 0 && offset >= Math.max(slop * 2, distance * 0.72);
}

function modifiedClick(
  event: Pick<PointerEvent, "ctrlKey" | "altKey" | "metaKey" | "shiftKey">,
): boolean {
  return event.ctrlKey || event.altKey || event.metaKey || event.shiftKey;
}

interface Drag {
  pointer: number;
  x: number;
  y: number;
  distance: number;
  direction: SwipeDirection;
}

export function SwipeToPlay({
  href,
  label = "Swipe to play. Start a new game",
  onActivate,
}: {
  href: string;
  label?: string | undefined;
  onActivate?: (() => void) | undefined;
}): React.JSX.Element {
  const navigate = useRoomNavigation();
  const drag = useRef<Drag | undefined>(undefined);
  const thumb = useRef<HTMLSpanElement>(null);
  const rail = useRef<HTMLSpanElement>(null);
  const skipClick = useRef(false);
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);

  function activate(): void {
    if (onActivate) onActivate();
    else navigate(href);
  }

  function start(event: PointerEvent<HTMLAnchorElement>): void {
    if (!event.isPrimary || event.button !== 0) return;
    skipClick.current = false;
    if (modifiedClick(event)) return;
    const distance = Math.max(
      0,
      (rail.current?.clientWidth ?? 0) - (thumb.current?.offsetWidth ?? 0),
    );
    drag.current = {
      pointer: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      distance,
      direction: "waiting",
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function readOffset(event: PointerEvent<HTMLAnchorElement>, counter: Drag): number {
    const dx = event.clientX - counter.x;
    if (counter.direction === "waiting") {
      counter.direction = chooseSwipeDirection(dx, event.clientY - counter.y);
    }
    return counter.direction === "horizontal" ? Math.min(counter.distance, Math.max(0, dx)) : 0;
  }

  function move(event: PointerEvent<HTMLAnchorElement>): void {
    const active = drag.current;
    if (!active || active.pointer !== event.pointerId) return;
    const offset = readOffset(event, active);
    if (active.direction !== "horizontal") return;
    setDragging(true);
    setOffset(offset);
  }

  function finish(event: PointerEvent<HTMLAnchorElement>, released: boolean): void {
    const active = drag.current;
    if (!active || active.pointer !== event.pointerId) return;
    drag.current = undefined;
    const offset = released ? readOffset(event, active) : 0;
    skipClick.current = !released || active.direction !== "waiting";
    setDragging(false);
    setOffset(0);
    if (released && isCompleteSwipe(offset, active.distance)) activate();
  }

  return (
    <a
      className="swipe-to-play"
      href={href}
      aria-label={label}
      style={{ "--swipe-x": `${offset.toString()}px` } as CSSProperties}
      data-dragging={dragging || undefined}
      draggable={false}
      onPointerDown={start}
      onPointerMove={move}
      onPointerUp={(event) => {
        finish(event, true);
      }}
      onPointerCancel={(event) => {
        finish(event, false);
      }}
      onLostPointerCapture={(event) => {
        finish(event, false);
      }}
      onClick={(event) => {
        if (event.detail > 0 && skipClick.current) {
          event.preventDefault();
          return;
        }
        if (event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)
          return;
        event.preventDefault();
        activate();
      }}
      onKeyDown={(event) => {
        if (event.key !== " " || event.repeat) return;
        event.preventDefault();
        activate();
      }}
    >
      <span aria-hidden="true" className="swipe-to-play-rail" ref={rail}>
        <span className="swipe-to-play-label">Swipe to play</span>
        <span className="swipe-to-play-track-end">
          <svg viewBox="0 0 24 24" focusable="false">
            <path d="m5 6 6 6-6 6m7-12 6 6-6 6" />
          </svg>
        </span>
        <span className="swipe-to-play-thumb" ref={thumb}>
          <svg viewBox="0 0 24 24" focusable="false">
            <path d="M5 12h13m-5-5 5 5-5 5" />
          </svg>
        </span>
      </span>
    </a>
  );
}
