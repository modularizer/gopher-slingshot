/** Device-axis-aware browser orientation and manual reference-bearing correction. */
export interface OrientationReading {
  heading: number;
  elevation: number;
}
interface PermissionCapableOrientation {
  requestPermission?: () => Promise<"granted" | "denied">;
}
interface DeviceAngles {
  alpha: number | null;
  beta: number | null;
  gamma: number | null;
  webkitCompassHeading?: number | undefined;
}

export function wrapHeading(value: number): number {
  return ((value % 360) + 360) % 360;
}

/**
 * Whether phone aiming can work here. Browsers hide the motion API on plain-HTTP pages, so a
 * phone opened over `http://` reports no sensors even though it has them.
 */
export type MotionAccess = "ready" | "insecure" | "none";

export function motionAccess(): MotionAccess {
  if (typeof navigator === "undefined" || navigator.maxTouchPoints < 1) return "none";
  if (typeof DeviceOrientationEvent !== "undefined") return "ready";
  return typeof isSecureContext === "boolean" && !isSecureContext ? "insecure" : "none";
}

export const insecureMotionMessage =
  "Phone aiming needs HTTPS: your browser hides the motion sensors on plain HTTP pages.";

export async function requestOrientation(): Promise<boolean> {
  if (typeof DeviceOrientationEvent === "undefined") return false;
  const ctor = DeviceOrientationEvent as unknown as PermissionCapableOrientation;
  if (typeof ctor.requestPermission !== "function") return true;
  return (await ctor.requestPermission()) === "granted";
}

function radians(value: number): number {
  return (value * Math.PI) / 180;
}
function degrees(value: number): number {
  return (value * 180) / Math.PI;
}

function nominalHeading(event: DeviceAngles): number | null {
  const compass = event.webkitCompassHeading;
  if (compass !== undefined && Number.isFinite(compass) && compass >= 0) return compass;
  return event.alpha === null ? null : 360 - event.alpha;
}

function tilt(value: number | null): number {
  return radians(value !== null && Number.isFinite(value) ? value : 0);
}
export function projectOrientation(
  event: DeviceAngles,
  screenAngle: number,
): OrientationReading | null {
  const nominal = nominalHeading(event);
  if (
    nominal === null ||
    event.beta === null ||
    !Number.isFinite(nominal) ||
    !Number.isFinite(event.beta)
  ) {
    return null;
  }
  // Aim with the top edge of the visible screen. Apply the intrinsic Z-X'-Y'' device rotations.
  const screen = radians(Number.isFinite(screenAngle) ? screenAngle : 0);
  const beta = radians(event.beta);
  const gamma = tilt(event.gamma);
  const alpha = radians(-nominal);
  const x0 = Math.sin(screen) * Math.cos(gamma);
  const y0 = Math.cos(screen);
  const z0 = -Math.sin(screen) * Math.sin(gamma);
  const y1 = y0 * Math.cos(beta) - z0 * Math.sin(beta);
  const z1 = y0 * Math.sin(beta) + z0 * Math.cos(beta);
  const east = x0 * Math.cos(alpha) - y1 * Math.sin(alpha);
  const north = x0 * Math.sin(alpha) + y1 * Math.cos(alpha);
  const horizontal = Math.hypot(east, north);
  return {
    heading:
      horizontal < 1e-6
        ? wrapHeading(nominal + degrees(screen))
        : wrapHeading(degrees(Math.atan2(east, north))),
    elevation: degrees(Math.atan2(z1, horizontal)),
  };
}

/**
 * Where the rear camera looks, from the same angles as the top edge. The camera looks out of the
 * back of the phone (along the device's negative Z axis), so an upright phone looks level and a
 * flat, face-up phone looks straight down.
 */
export function projectCameraAxis(event: DeviceAngles): OrientationReading | null {
  const nominal = nominalHeading(event);
  if (nominal === null || event.beta === null || !Number.isFinite(nominal)) return null;
  if (!Number.isFinite(event.beta)) return null;
  const alpha = radians(-nominal);
  const beta = radians(event.beta);
  const gamma = tilt(event.gamma);
  const east = -(
    Math.cos(alpha) * Math.sin(gamma) +
    Math.sin(alpha) * Math.sin(beta) * Math.cos(gamma)
  );
  const north = -(
    Math.sin(alpha) * Math.sin(gamma) -
    Math.cos(alpha) * Math.sin(beta) * Math.cos(gamma)
  );
  const up = -(Math.cos(beta) * Math.cos(gamma));
  const horizontal = Math.hypot(east, north);
  return {
    heading:
      horizontal < 1e-6 ? wrapHeading(nominal) : wrapHeading(degrees(Math.atan2(east, north))),
    elevation: degrees(Math.atan2(up, horizontal)),
  };
}

export function readCameraAxis(event: DeviceOrientationEvent): OrientationReading | null {
  return projectCameraAxis(event);
}

export function displayAngle(): number {
  const modern: unknown = Reflect.get(window.screen, "orientation");
  if (
    modern &&
    typeof modern === "object" &&
    "angle" in modern &&
    typeof modern.angle === "number"
  ) {
    return modern.angle;
  }
  // Older WebKit has this numeric property but no Screen Orientation API.
  const legacy: unknown = Reflect.get(window, "orientation");
  return typeof legacy === "number" ? legacy : 0;
}

/** The physical top edge rises by sin(beta), independent of compass heading or viewport. */
export function phoneTopElevation(beta: number | null): number | null {
  return beta === null || !Number.isFinite(beta)
    ? null
    : degrees(Math.asin(Math.sin(radians(beta))));
}

export function readOrientation(event: DeviceOrientationEvent): OrientationReading | null {
  // Motion aiming follows the physical top end, not the browser viewport.
  return projectOrientation(event, 0);
}
