/** Keep the current aim at handoff; a deliberate device turn then takes over. */
import type { OrientationReading } from "./controls";

const movement = 3;

export function aimMotionHandoff() {
  let first: OrientationReading | undefined;
  let moved = false;
  return (reading: OrientationReading): boolean => {
    if (moved) return true;
    first ??= reading;
    const heading = Math.abs(((reading.heading - first.heading + 540) % 360) - 180);
    const pitch = Math.abs(reading.elevation - first.elevation);
    moved = Math.max(heading, pitch) >= movement;
    return moved;
  };
}
