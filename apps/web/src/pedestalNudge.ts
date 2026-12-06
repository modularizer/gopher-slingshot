/**
 * Drag the compass pedestal round its axis to nudge the heading by a few degrees. The turn is
 * only previewed until the player confirms it; confirming folds it into the saved correction.
 */
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { angleDifference } from "./aimCalibrationFit";
import { compassRing } from "./manualOrbitGesture";

/** Furthest a nudge may move the heading: it is a trim, not a recalibration. */
export const maxNudgeDegrees = 15;

interface Grab {
  pointer: number;
  /** Pointer angle around the pedestal when the previous move arrived, degrees. */
  angle: number;
  centreX: number;
  centreY: number;
  squash: number;
}

/** Whether a surface point is on the pedestal: inside the rim ellipse, which is flattened in view. */
export function onPedestal(
  surface: HTMLElement,
  clientX: number,
  clientY: number,
): Grab | undefined {
  const ring = compassRing(surface);
  if (!ring) return undefined;
  const box = surface.getBoundingClientRect();
  const centreX = box.left + ring.x * box.width;
  const centreY = box.top + ring.y * box.height;
  const reach = ring.radius * box.width;
  const squash = 0.55;
  const dx = clientX - centreX;
  const dy = (clientY - centreY) / squash;
  if (Math.hypot(dx, dy) > reach * 1.05 || Math.hypot(dx, dy) < reach * 0.2) return undefined;
  return { pointer: -1, angle: (Math.atan2(dx, -dy) * 180) / Math.PI, centreX, centreY, squash };
}

function pointerAngle(grab: Grab, event: PointerEvent<HTMLElement>): number {
  const dx = event.clientX - grab.centreX;
  const dy = (event.clientY - grab.centreY) / grab.squash;
  return (Math.atan2(dx, -dy) * 180) / Math.PI;
}

/** Pending clockwise nudge in degrees and the pointer handlers that grow it. */
export function usePedestalNudge(enabled: boolean) {
  const [pending, setPending] = useState(0);
  const [armed, arm] = useState(false);
  const grab = useRef<Grab | undefined>(undefined);
  const total = useRef(0);
  function set(value: number): void {
    total.current = value;
    setPending(value);
  }
  useEffect(() => {
    if (enabled) return;
    arm(false);
    grab.current = undefined;
    total.current = 0;
    setPending(0);
  }, [enabled]);
  const adjusting = enabled && armed;
  return {
    pending: adjusting ? pending : 0,
    adjusting,
    begin: enabled
      ? () => {
          arm(true);
        }
      : undefined,
    clear: () => {
      arm(false);
      grab.current = undefined;
      set(0);
    },
    /** Returns true when the press landed on the pedestal and the scene should not also act. */
    start(event: PointerEvent<HTMLElement>): boolean {
      if (!adjusting || !event.isPrimary || event.button !== 0 || grab.current) return false;
      if (event.target instanceof Element && event.target.closest("button")) return false;
      const hit = onPedestal(event.currentTarget, event.clientX, event.clientY);
      if (!hit) return false;
      grab.current = { ...hit, pointer: event.pointerId };
      event.currentTarget.setPointerCapture(event.pointerId);
      return true;
    },
    move(event: PointerEvent<HTMLElement>): boolean {
      const held = grab.current;
      if (!held || held.pointer !== event.pointerId) return false;
      const angle = pointerAngle(held, event);
      const step = angleDifference(angle, held.angle);
      held.angle = angle;
      set(Math.max(-maxNudgeDegrees, Math.min(maxNudgeDegrees, total.current + step)));
      return true;
    },
    end(event: PointerEvent<HTMLElement>): boolean {
      if (grab.current?.pointer !== event.pointerId) return false;
      grab.current = undefined;
      return true;
    },
  };
}
