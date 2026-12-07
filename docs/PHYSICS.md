# Geography, physics and scoring

## Coordinate contract

Use WGS84 ellipsoid (semi-major axis 6378137 m, inverse flattening 298.257223563). Geodetic latitude/longitude in degrees at API boundaries, ellipsoidal height in meters; internal angles radians, SI units. Normalize longitude, wrap heading, reject NaN/infinity/out-of-range values. Explicitly distinguish geodetic latitude from geocentric latitude, ellipsoidal height from mean sea level, ECEF from local east/north/up. Use named types/fields, not anonymous numeric tuples at public boundaries.

Convert origin and target to Earth-centered Earth-fixed (ECEF) coordinates; local ENU basis defines true-north clockwise azimuth and elevation above local horizon. For straight tunnel shots, the ideal vector is target ECEF minus origin ECEF. Do not use a surface bearing as the full 3D chord direction. Surface miss distance uses robust ellipsoidal inverse geodesic (GeographicLib or validated equivalent), not Euclidean chord distance. Test antimeridian, poles, near-antipodes, identical points and tiny local distances. At exact poles choose and document a reference meridian.

## Launch and trajectory

Launcher selection maps normalized pull [0,1] to a configured range/energy curve; keep curves monotonic and test endpoint behavior. Use four or five distinct scales so local shots have fine resolution. Define an explicit model for downward tunneling (finite travel budget, chord path, exit/underground outcome) and upward ballistic motion (curved Earth, configurable gravity, bounded integration and intersection with the surface). Horizontal boundary policy must be documented and tested. Gravity-off is a distinct model setting, not a hidden change to math. No flat-Earth approximation for global shots. Allow multi-circumference paths only in a model that defines them; distinguish orbit/escape/no landing from a valid hit. Do not fabricate a landing when a trajectory does not intersect the surface.

The current `ballistic-terrain-v2` model uses central Earth gravity, adaptive RK4 integration, optional US Standard Atmosphere 1976 drag and an optional ECEF wind field. A downward launch remains a straight constant-speed tunnel through the ellipsoid; terrain collision applies to upward flight only. Flight is bounded to 18,000 integration steps and 24 simulated hours. Exhausting that budget is `timed-out`, not `escaped`; positive specific orbital energy beyond a 10,000 km radius is classified as `escaped`. No multi-circumference path is claimed.

### Temporal trajectory contract

Every result contains an ordered `trajectory: TrajectorySample[]`. Each sample has:

- `timeSeconds` from launch;
- a geodetic `position` (WGS84 lat/lon/ellipsoidal height);
- `velocityEcefMps` as a 3D Earth-fixed velocity vector.

The first sample is launch state, and the last is the final integrated state or the exact impact state. `sampleTrajectory(trajectory, t)` returns position and velocity at any time in the interval using cubic Hermite interpolation from the surrounding samples; it clamps outside the interval. This is the supported way to query an arbitrary point in space and time. It is a sampled numerical trajectory, not an analytic closed-form ephemeris.

Impact is a separate `ImpactEvent` with time, surface, geodetic position, ECEF velocity, speed, local incidence angle and surface elevation. `landing` is the impact position or `null`. Flight impact time is found by bounded bisection over the Hermite segment, so it is not rounded to the last integration step. Trajectory and impact are immutable preserved inputs for replay and rescoring.

### Environment inputs

`ShotEnvironment` freezes all environment inputs for a shot:

- **Terrain**: a local `TerrainProvider` heightfield. The web app bundles NOAA/NCEI ETOPO1 Ice Surface (public domain, doi:10.7289/V5C8276M): a 0.5° global grid plus 1 arc-minute Grand Canyon and Everest patches. No remote elevation lookup is allowed. Ground is `max(terrain elevation, 0)` so ocean and below-sea-level cells land at sea level; a separate water/bathymetry policy is future work. Start heights are clamped to the local ground plus 2 m when the supplied origin is below terrain. Terrain collision uses local probe steps near relief plus bisection on the final segment.
- **Atmosphere**: density by geodetic height from US Standard Atmosphere 1976 layers with an exponential upper tail. Drag acceleration is `-0.5 * density * |v_rel| * v_rel / ballisticCoefficient`, where `v_rel = v - wind`. The launcher supplies a ballistic coefficient (kg/m²); absent aerodynamics means no drag. Air friction therefore depends on elevation through standard density, and is not a constant force.
- **Wind**: an ECEF `WindField` port. A constant-wind adapter and still-air adapter exist for tests and future weather. The UI does not expose winds yet; any future provider must be local, deterministic and frozen in the shot record.

Trees, buildings and other canopy/obstacle collisions are **not** modeled by the heightfield. The terrain module deliberately does not fake them.

The result `model` records the model ID/version, drag state, terrain ID/version, atmosphere ID/version and wind ID/version. A shot is not reproducible from launch numbers alone; preserve these environment identifiers and inputs.

### Adding 3D obstacles later

Obstacles need a separate local, deterministic, versioned `ObstacleProvider` in `ShotEnvironment`; do not encode buildings or tree canopies as invented terrain elevation spikes. The provider should own a spatial index and answer a swept query for the segment between consecutive integration states, returning the earliest intersection with position, normal, surface ID/material and a conservative clearance. The engine then chooses the earlier of the ground and obstacle events, and `ImpactEvent` must distinguish an obstacle surface and retain its provider ID/version. Include an explicit projectile radius and collision policy; point samples can miss a thin tree or wall at 3–11 km/s. This extends collision and impact metadata without changing the trajectory/time contract or duplicating flight integration. Offline data must be bundled or locally selected; no remote scene service may be required during a shot.

### Adding wind later

Drag already consumes `WindField` in `ShotEnvironment` and evaluates `windEcefMps(position, time)` inside the RK4 substeps. A future deterministic weather provider can plug in without changing the integrator. Two conditions are mandatory: never fetch live weather during a shot, and make the field serializable as a descriptor plus factory/seed rather than an opaque closure. Snapshot that descriptor and its parameters with the game/shot, then reconstruct the exact field for replay and rescoring. The current `shotEnvironment` is a shared static environment and room replay does not persist a wind descriptor yet, so do not enable mutable wind until that snapshot path exists. Wind settings/forecast UI remain future work.

### Aim range preview

Aiming screens may show a target-independent predicted distance. It must come from the raw physical shot, not a separate range formula, and must not use the hidden target's bearing or score. The preview uses the same frozen environment as firing; flights report surface separation at impact, tunnels report path length, and `underground`/`escaped`/`timed-out`/`no-shot` outcomes never invent a landing. It is derived presentation data and is not stored as a shot result.

## Sensor tolerance and scoring

Keep raw resolved azimuth/elevation/pull, raw trajectory, adjusted parameters, adjusted trajectory, correction vector and score separately. Configurable angular tolerance in degrees defines a bounded feasible cone or documented per-axis bounds; choose the best valid landing within that set using a deterministic bounded search with tie-breaking and reproducible error bounds. Never silently change power, launcher or origin to improve an angular correction. Zero tolerance is identity; adjusted miss cannot be worse than raw; adjustment never exceeds configured tolerance. Store model version and optimizer version.

New matches score out of 5,000 using two errors: how far the landing range was
short or long as a percentage of the target range, and how many degrees the
initial heading missed the target’s great-circle bearing. Each factor awards
partial credit; 35% off on range or 30° off in heading is half credit if the
other is exact. The two factors multiply. This lets the same proportional
mistake earn comparable points on short and long courses. The scorecard shows
both errors as well as the actual landing miss. Existing room aim tolerance
still applies; it chooses the best valid score without adjusting pull power.
A shot with no landing scores zero. Old recap links and saved matches retain
their original landing-distance rule.

## Verification

Reference fixtures: known WGS84 conversions, local basis orthonormality, inverse geodesics, antipodes, vertical shots, tangent shots, surface intersections, symmetry where model permits, launch bounds, tolerance monotonicity, deterministic replay, invalid input and numerical termination. Cross-check independent reference implementation; property tests with fixed seeds. Record numeric tolerances and distinguish model error from sensor uncertainty.

Current tests cover temporal sampling/interpolation, ellipsoid and terrain impacts, timed-out vs escaped classification, standard-atmosphere density, drag length reduction, frozen wind effects, terrain interpolation/compositing, ocean clamping, invalid inputs and deterministic replay. The bundled terrain test verifies real Everest and Grand Canyon relief. These are numerical/unit checks, not real-device or global-DEM accuracy validation.
