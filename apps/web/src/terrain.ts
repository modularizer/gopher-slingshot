/** Bundled offline terrain provider assembled from NOAA ETOPO1 relief grids. */
import { createCompositeTerrain, createTerrainGrid, vacuumAtmosphere } from "@gopher/engine";
import type { ShotEnvironment, TerrainGridOptions, TerrainProvider } from "@gopher/engine";
import { TERRAIN_GRIDS } from "./terrain/terrain-data.generated";
import type { EncodedTerrainGrid } from "./terrain/terrain-data.generated";

export const TERRAIN_ATTRIBUTION =
  "Terrain: NOAA/NCEI ETOPO1 Ice Surface (public domain, doi:10.7289/V5C8276M), 0.5° global with 1′ Grand Canyon and Everest patches.";

function decodeHeights(base64: string): Int16Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
  const view = new DataView(bytes.buffer);
  const values = new Int16Array(bytes.byteLength / 2);
  for (let index = 0; index < values.length; index++)
    values[index] = view.getInt16(index * 2, true);
  return values;
}

function decodeGrid(grid: EncodedTerrainGrid): TerrainProvider {
  const options: TerrainGridOptions = {
    id: grid.id,
    version: grid.version,
    northLatitudeDeg: grid.northLatitudeDeg,
    southLatitudeDeg: grid.southLatitudeDeg,
    westLongitudeDeg: grid.westLongitudeDeg,
    eastLongitudeDeg: grid.eastLongitudeDeg,
    columns: grid.columns,
    rows: grid.rows,
    elevationsMeters: decodeHeights(grid.heightsBase64),
  };
  return createTerrainGrid(options);
}

export const terrainProvider = createCompositeTerrain(TERRAIN_GRIDS.map(decodeGrid));

/**
 * Frozen environment passed to every authoritative shot; add wind here when a provider lands.
 * Air drag is switched off for now so each slingshot's labelled range is its true range. The
 * engine's air model is intact: drop `atmosphere` (or pass `standardAtmosphere`) to bring it back.
 */
export const shotEnvironment: ShotEnvironment = {
  terrain: terrainProvider,
  atmosphere: vacuumAtmosphere,
};
