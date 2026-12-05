/** Pointer capture keeps a turntable drag coherent even if a finger leaves the glass. */
import { dragStops, wrapStop } from "./turntableMotion";

interface PointerActions {
  angle(): number;
  preview(position: number): void;
  select(index: number): void;
  tap(x: number, y: number): void;
  cancel(): void;
}

export function connectTurntablePointer(
  canvas: HTMLCanvasElement,
  count: number,
  actions: PointerActions,
): () => void {
  let drag: { id: number; x: number; y: number; start: number; moving: boolean } | undefined;

  function down(event: PointerEvent): void {
    if (drag || event.button !== 0 || !event.isPrimary) return;
    canvas.focus({ preventScroll: true });
    canvas.setPointerCapture(event.pointerId);
    drag = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      start: actions.angle(),
      moving: false,
    };
  }

  function move(event: PointerEvent): void {
    if (!drag || drag.id !== event.pointerId) return;
    const distance = event.clientX - drag.x;
    if (!drag.moving && Math.hypot(distance, event.clientY - drag.y) < 5) return;
    drag.moving = true;
    canvas.classList.add("turntable-grabbed");
    actions.preview(dragStops(drag.start, distance, canvas.clientWidth));
  }

  function clear(pointer: number): void {
    drag = undefined;
    canvas.classList.remove("turntable-grabbed");
    if (canvas.hasPointerCapture(pointer)) canvas.releasePointerCapture(pointer);
  }

  function up(event: PointerEvent): void {
    if (!drag || drag.id !== event.pointerId) return;
    const { moving, start, x } = drag;
    clear(event.pointerId);
    if (moving)
      actions.select(
        wrapStop(Math.round(dragStops(start, event.clientX - x, canvas.clientWidth)), count),
      );
    else actions.tap(event.clientX, event.clientY);
  }

  function cancel(event: PointerEvent): void {
    if (drag?.id !== event.pointerId) return;
    clear(event.pointerId);
    actions.cancel();
  }

  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", cancel);
  canvas.addEventListener("lostpointercapture", cancel);
  return () => {
    if (drag) clear(drag.id);
    canvas.removeEventListener("pointerdown", down);
    canvas.removeEventListener("pointermove", move);
    canvas.removeEventListener("pointerup", up);
    canvas.removeEventListener("pointercancel", cancel);
    canvas.removeEventListener("lostpointercapture", cancel);
  };
}
