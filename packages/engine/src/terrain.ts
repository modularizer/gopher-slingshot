/**
 * Deterministic local terrain elevation providers.
 * A heightfield models ground relief only; trees, buildings and other obstacles need a
 * separate collider provider and hit policy, which this module deliberately does not fake.
 */

/** A locally bundled or generated elevation source. No network lookup is permitted in a shot. */
export interface TerrainProvider {
  readonly id: string;
  readonly version: string;
  /** Highest raw elevation in the provider, used for integration pruning. */
  readonly maxElevationMeters: number;
  contains(latitudeDeg: number, longitudeDeg: number): boolean;
  /** Raw elevation above the WGS84 ellipsoid; negative values denote ocean/bathymetry. */
  elevationMetersAt(latitudeDeg: number, longitudeDeg: number): number;
}

/** Serialized grid inputs; rows run north-to-south and columns west-to-east. */
export interface TerrainGridOptions {
  id: string;
  version: string;
  northLatitudeDeg: number;
  southLatitudeDeg: number;
  westLongitudeDeg: number;
  eastLongitudeDeg: number;
  columns: number;
  rows: number;
  elevationsMeters: Int16Array;
}

interface Grid {
  columns: number;
  rows: number;
  values: Int16Array;
  north: number;
  south: number;
  west: number;
  east: number;
}

function validateCoordinates(latitudeDeg: number, longitudeDeg: number): void {
  if (!Number.isFinite(latitudeDeg) || Math.abs(latitudeDeg) > 90 || !Number.isFinite(longitudeDeg))
    throw new RangeError("Terrain coordinates must be finite and latitude must be in [-90, 90]");
}

function wrapLongitude(longitudeDeg: number): number {
  return ((((longitudeDeg + 180) % 360) + 360) % 360) - 180;
}

function isGlobal(options: TerrainGridOptions): boolean {
  return (
    options.westLongitudeDeg === -180 &&
    options.eastLongitudeDeg === 180 &&
    options.northLatitudeDeg === 90 &&
    options.southLatitudeDeg === -90
  );
}

function validateDimensions(options: TerrainGridOptions): void {
  if (!Number.isInteger(options.columns))
    throw new RangeError("Terrain columns must be an integer");
  if (!Number.isInteger(options.rows)) throw new RangeError("Terrain rows must be an integer");
  if (options.columns < 2) throw new RangeError("Terrain grid needs at least two columns");
  if (options.rows < 2) throw new RangeError("Terrain grid needs at least two rows");
  if (options.elevationsMeters.length !== options.columns * options.rows)
    throw new RangeError("Terrain grid length does not match its dimensions");
}

function validateBounds(options: TerrainGridOptions): void {
  if (!(options.northLatitudeDeg > options.southLatitudeDeg))
    throw new RangeError("Terrain north latitude must exceed south latitude");
  if (!(options.eastLongitudeDeg > options.westLongitudeDeg))
    throw new RangeError("Terrain east longitude must exceed west longitude");
  if (
    ![
      options.northLatitudeDeg,
      options.southLatitudeDeg,
      options.westLongitudeDeg,
      options.eastLongitudeDeg,
    ].every(Number.isFinite)
  )
    throw new RangeError("Terrain bounds must be finite");
}

function withinLocalBounds(
  options: TerrainGridOptions,
  latitudeDeg: number,
  longitudeDeg: number,
): boolean {
  const wrapped = wrapLongitude(longitudeDeg);
  return (
    latitudeDeg <= options.northLatitudeDeg &&
    latitudeDeg >= options.southLatitudeDeg &&
    wrapped >= options.westLongitudeDeg &&
    wrapped <= options.eastLongitudeDeg
  );
}

function sampleGrid(grid: Grid, latitudeDeg: number, longitudeDeg: number): number {
  const x = ((longitudeDeg - grid.west) / (grid.east - grid.west)) * (grid.columns - 1);
  const y = ((grid.north - latitudeDeg) / (grid.north - grid.south)) * (grid.rows - 1);
  const column = Math.max(0, Math.min(grid.columns - 1, x));
  const row = Math.max(0, Math.min(grid.rows - 1, y));
  const c0 = Math.floor(column);
  const r0 = Math.floor(row);
  const c1 = Math.min(c0 + 1, grid.columns - 1);
  const r1 = Math.min(r0 + 1, grid.rows - 1);
  const tx = column - c0;
  const ty = row - r0;
  const valueAt = (r: number, c: number): number => {
    const value = grid.values[r * grid.columns + c];
    if (value === undefined) throw new RangeError("Terrain grid index out of range");
    return value;
  };
  const top = valueAt(r0, c0) * (1 - tx) + valueAt(r0, c1) * tx;
  const bottom = valueAt(r1, c0) * (1 - tx) + valueAt(r1, c1) * tx;
  return top * (1 - ty) + bottom * ty;
}

function containsPoint(
  options: TerrainGridOptions,
  global: boolean,
  latitudeDeg: number,
  longitudeDeg: number,
): boolean {
  validateCoordinates(latitudeDeg, longitudeDeg);
  if (global) return true;
  return withinLocalBounds(options, latitudeDeg, longitudeDeg);
}

function elevationFor(
  options: TerrainGridOptions,
  grid: Grid,
  global: boolean,
  latitudeDeg: number,
  longitudeDeg: number,
): number {
  validateCoordinates(latitudeDeg, longitudeDeg);
  if (!global && !withinLocalBounds(options, latitudeDeg, longitudeDeg))
    throw new RangeError("Point is outside terrain grid bounds");
  return sampleGrid(grid, latitudeDeg, wrapLongitude(longitudeDeg));
}

/** Create a bilinearly interpolated terrain provider from a locally bundled grid. */
export function createTerrainGrid(options: TerrainGridOptions): TerrainProvider {
  validateDimensions(options);
  validateBounds(options);
  let maxElevationMeters = 0;
  for (const elevation of options.elevationsMeters) {
    if (elevation > maxElevationMeters) maxElevationMeters = elevation;
  }
  const global = isGlobal(options);
  const grid: Grid = {
    columns: options.columns,
    rows: options.rows,
    values: options.elevationsMeters,
    north: options.northLatitudeDeg,
    south: options.southLatitudeDeg,
    west: options.westLongitudeDeg,
    east: options.eastLongitudeDeg,
  };
  return {
    id: options.id,
    version: options.version,
    maxElevationMeters,
    contains: (latitudeDeg, longitudeDeg) =>
      containsPoint(options, global, latitudeDeg, longitudeDeg),
    elevationMetersAt: (latitudeDeg, longitudeDeg) =>
      elevationFor(options, grid, global, latitudeDeg, longitudeDeg),
  };
}

/** Compose a global base grid with higher-resolution patches; later providers take priority. */
export function createCompositeTerrain(providers: readonly TerrainProvider[]): TerrainProvider {
  if (providers.length === 0) throw new RangeError("At least one terrain provider is required");
  const maxElevationMeters = Math.max(...providers.map((provider) => provider.maxElevationMeters));
  return {
    id: providers.map((provider) => provider.id).join("+"),
    version: providers.map((provider) => provider.version).join("+"),
    maxElevationMeters,
    contains(latitudeDeg, longitudeDeg) {
      validateCoordinates(latitudeDeg, longitudeDeg);
      return providers.some((provider) => provider.contains(latitudeDeg, longitudeDeg));
    },
    elevationMetersAt(latitudeDeg, longitudeDeg) {
      validateCoordinates(latitudeDeg, longitudeDeg);
      for (let index = providers.length - 1; index >= 0; index--) {
        const provider = providers[index];
        if (!provider) continue;
        if (provider.contains(latitudeDeg, longitudeDeg))
          return provider.elevationMetersAt(latitudeDeg, longitudeDeg);
      }
      throw new RangeError("No terrain provider covers the requested point");
    },
  };
}

/**
 * Ground elevation used for landing: sea level for ocean/below-sea-level cells, terrain
 * elevation otherwise. A future water/bathymetry model can replace this policy explicitly.
 */
export function groundElevationMeters(
  provider: TerrainProvider | undefined,
  latitudeDeg: number,
  longitudeDeg: number,
): number {
  if (!provider) return 0;
  return Math.max(0, provider.elevationMetersAt(latitudeDeg, longitudeDeg));
}
