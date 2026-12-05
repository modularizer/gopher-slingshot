/** The visible opening metres of the same terrain-aware flight used when scoring. */
import { sampleTrajectory, toEcef } from "@gopher/engine";
import type { EcefVector, GeoPoint, PhysicalResult, TrajectorySample } from "@gopher/engine";
import { groundTrackMeters, simulateAim } from "./aimPreview";
import type { PlannedFlight, RangeSearch } from "./flightRangePlanner";

export interface AimTrajectory {
  elevation: number;
  points: EcefVector[];
  /** Where this exact flight lands, so the readout is the landing and not the intent. */
  landing?: { meters: number; point: GeoPoint } | undefined;
  /** The planner request this was solved for; set by the preview hook. */
  key?: string | undefined;
}
export interface FlightPlannerRequest extends RangeSearch {
  wantGuide?: boolean;
}

export const previewMeters = 18;
const samples = 30;
const radians = Math.PI / 180;

function dot(a: EcefVector, b: EcefVector): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function relative(position: GeoPoint, anchor: EcefVector): EcefVector {
  const ecef = toEcef(position);
  return [ecef[0] - anchor[0], ecef[1] - anchor[1], ecef[2] - anchor[2]];
}

function headingFrame(origin: GeoPoint, heading: number) {
  const lat = origin.latitudeDeg * radians;
  const lon = origin.longitudeDeg * radians;
  const east: EcefVector = [-Math.sin(lon), Math.cos(lon), 0];
  const north: EcefVector = [
    -Math.sin(lat) * Math.cos(lon),
    -Math.sin(lat) * Math.sin(lon),
    Math.cos(lat),
  ];
  const up: EcefVector = [
    Math.cos(lat) * Math.cos(lon),
    Math.cos(lat) * Math.sin(lon),
    Math.sin(lat),
  ];
  const bearing = heading * radians;
  return {
    local(delta: EcefVector): EcefVector {
      const e = dot(delta, east);
      const n = dot(delta, north);
      return [
        e * Math.cos(bearing) - n * Math.sin(bearing),
        dot(delta, up),
        -(e * Math.sin(bearing) + n * Math.cos(bearing)),
      ];
    },
  };
}

function opening(
  result: PhysicalResult,
  anchor: EcefVector,
): { window: TrajectorySample[]; until: number } {
  const window: TrajectorySample[] = [];
  let fromTime = 0;
  for (const p of result.trajectory) {
    window.push(p);
    if (Math.hypot(...relative(p.position, anchor)) >= previewMeters) {
      let low = fromTime;
      let high = p.timeSeconds;
      for (let i = 0; i < 16; i++) {
        const time = (low + high) / 2;
        const position = sampleTrajectory(window, time).position;
        if (Math.hypot(...relative(position, anchor)) < previewMeters) low = time;
        else high = time;
      }
      return { window, until: (low + high) / 2 };
    }
    fromTime = p.timeSeconds;
  }
  return { window, until: fromTime };
}

/** No geographic compression and no invented landing: one scene unit is one metre. */
export function buildAimTrajectory(search: RangeSearch, plan: PlannedFlight): AimTrajectory {
  const physical = simulateAim(
    search.origin,
    search.launcher,
    search.heading,
    plan.elevation,
    plan.power,
  );
  const anchor = toEcef(physical.start);
  const frame = headingFrame(physical.start, search.heading);
  const { window, until } = opening(physical, anchor);
  const points = Array.from({ length: samples }, (_, i) => {
    const state = sampleTrajectory(window, (until * i) / (samples - 1));
    return frame.local(relative(state.position, anchor));
  });
  const impact = physical.impact?.position;
  const landing = impact
    ? { meters: groundTrackMeters(physical.trajectory), point: impact }
    : undefined;
  return { elevation: plan.elevation, points, landing };
}
