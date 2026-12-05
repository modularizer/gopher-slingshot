/** Re-time an engine track for the film without changing its sample order or outcome. */
import { Vector3 } from "three";
import {
  cinematicContactSeconds,
  cinematicFlightSeconds,
  heightBands,
  type CinematicRoute,
  type FlightFrame,
} from "./cinematicFlight";
import type { EngineFlightPoint, EngineFlightTrack } from "./engineFlightTrack";

const ground = 0.19;
const apexHold = 1;
const tail = cinematicFlightSeconds - cinematicContactSeconds;
const flightUnits = (seconds: number): number => Math.min(9.5, 3.2 + Math.sqrt(seconds) * 0.17);
const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

export function scoredFilmSeconds(track: EngineFlightTrack): number {
  return flightUnits(track.durationSeconds) + apexHold + tail;
}

function segment(
  points: readonly EngineFlightPoint[],
  seconds: number,
): [EngineFlightPoint, EngineFlightPoint] {
  let low = 0;
  let high = points.length - 1;
  while (high - low > 1) {
    const mid = (high + low) >>> 1;
    if ((points[mid]?.seconds ?? 0) <= seconds) low = mid;
    else high = mid;
  }
  const a = points[low];
  const b = points[high];
  if (!a || !b) throw new Error("Missing engine replay samples");
  return [a, b];
}

function filmFrame(seconds: number, travel: number, apex: number): FlightFrame {
  const hold = (apex / cinematicContactSeconds) * travel;
  if (seconds >= hold && seconds < hold + apexHold) {
    return { time: apex, hold: (seconds - hold) / apexHold, hovering: true };
  }
  const elapsed = seconds >= hold ? seconds - apexHold : seconds;
  const time =
    elapsed <= travel
      ? clamp01(elapsed / travel) * cinematicContactSeconds
      : Math.min(cinematicFlightSeconds, cinematicContactSeconds + elapsed - travel);
  return { time, hold: 0, hovering: false };
}

function crossingTime(
  track: EngineFlightTrack,
  heightKm: number,
  descent: boolean,
): number | undefined {
  const threshold = heightKm * 1000;
  let previous: EngineFlightPoint | undefined;
  for (const point of track.points) {
    if (!previous && !descent && point.heightMeters >= threshold) return 0;
    if (previous) {
      const wasAbove = previous.heightMeters >= threshold;
      const isAbove = point.heightMeters >= threshold;
      if (wasAbove !== isAbove && wasAbove === descent) {
        const mix = clamp01(
          (threshold - previous.heightMeters) / (point.heightMeters - previous.heightMeters),
        );
        const seconds = previous.seconds + (point.seconds - previous.seconds) * mix;
        return (seconds / track.durationSeconds) * cinematicContactSeconds;
      }
    }
    previous = point;
  }
  return undefined;
}

export function createScoredCinematicRoute(
  start: Vector3,
  track: EngineFlightTrack,
): CinematicRoute {
  const first = track.points[0];
  const last = track.points.at(-1);
  if (!first || !last || track.durationSeconds <= 0) throw new Error("Missing engine replay");
  const peak = track.points.reduce((a, b) => (a.heightMeters >= b.heightMeters ? a : b));
  const apex = (peak.seconds / track.durationSeconds) * cinematicContactSeconds;
  const travel = flightUnits(track.durationSeconds);
  const extent = Math.max(
    1,
    ...track.points.map(({ eastMeters, forwardMeters }) => Math.hypot(eastMeters, forwardMeters)),
  );
  const scaleXz = Math.max(1, extent / 200, Math.min(extent / 15, 200));
  const surface = (progress: number): number =>
    first.heightMeters + (last.heightMeters - first.heightMeters) * progress;
  const relativePeak = Math.max(
    1,
    ...track.points.map((p) => p.heightMeters - surface(p.seconds / track.durationSeconds)),
  );
  const displayPeak = Math.min(
    92,
    Math.max(0.9, Math.log1p(relativePeak) * 0.43, relativePeak / 1100),
  );
  const scaleY = relativePeak / displayPeak;
  const point = new Vector3();
  function get(seconds: number, out: Vector3): number {
    const progress = clamp01(seconds / cinematicContactSeconds);
    const time = progress * track.durationSeconds;
    const [a, b] = segment(track.points, time);
    const u = clamp01((time - a.seconds) / Math.max(1e-6, b.seconds - a.seconds));
    const height = a.heightMeters + (b.heightMeters - a.heightMeters) * u;
    out.set(
      start.x + (a.eastMeters + (b.eastMeters - a.eastMeters) * u) / scaleXz,
      start.y + (ground - start.y) * progress + (height - surface(progress)) / scaleY,
      start.z - (a.forwardMeters + (b.forwardMeters - a.forwardMeters) * u) / scaleXz,
    );
    return height / 1000;
  }
  const touchdown = new Vector3();
  get(cinematicContactSeconds, touchdown);
  return {
    impact: "ground",
    scored: true,
    touchdown,
    apex,
    apexHeight: peak.heightMeters / 1000,
    passes: { plane: undefined, birds: undefined },
    crossing: (layer, descent = false) => crossingTime(track, heightBands[layer], descent),
    altitude: (seconds) => get(seconds, point),
    frame: (seconds) => filmFrame(seconds, travel, apex),
    sample(seconds, position, tangent) {
      get(seconds, position);
      const from = Math.max(0, Math.min(cinematicContactSeconds - 0.025, seconds - 0.0125));
      const to = Math.min(cinematicContactSeconds, from + 0.025);
      get(from, point);
      get(to, tangent);
      tangent.sub(point);
      if (tangent.lengthSq() < 1e-12) tangent.set(0, 0, -1);
      else tangent.normalize();
    },
  };
}
