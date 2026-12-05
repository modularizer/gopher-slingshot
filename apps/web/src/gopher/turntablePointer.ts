/** Pointer capture keeps a turntable drag coherent even if a finger leaves the glass. */
import { dragStops, wrapStop } from "./turntableMotion";
import { wheelFactor } from "./turntableView";

interface PointerActions {
  angle(): number;
  preview(position: number): void;
  select(index: number): void;
  tap(x: number, y: number): void;
  cancel(): void;
  /** Scale the picture by `factor` around a client-space point. */
  zoom(x: number, y: number, factor: number): void;
  /** Slide the picture by a client-space pixel delta. */
  pan(dx: number, dy: number): void;
  reset(): void;
}

interface Drag {
  id: number;
  x: number;
  y: number;
  start: number;
  moving: boolean;
  mode: "rotate" | "pan";
}

interface Pinch {
  distance: number;
  x: number;
  y: number;
}

function pinchOf(points: Map<number, { x: number; y: number }>): Pinch | undefined {
  const [a, b] = [...points.values()];
  if (!a || !b) return undefined;
  return {
    distance: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2,
  };
}

export function connectTurntablePointer(
  canvas: HTMLCanvasElement,
  count: number,
  actions: PointerActions,
): () => void {
  let drag: Drag | undefined;
  let pinch: Pinch | undefined;
  const points = new Map<number, { x: number; y: number }>();

  function down(event: PointerEvent): void {
    if (points.size >= 2 || (event.pointerType === "mouse" && event.button > 2)) return;
    canvas.focus({ preventScroll: true });
    canvas.setPointerCapture(event.pointerId);
    points.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (points.size === 2) {
      // A second finger turns the gesture into pinch-zoom plus two-finger pan.
      if (drag?.mode === "rotate" && drag.moving) actions.cancel();
      drag = undefined;
      canvas.classList.remove("turntable-grabbed");
      pinch = pinchOf(points);
      return;
    }
    drag = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      start: actions.angle(),
      moving: false,
      mode: event.button === 0 && !event.shiftKey ? "rotate" : "pan",
    };
  }

  function movePinch(): void {
    const next = pinchOf(points);
    if (!pinch || !next) return;
    actions.zoom(next.x, next.y, next.distance / pinch.distance);
    actions.pan(next.x - pinch.x, next.y - pinch.y);
    pinch = next;
  }

  function move(event: PointerEvent): void {
    const point = points.get(event.pointerId);
    if (point) {
      point.x = event.clientX;
      point.y = event.clientY;
    }
    if (pinch) {
      movePinch();
      return;
    }
    if (!drag || drag.id !== event.pointerId) return;
    const distance = event.clientX - drag.x;
    if (!drag.moving && Math.hypot(distance, event.clientY - drag.y) < 5) return;
    drag.moving = true;
    canvas.classList.add("turntable-grabbed");
    if (drag.mode === "pan") {
      actions.pan(event.clientX - drag.x, event.clientY - drag.y);
      drag.x = event.clientX;
      drag.y = event.clientY;
      return;
    }
    actions.preview(dragStops(drag.start, distance, canvas.clientWidth));
  }

  function release(pointer: number): void {
    points.delete(pointer);
    if (points.size < 2) pinch = undefined;
    if (canvas.hasPointerCapture(pointer)) canvas.releasePointerCapture(pointer);
  }

  function clear(pointer: number): void {
    drag = undefined;
    canvas.classList.remove("turntable-grabbed");
    release(pointer);
  }

  function up(event: PointerEvent): void {
    if (!points.has(event.pointerId)) return;
    if (!drag || drag.id !== event.pointerId) {
      release(event.pointerId);
      return;
    }
    const { moving, start, x, mode } = drag;
    clear(event.pointerId);
    if (mode === "pan") return;
    if (moving)
      actions.select(
        wrapStop(Math.round(dragStops(start, event.clientX - x, canvas.clientWidth)), count),
      );
    else actions.tap(event.clientX, event.clientY);
  }

  function cancel(event: PointerEvent): void {
    if (!points.has(event.pointerId)) return;
    if (drag?.id !== event.pointerId) {
      release(event.pointerId);
      return;
    }
    const rotating = drag.mode === "rotate";
    clear(event.pointerId);
    if (rotating) actions.cancel();
  }

  function wheel(event: WheelEvent): void {
    event.preventDefault();
    actions.zoom(event.clientX, event.clientY, wheelFactor(event.deltaY, event.deltaMode));
  }

  function suppressMenu(event: Event): void {
    event.preventDefault();
  }

  function doubleClick(): void {
    actions.reset();
  }

  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", cancel);
  canvas.addEventListener("lostpointercapture", cancel);
  canvas.addEventListener("wheel", wheel, { passive: false });
  canvas.addEventListener("contextmenu", suppressMenu);
  canvas.addEventListener("dblclick", doubleClick);
  return () => {
    for (const id of [...points.keys()]) clear(id);
    canvas.removeEventListener("pointerdown", down);
    canvas.removeEventListener("pointermove", move);
    canvas.removeEventListener("pointerup", up);
    canvas.removeEventListener("pointercancel", cancel);
    canvas.removeEventListener("lostpointercapture", cancel);
    canvas.removeEventListener("wheel", wheel);
    canvas.removeEventListener("contextmenu", suppressMenu);
    canvas.removeEventListener("dblclick", doubleClick);
  };
}
