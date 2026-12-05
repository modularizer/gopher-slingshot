/**
 * Generate the offline terrain asset from NOAA ETOPO1.
 * Source: NOAA/NCEI ETOPO1 Ice Surface, public domain, doi:10.7289/V5C8276M.
 * Run manually with Node 22: node scripts/generate-terrain-data.mjs
 */
import { writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const output = join(root, "apps", "web", "src", "terrain", "terrain-data.generated.ts");
const GLOBAL_ID = "etopo1-global-0.5deg";
const GLOBAL_VERSION = "etopo1-2009-0.5deg";
const PATCH_VERSION = "etopo1-2009-1arcmin";
const GRIDS = [
  {
    id: GLOBAL_ID,
    version: GLOBAL_VERSION,
    northLatitudeDeg: 90,
    southLatitudeDeg: -90,
    westLongitudeDeg: -180,
    eastLongitudeDeg: 180,
    columns: 721,
    rows: 361,
    url: "https://coastwatch.pfeg.noaa.gov/erddap/griddap/etopo180.csv?altitude%5B(90):30:(-90)%5D%5B(-180):30:(180)%5D",
  },
  {
    id: "grand-canyon-0.5deg",
    version: PATCH_VERSION,
    northLatitudeDeg: 36,
    southLatitudeDeg: 35.5,
    westLongitudeDeg: -112.5,
    eastLongitudeDeg: -112,
    columns: 31,
    rows: 31,
    url: "https://coastwatch.pfeg.noaa.gov/erddap/griddap/etopo180.csv?altitude%5B(36.0):1:(35.5)%5D%5B(-112.5):1:(-112.0)%5D",
  },
  {
    id: "everest-0.4deg",
    version: PATCH_VERSION,
    northLatitudeDeg: 28.2,
    southLatitudeDeg: 27.8,
    westLongitudeDeg: 86.7,
    eastLongitudeDeg: 87.1,
    columns: 25,
    rows: 25,
    url: "https://coastwatch.pfeg.noaa.gov/erddap/griddap/etopo180.csv?altitude%5B(28.2):1:(27.8)%5D%5B(86.7):1:(87.1)%5D",
  },
];

async function fetchCsv(url) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(180_000) });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return await response.text();
    } catch (error) {
      if (attempt === 3) throw error;
      console.warn(`Retry ${attempt} for ${url}: ${error.message}`);
      await new Promise((resolve) => setTimeout(resolve, 1500));
    }
  }
  throw new Error("Unreachable");
}

function parseGrid(grid, csv) {
  const lines = csv.trim().split(/\r?\n/);
  if (lines.length < 2) throw new Error(`${grid.id}: missing CSV header`);
  const data = lines.slice(2).filter(Boolean);
  const expected = grid.rows * grid.columns;
  if (data.length !== expected)
    throw new Error(`${grid.id}: expected ${expected} cells, received ${data.length}`);
  const source = data.map((line) => {
    const fields = line.split(",");
    const altitude = Number(fields[2]);
    if (!Number.isInteger(altitude)) throw new Error(`${grid.id}: invalid altitude ${line}`);
    if (altitude < -32768 || altitude > 32767)
      throw new Error(`${grid.id}: altitude outside Int16 range`);
    return altitude;
  });
  // ERDDAP returns latitude ascending; the engine grid is north-to-south.
  const northToSouth = [];
  for (let row = grid.rows - 1; row >= 0; row--) {
    northToSouth.push(...source.slice(row * grid.columns, (row + 1) * grid.columns));
  }
  const bytes = Buffer.alloc(northToSouth.length * 2);
  let maxElevationMeters = 0;
  northToSouth.forEach((value, index) => {
    bytes.writeInt16LE(value, index * 2);
    if (value > maxElevationMeters) maxElevationMeters = value;
  });
  return {
    ...grid,
    heightsBase64: bytes.toString("base64"),
    maxElevationMeters,
  };
}

const parsed = [];
for (const grid of GRIDS) {
  console.log(`Fetching ${grid.id}…`);
  parsed.push(parseGrid(grid, await fetchCsv(grid.url)));
}
const source = `/**
 * Generated terrain data from NOAA ETOPO1 Ice Surface (public domain).
 * Source DOI: 10.7289/V5C8276M. Do not edit by hand; run scripts/generate-terrain-data.mjs.
 * Global is 0.5 degrees; Grand Canyon and Everest patches are 1 arc-minute.
 */

export interface EncodedTerrainGrid {
  id: string;
  version: string;
  northLatitudeDeg: number;
  southLatitudeDeg: number;
  westLongitudeDeg: number;
  eastLongitudeDeg: number;
  columns: number;
  rows: number;
  heightsBase64: string;
}

export const TERRAIN_GRIDS: readonly EncodedTerrainGrid[] = [
${parsed
  .map(
    (grid) => `  {
    id: ${JSON.stringify(grid.id)},
    version: ${JSON.stringify(grid.version)},
    northLatitudeDeg: ${grid.northLatitudeDeg},
    southLatitudeDeg: ${grid.southLatitudeDeg},
    westLongitudeDeg: ${grid.westLongitudeDeg},
    eastLongitudeDeg: ${grid.eastLongitudeDeg},
    columns: ${grid.columns},
    rows: ${grid.rows},
    heightsBase64:
      ${JSON.stringify(grid.heightsBase64)},
  },`,
  )
  .join("\n")}
];
`;
await writeFile(output, source);
console.log(
  `Wrote ${output} (${(source.length / 1024).toFixed(0)} KiB; ${parsed
    .map((grid) => `${grid.id}=${grid.maxElevationMeters}m`)
    .join(", ")})`,
);
