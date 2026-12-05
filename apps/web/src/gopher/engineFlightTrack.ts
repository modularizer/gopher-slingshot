/** Project a landed engine trajectory into the visual film's local coordinates. */
import { aimAt, surfaceDistanceMeters, type PhysicalResult } from "@gopher/engine";

export interface EngineFlightPoint {
  seconds: number;
  eastMeters: number;
  forwardMeters: number;
  heightMeters: number;
  surface?: FlightSurface;
}
/** Earth under the real engine trajectory; film keys may omit it in an illustrative preview. */
export interface FlightSurface {
  latitudeDeg: number;
  longitudeDeg: number;
  azimuthDeg: number;
}

export interface EngineFlightTrack {
  points: readonly EngineFlightPoint[];
  durationSeconds: number;
}

export function scoredFlightTrack(shot: PhysicalResult): EngineFlightTrack | undefined {
  if (shot.mode !== "flight" || shot.status !== "landed" || shot.trajectory.length < 2)
    return undefined;
  const first = shot.trajectory[0];
  const last = shot.trajectory.at(-1);
  if (!first || !last || last.timeSeconds <= 0) return undefined;
  let previous = first.position;
  let eastMeters = 0;
  let forwardMeters = 0;
  let reference: number | undefined;
  let azimuthDeg = aimAt(first.position, (shot.trajectory[1] ?? last).position).azimuthDeg;
  const points = shot.trajectory.map(({ position, timeSeconds }) => {
    const distance = surfaceDistanceMeters(previous, position);
    if (distance > 0.001) {
      const direction = aimAt(previous, position).azimuthDeg;
      azimuthDeg = direction;
      reference ??= direction;
      const angle = ((direction - reference) * Math.PI) / 180;
      eastMeters += distance * Math.sin(angle);
      forwardMeters += distance * Math.cos(angle);
    }
    previous = position;
    return {
      seconds: timeSeconds,
      eastMeters,
      forwardMeters,
      heightMeters: position.heightMeters,
      surface: {
        latitudeDeg: position.latitudeDeg,
        longitudeDeg: position.longitudeDeg,
        azimuthDeg,
      },
    };
  });
  return { durationSeconds: last.timeSeconds, points };
}
