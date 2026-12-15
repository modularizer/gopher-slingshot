/** Immutable measurements for personal statistics, independent of lobby scoring and tolerance. */
import { aimAt, launchDirection, measureRouteAim, surfaceDistanceMeters } from "@gopher/engine";
import type { GeoPoint } from "@gopher/engine";
import type { MetricSnapshot } from "./readSnapshot";

export type ShotbookReplay = Pick<MetricSnapshot, "origin" | "target" | "replayLaunch"> & {
  landing: GeoPoint | null;
};

export interface MeasuredShot {
  at: number;
  mode: "flight" | "tunnel";
  modeId?: string;
  matchKey?: string;
  officialScore?: number;
  daily?: true;
  targetId: string;
  latitudeDeg: number;
  longitudeDeg: number;
  targetMeters: number;
  intendedMeters: number;
  firedMeters: number | null;
  angleErrorDeg: number | null;
  missMeters: number | null;
  replay?: ShotbookReplay;
}

function digError(
  point: GeoPoint,
  shot: MetricSnapshot["shot"],
  ideal: ReturnType<typeof aimAt>,
): number | null {
  if (ideal.distanceMeters < 1) return null;
  const fired = launchDirection(point, shot.azimuthDeg, shot.elevationDeg);
  const required = launchDirection(point, ideal.azimuthDeg, ideal.elevationDeg);
  const dot = fired[0] * required[0] + fired[1] * required[1] + fired[2] * required[2];
  return (Math.acos(Math.max(-1, Math.min(1, dot))) * 180) / Math.PI;
}

/** Measure accuracy using the raw trajectory; carry official points separately. */
export function measureShot(snapshot: MetricSnapshot): MeasuredShot {
  const { at, origin, target, shot, raw } = snapshot;
  const targetMeters = surfaceDistanceMeters(origin.point, target.point);
  const { intendedMeters, angleErrorDeg } = aimMetrics(snapshot, targetMeters);
  return {
    at,
    mode: shot.mode,
    ...shotGameFields(snapshot),
    ...(snapshot.officialScore !== undefined && { officialScore: snapshot.officialScore }),
    targetId: target.id,
    latitudeDeg: target.point.latitudeDeg,
    longitudeDeg: target.point.longitudeDeg,
    targetMeters,
    intendedMeters,
    firedMeters: raw.landing ? raw.distanceMeters : null,
    angleErrorDeg,
    missMeters: raw.landing ? raw.missMeters : null,
    replay: {
      origin,
      target,
      landing: raw.landing,
      ...(snapshot.replayLaunch && { replayLaunch: snapshot.replayLaunch }),
    },
  };
}

function shotGameFields({ modeId, matchKey, daily }: MetricSnapshot) {
  return {
    ...(modeId && { modeId }),
    ...(matchKey && { matchKey }),
    ...(daily && { daily }),
  };
}

function aimMetrics({ origin, target, shot, raw }: MetricSnapshot, groundMeters: number) {
  if (shot.mode === "tunnel") {
    const ideal = aimAt(origin.point, { ...target.point, heightMeters: 0 });
    return {
      intendedMeters: ideal.distanceMeters,
      angleErrorDeg: digError(origin.point, shot, ideal),
    };
  }
  if (!raw.landing) return { intendedMeters: groundMeters, angleErrorDeg: null };
  const route = measureRouteAim(origin.point, target.point, raw.distanceMeters, shot.azimuthDeg);
  return {
    intendedMeters: route.reference?.distanceMeters ?? groundMeters,
    angleErrorDeg: route.headingDegrees,
  };
}
