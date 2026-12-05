/** A cosmetic ballistic route, atmospheric thresholds, and editorial camera for the Studio. */
import { Vector3 } from "three";
import { launcherId, type LauncherId } from "./launcherMotion";
import type { EngineFlightTrack } from "./engineFlightTrack";

export const cinematicFlightSeconds = 15.2;
export const cinematicContactSeconds = 13.75;
export const cinematicCameraAngles = ["Auto", "Chase", "Side", "Front", "Wide"] as const;
export type CinematicAngle = (typeof cinematicCameraAngles)[number];
export type CinematicImpact = "ground" | "building";

export interface CinematicOptions {
  impact: CinematicImpact;
  angle: CinematicAngle;
  track?: EngineFlightTrack;
}

const gravity = 10;
const apexHold = 1.4;
export const heightBands = { cloud: 6, storm: 19, atmosphere: 54 } as const;
const launchSpeeds: Record<LauncherId, number> = {
  grass: 6,
  toothpick: 8,
  sapling: 11,
  neighborhood: 16,
  region: 22,
  country: 28,
  continent: 33,
  orbital: 40,
  planet: 48,
};

export interface CinematicLaunch {
  launcher: string;
  power: number;
  elevation: number;
  impact: CinematicImpact;
  track?: EngineFlightTrack;
}
export interface FlightFrame {
  time: number;
  hold: number;
  hovering: boolean;
}
export type FlightLayer = keyof typeof heightBands;

function velocity(input: CinematicLaunch): {
  horizontal: number;
  vertical: number;
} {
  const power = Math.max(0, Math.min(1, input.power));
  const angle = (Math.max(0, Math.min(89, input.elevation)) * Math.PI) / 180;
  const speed = launchSpeeds[launcherId(input.launcher)] * (0.12 + 0.88 * power);
  return {
    horizontal: speed * Math.cos(angle),
    vertical: speed * Math.sin(angle),
  };
}
function travelSeconds(input: CinematicLaunch): number {
  const { horizontal, vertical } = velocity(input);
  return Math.max(2.6, Math.min(9.5, 2.1 + vertical * 0.135 + horizontal * 0.049));
}

/** Playback time is independent of the shape of the ballistic arc. */
export function flightRuntime(input: CinematicLaunch): number {
  return travelSeconds(input) + apexHold + cinematicFlightSeconds - cinematicContactSeconds;
}

export function fade(from: number, to: number, value: number): number {
  const x = Math.max(0, Math.min(1, (value - from) / (to - from)));
  return x * x * (3 - 2 * x);
}

interface Passes {
  plane: number | undefined;
  birds: number | undefined;
}
export interface CinematicRoute {
  impact: CinematicImpact;
  scored?: boolean;
  touchdown: Vector3;
  apex: number;
  apexHeight: number;
  passes: Passes;
  launchArc?: readonly Vector3[];
  crossing(layer: FlightLayer, descent?: boolean): number | undefined;
  altitude(seconds: number): number;
  frame(replaySeconds: number): FlightFrame;
  sample(seconds: number, position: Vector3, tangent: Vector3): void;
}

function canonicalTime(physical: number, duration: number): number {
  return (physical / duration) * cinematicContactSeconds;
}

function playbackFrame(replay: number, travel: number, apex: number): FlightFrame {
  const holdStart = (apex / cinematicContactSeconds) * travel;
  if (replay >= holdStart && replay < holdStart + apexHold)
    return {
      time: apex,
      hold: (replay - holdStart) / apexHold,
      hovering: true,
    };
  const moving = replay >= holdStart ? replay - apexHold : replay;
  const time =
    moving <= travel
      ? (moving / travel) * cinematicContactSeconds
      : cinematicContactSeconds + moving - travel;
  return {
    time: Math.max(0, Math.min(cinematicFlightSeconds, time)),
    hold: 0,
    hovering: false,
  };
}

/** A single constant-gravity ballistic arc from actual detachment to first contact. */
export function createCinematicRoute(origin: Vector3, input: CinematicLaunch): CinematicRoute {
  const { horizontal, vertical } = velocity(input);
  const start = origin.clone();
  const apexHeight = start.y + vertical ** 2 / (2 * gravity);
  // A weak or shallow launch can hit the ground, but cannot land on an unreachable roof.
  const impact = input.impact === "building" && apexHeight > 3.65 ? "building" : "ground";
  const surface = impact === "building" ? 3.33 : 0.19;
  const duration =
    (vertical + Math.sqrt(Math.max(0, vertical ** 2 + 2 * gravity * (start.y - surface)))) /
    gravity;
  const physical = (seconds: number): number =>
    Math.min(1, Math.max(0, seconds / cinematicContactSeconds)) * duration;
  const apex = canonicalTime(vertical / gravity, duration);
  function timeAt(height: number, descent: boolean): number | undefined {
    if (height > apexHeight) return;
    const discriminant = Math.sqrt(Math.max(0, vertical ** 2 + 2 * gravity * (start.y - height)));
    const t = (vertical + (descent ? discriminant : -discriminant)) / gravity;
    return canonicalTime(Math.max(0, t), duration);
  }
  return {
    impact,
    touchdown: new Vector3(start.x, surface, start.z - horizontal * duration),
    apex,
    apexHeight,
    passes: {
      plane: apexHeight >= heightBands.storm ? timeAt(11, true) : undefined,
      birds: apexHeight >= heightBands.cloud ? timeAt(4.6, true) : undefined,
    },
    crossing: (layer, descent = false) => timeAt(heightBands[layer], descent),
    altitude(seconds) {
      const t = physical(seconds);
      return start.y + vertical * t - 0.5 * gravity * t ** 2;
    },
    frame: (seconds) => playbackFrame(seconds, travelSeconds(input), apex),
    sample(seconds, position, tangent) {
      const t = physical(seconds);
      const altitude =
        seconds >= cinematicContactSeconds
          ? surface
          : start.y + vertical * t - 0.5 * gravity * t ** 2;
      position.set(start.x, altitude, start.z - horizontal * t);
      tangent.set(0, vertical - gravity * t, -horizontal).normalize();
    },
  };
}

function nearPass(pass: number | undefined, now: number, radius: number): boolean {
  return Math.abs(now - (pass ?? Infinity)) < radius;
}

/** Show only layers and flybys that the shot actually reaches. */
export function flightChapter(route: CinematicRoute, frame: FlightFrame): string {
  const t = frame.time;
  if (t >= cinematicContactSeconds) return "Impact";
  if (frame.hovering) return "Apex · weightless";
  const h = route.altitude(t);
  if (h >= heightBands.atmosphere) return "Upper atmosphere";
  if (h >= heightBands.storm) return "Storm";
  const { plane, birds } = route.passes;
  if (nearPass(plane, t, 0.6)) return "Past the plane";
  if (nearPass(birds, t, 0.65)) return "Birds and treetops";
  if (h >= heightBands.cloud) return "Cloud deck";
  return t <= route.apex ? "Climb" : "Descent";
}

const cameraCuts = [
  [0, 0.83, 5.4, 1.45],
  [2.0, 1.38, 4.05, 0.75],
  [4.15, 2.3, 3.75, 1.04],
  [6.5, 0.58, 6.35, 1.5],
  [8.35, 1.65, 4.18, 0.95],
  [9.9, 2.4, 4.8, 1.25],
  [11.1, 0.88, 4.55, 1.02],
  [13.25, 1.43, 5.55, 1.55],
  [15.2, 0.8, 4.4, 1.66],
] as const;
const presets: Record<Exclude<CinematicAngle, "Auto">, readonly [number, number, number]> = {
  Chase: [0.28, 4.9, 1.35],
  Side: [1.49, 4.55, 1.12],
  Front: [2.54, 4.4, 1.3],
  Wide: [1.22, 8.2, 2.35],
};

function angleSample(seconds: number): readonly [number, number, number] {
  for (let i = 1; i < cameraCuts.length; i++) {
    const a = cameraCuts[i - 1];
    const b = cameraCuts[i];
    if (!a || !b || seconds > b[0]) continue;
    const t = fade(a[0], b[0], seconds);
    return [a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, a[3] + (b[3] - a[3]) * t];
  }
  return [0.8, 4.4, 1.66];
}

/** Travel around the subject along an arc rather than cutting or crossing through the model. */
export function cinematicOffset(out: Vector3, seconds: number, angle: CinematicAngle): Vector3 {
  const [yaw, radius, y] = angle === "Auto" ? angleSample(seconds) : presets[angle];
  return out.set(Math.sin(yaw) * radius, y, Math.cos(yaw) * radius);
}

/** A full eased revolution that starts and finishes at the same camera offset. */
export function apexOrbit(out: Vector3, base: Vector3, progress: number): Vector3 {
  const angle = Math.PI * 2 * fade(0, 1, progress);
  const cosine = Math.cos(angle);
  const sine = Math.sin(angle);
  return out.set(
    base.x * cosine + base.z * sine,
    base.y + Math.sin(Math.PI * progress) * 0.55,
    base.z * cosine - base.x * sine,
  );
}

/** Small portable random sequence: no change to deterministic shot state. */
export function cinemaRandom(initial: number): () => number {
  let state = initial;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}
