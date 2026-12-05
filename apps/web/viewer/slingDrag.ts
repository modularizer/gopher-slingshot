/** Capture a pull only when the pointer grabs the 3D rider or saddle, not the orbit area. */
import { Raycaster, Sphere, Vector2, type Vector3, type PerspectiveCamera } from "three";

export interface SlingTargets {
  pouch: Vector3;
  rider: Vector3 | undefined;
}

interface PullHandlers {
  targets(): SlingTargets | undefined;
  begin(): void;
  draw(percent: number): void;
  finish(fire: boolean): void;
}

interface Pull {
  id: number;
  x: number;
  y: number;
  span: number;
  percent: number;
}

const deadZonePx = 8;

/** Convert travel within a grab (CSS pixels) to slider percent after a short tap dead zone. */
export function dragPower(deltaPx: number, spanPx: number): number {
  return Math.round(Math.max(0, Math.min(1, (deltaPx - deadZonePx) / spanPx)) * 100);
}

function hitTest(camera: PerspectiveCamera, canvas: HTMLCanvasElement, handlers: PullHandlers) {
  const cursor = new Vector2();
  const raycaster = new Raycaster();
  const sphere = new Sphere();
  return (event: PointerEvent): boolean => {
    const targets = handlers.targets();
    if (!targets) return false;
    const bounds = canvas.getBoundingClientRect();
    if (bounds.width <= 0 || bounds.height <= 0) return false;
    cursor.set(
      (2 * (event.clientX - bounds.left)) / bounds.width - 1,
      1 - (2 * (event.clientY - bounds.top)) / bounds.height,
    );
    camera.updateMatrixWorld();
    raycaster.setFromCamera(cursor, camera);
    const hits = (point: Vector3, y: number, radius: number): boolean => {
      sphere.center.copy(point);
      sphere.center.y += y;
      sphere.radius = radius + (event.pointerType === "touch" ? 0.09 : 0.035);
      return raycaster.ray.intersectsSphere(sphere);
    };
    if (hits(targets.pouch, 0.035, 0.29)) return true;
    const rider = targets.rider;
    return rider !== undefined && (hits(rider, 0.25, 0.28) || hits(rider, 0.65, 0.23));
  };
}

function claimable(event: PointerEvent): boolean {
  return (
    event.isPrimary &&
    event.button === 0 &&
    !event.shiftKey &&
    !event.altKey &&
    !event.ctrlKey &&
    !event.metaKey
  );
}

/** Attach capture-phase events so a sling grab and an orbit gesture never both start. */
export function enableSlingDrag(
  camera: PerspectiveCamera,
  canvas: HTMLCanvasElement,
  handlers: PullHandlers,
): () => void {
  const hits = hitTest(camera, canvas, handlers);
  let pull: Pull | undefined;

  function consume(event: PointerEvent): void {
    event.preventDefault();
    event.stopImmediatePropagation();
  }

  function down(event: PointerEvent): void {
    if (pull || !claimable(event) || !hits(event)) return;
    consume(event);
    pull = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      span: Math.max(82, Math.min(240, Math.min(canvas.clientWidth, canvas.clientHeight) * 0.43)),
      percent: 0,
    };
    canvas.focus({ preventScroll: true });
    canvas.setPointerCapture(event.pointerId);
    canvas.dataset.sling = "held";
    handlers.begin();
  }

  function sample(event: PointerEvent, current: Pull): void {
    const percent = dragPower(
      Math.hypot(event.clientX - current.x, event.clientY - current.y),
      current.span,
    );
    if (percent === current.percent) return;
    current.percent = percent;
    handlers.draw(percent);
  }

  function move(event: PointerEvent): void {
    if (!pull) {
      canvas.dataset.sling = event.buttons === 0 && hits(event) ? "hover" : "idle";
      return;
    }
    if (pull.id !== event.pointerId) return;
    consume(event);
    sample(event, pull);
  }

  function clear(fire: boolean): void {
    const current = pull;
    if (!current) return;
    pull = undefined;
    canvas.dataset.sling = "idle";
    if (canvas.hasPointerCapture(current.id)) canvas.releasePointerCapture(current.id);
    handlers.finish(fire);
  }

  function up(event: PointerEvent): void {
    if (!pull || pull.id !== event.pointerId) return;
    consume(event);
    sample(event, pull);
    clear(pull.percent > 0);
  }

  function cancelPointer(event: PointerEvent): void {
    if (pull?.id === event.pointerId) clear(false);
  }

  function key(event: KeyboardEvent): void {
    if (pull && event.key === "Escape") clear(false);
  }

  const blur = (): void => {
    clear(false);
  };
  canvas.addEventListener("pointerdown", down, true);
  canvas.addEventListener("pointermove", move, true);
  canvas.addEventListener("pointerup", up, true);
  canvas.addEventListener("pointercancel", cancelPointer, true);
  canvas.addEventListener("lostpointercapture", cancelPointer);
  canvas.addEventListener("keydown", key);
  window.addEventListener("blur", blur);
  return () => {
    clear(false);
    canvas.removeEventListener("pointerdown", down, true);
    canvas.removeEventListener("pointermove", move, true);
    canvas.removeEventListener("pointerup", up, true);
    canvas.removeEventListener("pointercancel", cancelPointer, true);
    canvas.removeEventListener("lostpointercapture", cancelPointer);
    canvas.removeEventListener("keydown", key);
    window.removeEventListener("blur", blur);
  };
}
