/** Public deterministic engine boundary: WGS84 geometry, trajectory, environment and scoring. */

export {
  WGS84_INVERSE_FLATTENING,
  WGS84_SEMI_MAJOR_AXIS_METERS,
  WGS84_SEMI_MINOR_AXIS_METERS,
  aimAt,
  fromEcef,
  launchDirection,
  normalizeHeadingDegrees,
  toEcef,
  upEcef,
  validatePoint,
} from "./geometry";
export type { EcefVector, GeoPoint } from "./geometry";

export {
  interpolateTrajectoryState,
  sampleTrajectory,
  trajectoryEndTime,
  validateTrajectory,
} from "./trajectory";
export type { CartesianTrajectoryState, TrajectorySample } from "./trajectory";

export { constantWindEcef, standardAtmosphere, stillAir, vacuumAtmosphere } from "./atmosphere";
export type { Atmosphere, WindField } from "./atmosphere";

export { createCompositeTerrain, createTerrainGrid, groundElevationMeters } from "./terrain";
export type { TerrainGridOptions, TerrainProvider } from "./terrain";

export { simulatePhysicalShot, simulateWithTolerance } from "./physics";
export type {
  ImpactEvent,
  PhysicalLaunch,
  PhysicalResult,
  PhysicsModelInfo,
  ShotEnvironment,
  TolerantResult,
} from "./physics";

export { landingScoringRule, scoreLanding } from "./landingScoring";
export { longRouteScoringRule, maximumLongRouteBonus } from "./longRouteScoring";
export { groundTrackMeters } from "./groundTrack";

export { surfaceDistanceMeters } from "./geodesy";

export {
  aimScoringRule,
  bearingDegrees,
  maximumShotScore,
  measureAim,
  measureRouteAim,
  routeAimScoringRule,
  scoreAim,
} from "./aimScoring";
export type { AimError, ScoringRule } from "./aimScoring";
