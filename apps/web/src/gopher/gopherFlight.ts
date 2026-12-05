/** Director for the animated close-up, independent of geographic shot physics. */
import type { Vector3 } from "three";
import { exitPose, type LaunchPresentation } from "./launchPresentation";
import type { LaunchCue } from "./launcherMotion";

const minimumAirTime = 1.65;

interface ClipSample {
  clip: string;
  progress: number;
}

interface PriorSample extends ClipSample {
  weight: number;
}

interface FlightSample extends ClipSample {
  from?: PriorSample;
  tracking: number;
}

function clamp(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function ease(value: number): number {
  const x = clamp(value);
  return x * x * (3 - 2 * x);
}

/** Keep the elastic release timing and leave visible time for three airborne poses. */
export function closeupDuration(cue: LaunchCue, mode: LaunchPresentation["mode"]): number {
  return mode === "flight"
    ? Math.max(cue.duration, cue.detachSeconds + minimumAirTime)
    : cue.duration;
}

/** Approximate the tangent of the same path used to place the gopher, including takeoff clearance. */
export function flightDirection(out: Vector3, seconds: number, elevation: number): Vector3 {
  const a = exitPose("flight", seconds, elevation);
  const b = exitPose("flight", seconds + 0.001, elevation);
  return out.set(0, b.lift - a.lift, a.distance - b.distance).normalize();
}

function openingClip(clip: string): string {
  if (clip === "Tumble") return "PopOut";
  if (clip === "SupermanOne" || clip === "SupermanBoth") return "Airplane";
  return clip;
}

/** Play the launcher-specific opening, then tumble, recover, and settle into a Superman pose. */
export function flightRoutine(cue: LaunchCue, seconds: number): FlightSample {
  const phase = clamp(seconds / (closeupDuration(cue, "flight") - cue.detachSeconds));
  const opening = {
    clip: openingClip(cue.clip),
    progress: clamp(phase / 0.34) * 0.76,
  };
  if (phase < 0.25) return { ...opening, tracking: 0 };

  const tumble = {
    clip: "Tumble",
    progress: clamp((phase - 0.25) / 0.42) * 0.98,
  };
  if (phase < 0.34)
    return {
      ...tumble,
      from: { ...opening, weight: 1 - ease((phase - 0.25) / 0.09) },
      tracking: 0,
    };
  if (phase < 0.59) return { ...tumble, tracking: 0 };

  const tracking = ease((phase - 0.59) / 0.1);
  return {
    clip: cue.clip === "SupermanOne" ? "SupermanOne" : "SupermanBoth",
    progress: 0.18 + clamp((phase - 0.59) / 0.41) * 0.57,
    from: { ...tumble, weight: 1 - tracking },
    tracking,
  };
}
