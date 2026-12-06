/** Prefer true-north events, and accept Apple's compass when the absolute event is silent. */
import { readOrientation, type OrientationReading } from "./controls";

const events = ["deviceorientationabsolute", "deviceorientation"] as const;
export const motionSilenceMs = 6500;
export const noMotionYet = "Manual aiming is always available.";
export const motionInterrupted = "Phone motion paused. Drag to aim, or resume phone aiming.";

export function trustedOrientation(
  event: DeviceOrientationEvent,
  hasAbsolute: boolean,
): OrientationReading | null {
  const compass = Reflect.get(event, "webkitCompassHeading") as unknown;
  const north = typeof compass === "number" && Number.isFinite(compass) && compass >= 0;
  if (hasAbsolute && !event.absolute && !north && event.type !== events[0]) return null;
  return readOrientation(event);
}

export function listenPhoneMotion(
  read: (event: DeviceOrientationEvent, value: OrientationReading) => void,
): () => void {
  const hasAbsolute = "ondeviceorientationabsolute" in window;
  const handle = (event: DeviceOrientationEvent): void => {
    const value = trustedOrientation(event, hasAbsolute);
    if (value) read(event, value);
  };
  for (const type of events) window.addEventListener(type, handle);
  return () => {
    for (const type of events) window.removeEventListener(type, handle);
  };
}

/** Renew the listener on foreground entry and once per interruption, without prompting. */
export function watchPhoneMotion(
  last: () => number | undefined,
  reconnect: () => void,
  pause: () => void,
): () => void {
  let visibleSince = performance.now();
  let reported = -1;
  let lastResume = -Infinity;
  const resume = (): void => {
    if (document.hidden) return;
    const now = performance.now();
    // visibilitychange, pageshow and focus can all describe the same resume.
    if (now - lastResume < 150) return;
    lastResume = visibleSince = now;
    reconnect();
  };
  document.addEventListener("visibilitychange", resume);
  window.addEventListener("pageshow", resume);
  window.addEventListener("focus", resume);
  const timer = window.setInterval(() => {
    if (document.hidden) return;
    const since = Math.max(visibleSince, last() ?? visibleSince);
    if (reported === since || performance.now() - since < motionSilenceMs) return;
    reported = since;
    reconnect();
    pause();
  }, 500);
  return () => {
    window.clearInterval(timer);
    document.removeEventListener("visibilitychange", resume);
    window.removeEventListener("pageshow", resume);
    window.removeEventListener("focus", resume);
  };
}
