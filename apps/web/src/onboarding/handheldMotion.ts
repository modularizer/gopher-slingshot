/** Local, bounded phone parallax and a damped bounce after a jolt. */
import { Euler, Quaternion, Vector3 } from "three";
import { playCue, warmAudio } from "../audio/gameAudio";
import { handheldWobbleAudio } from "./handheldWobbleAudio";
import { displayAngle, motionAccess, requestOrientation } from "../controls";

const radians = Math.PI / 180;
const maxTilt = 5 * radians;
const tiltGain = 0.32;
const tiltDeadZone = 0.6 * radians;
const mascotShake = { delayMs: 0, easeInMs: 0, duration: 1.15, damping: 4.8, gain: 1 };
export const turntableShake = {
  delayMs: 75,
  easeInMs: 30,
  duration: 1.5,
  damping: 3.8,
  gain: 1.28,
};
const maxWobble = 0.15;

type Tilt = { yaw: number; pitch: number };
type Reading = Pick<DeviceOrientationEvent, "alpha" | "beta" | "gamma">;
type Acceleration = Readonly<{ x: number; y: number; z: number }>;
const still: Tilt = { yaw: 0, pitch: 0 };
const finite = (v: number | null): v is number => v !== null && Number.isFinite(v);

function parallax(value: number): number {
  const amount = Math.min(maxTilt, Math.max(0, Math.abs(value) - tiltDeadZone) * tiltGain);
  return Math.sign(value) * amount;
}

export function createRelativeTilt() {
  const angles = new Euler(0, 0, 0, "ZXY");
  const current = new Quaternion();
  const previous = new Quaternion();
  const inverseRest = new Quaternion();
  const screen = new Quaternion();
  const direction = new Vector3();
  const z = new Vector3(0, 0, 1);
  let lastScreen: number | undefined;
  let lastReading = 0;

  return {
    read(reading: Reading, screenAngle: number, now: number) {
      const { alpha, beta, gamma } = reading;
      if (!finite(beta) || !finite(gamma)) return undefined;
      // Native intrinsic Z-X-Y angles, then line up with the portrait or landscape display.
      current.setFromEuler(
        angles.set(beta * radians, gamma * radians, (finite(alpha) ? alpha : 0) * radians),
      );
      current.multiply(screen.setFromAxisAngle(z, -screenAngle * radians));
      if (lastScreen !== screenAngle) {
        lastScreen = screenAngle;
        inverseRest.copy(current).invert();
        previous.copy(current);
        lastReading = now;
        return { ...still, speed: 0 };
      }
      const interval = now - lastReading;
      const angle = previous.angleTo(current);
      const speed = interval >= 10 && interval < 190 ? angle / (interval / 1000) : 0;
      previous.copy(current);
      lastReading = now;
      current.premultiply(inverseRest);
      direction.copy(z).applyQuaternion(current);
      const yaw = parallax(Math.atan2(direction.x, direction.z));
      const pitch = parallax(Math.atan2(direction.y, Math.hypot(direction.x, direction.z)));
      const limit = Math.max(1, Math.hypot(yaw, pitch) / maxTilt);
      return { yaw: yaw / limit, pitch: pitch / limit, speed };
    },
    reset(): void {
      lastScreen = undefined;
    },
  };
}

export function createShakeEnvelope(profile = mascotShake) {
  let start = -Infinity;
  let strength = 0;
  return {
    bump(impulse: number, now: number): boolean {
      if (impulse < 0.015 || now - start < 75 + profile.delayMs) return false;
      start = now;
      strength = Math.min(maxWobble, impulse) * profile.gain;
      return true;
    },
    at(now: number): { wobble: number; active: boolean } {
      const elapsed = now - start - profile.delayMs;
      if (strength === 0 || elapsed >= profile.duration * 1000) return { wobble: 0, active: false };
      if (elapsed <= 0 && profile.delayMs) return { wobble: 0, active: true };
      const rise = profile.easeInMs ? Math.min(1, elapsed / profile.easeInMs) : 1;
      const seconds = Math.max(0, (elapsed - profile.easeInMs) / 1000);
      return {
        wobble: strength * rise * Math.exp(-profile.damping * seconds) * Math.cos(21 * seconds),
        active: true,
      };
    },
    reset(): void {
      strength = 0;
      start = -Infinity;
    },
  };
}

function acceleration(value: DeviceMotionEventAcceleration | null): Acceleration | undefined {
  if (!value || !finite(value.x) || !finite(value.y) || !finite(value.z)) return;
  return { x: value.x, y: value.y, z: value.z };
}

let askedOrientation = false;
let askedMotion = false;

function askForMotion(orientationSeen: boolean, accelerationSeen: boolean): void {
  if (!askedOrientation && !orientationSeen) {
    askedOrientation = true;
    void requestOrientation().catch(() => undefined);
  }
  const available = typeof DeviceMotionEvent === "undefined" ? undefined : DeviceMotionEvent;
  const ctor = available as { requestPermission?: () => Promise<unknown> } | undefined;
  if (askedMotion || accelerationSeen || typeof ctor?.requestPermission !== "function") return;
  askedMotion = true;
  void requestAcceleration(ctor);
}

async function requestAcceleration(ctor: {
  requestPermission?: () => Promise<unknown>;
}): Promise<void> {
  try {
    await ctor.requestPermission?.();
  } catch {
    // Motion is optional: taps and the mascot still work if permission is denied.
  }
}

function approach(from: number, to: number, easing: number): number {
  return Math.abs(from - to) < 0.0008 ? to : from + (to - from) * easing;
}

const restful = { ...still, wobble: 0, moving: false };

export function mountHandheldMotion(
  host: HTMLElement,
  wake: () => void,
  captureTilt = true,
  shakeProfile = mascotShake,
) {
  if (motionAccess() !== "ready") return { frame: () => restful, dispose() {} };
  const tilt = createRelativeTilt();
  const shake = createShakeEnvelope(shakeProfile);
  const wobbleAudio = handheldWobbleAudio(shakeProfile.delayMs, (cue, gain) => {
    playCue(cue, { gain, text: cue === "wobble_jolt" ? "Walo!" : "Walowalo!" });
  });
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  function bump(impulse: number, now: number): boolean {
    if (!shake.bump(impulse, now)) return false;
    wobbleAudio.impact(impulse, now);
    return true;
  }
  let target = still;
  let current = still;
  let previousFrame = 0;
  let source: string | undefined;
  let hasAcceleration = false;
  let gravity: Acceleration | undefined;

  function readTilt(event: DeviceOrientationEvent): void {
    if (document.hidden || (source && source !== event.type)) return;
    const now = performance.now();
    const sample = tilt.read(event, displayAngle(), now);
    if (!sample) return;
    source = event.type;
    const jolt = bump((sample.speed - 2.55) * 0.025, now);
    const wantsTilt =
      captureTilt &&
      Math.max(Math.abs(sample.yaw - target.yaw), Math.abs(sample.pitch - target.pitch)) > 0.0014;
    if (wantsTilt) target = sample;
    if (jolt || wantsTilt) wake();
  }

  function readAcceleration(event: DeviceMotionEvent): void {
    if (document.hidden) return;
    const linear = acceleration(event.acceleration);
    const includingGravity = acceleration(event.accelerationIncludingGravity);
    let jerk = linear ? Math.hypot(linear.x, linear.y, linear.z) : 0;
    if (!linear && includingGravity && gravity) {
      jerk = Math.hypot(
        includingGravity.x - gravity.x,
        includingGravity.y - gravity.y,
        includingGravity.z - gravity.z,
      );
    }
    gravity = includingGravity;
    hasAcceleration ||= Boolean(linear || includingGravity);
    if (bump((jerk - 2.25) * 0.026, performance.now())) wake();
  }

  function reset(): void {
    source = undefined;
    gravity = undefined;
    target = still;
    tilt.reset();
    shake.reset();
    wobbleAudio.reset();
    if (!document.hidden) wake();
  }

  function permission(): void {
    warmAudio(["wobble_jolt", "wobble_sustain"]);
    askForMotion(source !== undefined, hasAcceleration);
  }

  const screen = Reflect.get(window.screen, "orientation") as ScreenOrientation | undefined;
  window.addEventListener("deviceorientation", readTilt);
  window.addEventListener("deviceorientationabsolute", readTilt);
  window.addEventListener("devicemotion", readAcceleration);
  screen?.addEventListener("change", reset);
  document.addEventListener("visibilitychange", reset);
  host.addEventListener("click", permission);
  host.addEventListener("pointerup", permission);
  return {
    frame(now: number) {
      const dt = previousFrame ? Math.max(16, Math.min(75, now - previousFrame)) : 32;
      previousFrame = now;
      const easing = 1 - Math.exp(-dt / 95);
      current = {
        yaw: approach(current.yaw, target.yaw, easing),
        pitch: approach(current.pitch, target.pitch, easing),
      };
      const motion = shake.at(now);
      wobbleAudio.frame(now, !document.hidden && !reduced.matches);
      return {
        ...current,
        wobble: reduced.matches ? 0 : motion.wobble,
        moving: motion.active || current.yaw !== target.yaw || current.pitch !== target.pitch,
      };
    },
    dispose(): void {
      window.removeEventListener("deviceorientation", readTilt);
      window.removeEventListener("deviceorientationabsolute", readTilt);
      window.removeEventListener("devicemotion", readAcceleration);
      screen?.removeEventListener("change", reset);
      document.removeEventListener("visibilitychange", reset);
      host.removeEventListener("click", permission);
      host.removeEventListener("pointerup", permission);
    },
  };
}
