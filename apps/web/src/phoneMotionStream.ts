/** Prefer true-north events, and accept Apple's compass when the absolute event is silent. */
import {
  phoneTopElevation,
  readOrientation,
  wrapHeading,
  type OrientationReading,
} from "./controls";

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

const relativePitchFreshMs = 350;
const compassFreshMs = 1200;

type TimedValue = { value: number; at: number };

function recent(sample: TimedValue | undefined, now: number, maxAge: number): number | undefined {
  return sample && now - sample.at <= maxAge ? sample.value : undefined;
}

/** Treat north and up/down independently: a missing compass must not suppress changing pitch. */
export function phoneMotionReader(hasAbsolute: boolean) {
  let compass: TimedValue | undefined;
  let pitch: TimedValue | undefined;
  let relativeOffset = 0;
  function headingFor(event: DeviceOrientationEvent, now: number): number | undefined {
    const trusted = trustedOrientation(event, hasAbsolute);
    if (trusted) compass = { value: trusted.heading, at: now };
    const north = recent(compass, now, compassFreshMs);
    const raw = trusted ?? readOrientation(event);
    if (!trusted && raw && north !== undefined) relativeOffset = north - raw.heading;
    return north ?? (raw ? wrapHeading(raw.heading + relativeOffset) : compass?.value);
  }

  return (event: DeviceOrientationEvent, now: number): OrientationReading | null => {
    const elevation = phoneTopElevation(event.beta);
    if (elevation === null) return null;
    if (event.type === events[1]) pitch = { value: elevation, at: now };
    const heading = headingFor(event, now);
    return heading === undefined
      ? null
      : { heading, elevation: recent(pitch, now, relativePitchFreshMs) ?? elevation };
  };
}

export function listenPhoneMotion(
  read: (event: DeviceOrientationEvent, value: OrientationReading) => void,
): () => void {
  const sample = phoneMotionReader("ondeviceorientationabsolute" in window);
  const handle = (event: DeviceOrientationEvent): void => {
    const value = sample(event, performance.now());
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
