/** Deterministic US Standard Atmosphere density and an ECEF wind-field port. */
import type { EcefVector } from "./geometry";

/** Air density provider; height is geodetic height above the WGS84 ellipsoid in meters. */
export interface Atmosphere {
  readonly id: string;
  readonly version: string;
  densityKgPerM3(heightMeters: number): number;
}

/** Wind provider in Earth-fixed coordinates; the browser and host must freeze the same field. */
export interface WindField {
  readonly id: string;
  readonly version: string;
  windEcefMps(positionEcef: EcefVector, timeSeconds: number): EcefVector;
}

interface LayerDefinition {
  baseHeightMeters: number;
  baseTemperatureKelvin: number;
  lapseRateKelvinPerMeter: number;
}
interface Layer extends LayerDefinition {
  basePressurePascals: number;
}

const R_SPECIFIC_AIR = 287.05287;
const G0 = 9.80665;
const EARTH_RADIUS_FOR_GEOPOTENTIAL = 6356766;
const TOP_OF_MODEL_METERS = 84852;
const UPPER_SCALE_HEIGHT_METERS = 6000;
const DEFINITIONS: readonly LayerDefinition[] = [
  { baseHeightMeters: 0, baseTemperatureKelvin: 288.15, lapseRateKelvinPerMeter: -0.0065 },
  { baseHeightMeters: 11000, baseTemperatureKelvin: 216.65, lapseRateKelvinPerMeter: 0 },
  { baseHeightMeters: 20000, baseTemperatureKelvin: 216.65, lapseRateKelvinPerMeter: 0.001 },
  { baseHeightMeters: 32000, baseTemperatureKelvin: 228.65, lapseRateKelvinPerMeter: 0.0028 },
  { baseHeightMeters: 47000, baseTemperatureKelvin: 270.65, lapseRateKelvinPerMeter: 0 },
  { baseHeightMeters: 51000, baseTemperatureKelvin: 270.65, lapseRateKelvinPerMeter: -0.0028 },
  { baseHeightMeters: 71000, baseTemperatureKelvin: 214.65, lapseRateKelvinPerMeter: -0.002 },
];

function buildLayers(): Layer[] {
  const layers: Layer[] = [];
  for (const [index, definition] of DEFINITIONS.entries()) {
    if (index === 0) {
      layers.push({ ...definition, basePressurePascals: 101325 });
      continue;
    }
    const previous = layers[index - 1];
    if (!previous) throw new Error("Atmosphere layer definition is incomplete");
    const thickness = definition.baseHeightMeters - previous.baseHeightMeters;
    const basePressurePascals =
      previous.lapseRateKelvinPerMeter === 0
        ? previous.basePressurePascals *
          Math.exp((-G0 * thickness) / (R_SPECIFIC_AIR * previous.baseTemperatureKelvin))
        : previous.basePressurePascals *
          Math.pow(
            (previous.baseTemperatureKelvin + previous.lapseRateKelvinPerMeter * thickness) /
              previous.baseTemperatureKelvin,
            -G0 / (previous.lapseRateKelvinPerMeter * R_SPECIFIC_AIR),
          );
    layers.push({ ...definition, basePressurePascals });
  }
  return layers;
}

const LAYERS = buildLayers();

function geometricToGeopotential(heightMeters: number): number {
  return (
    (EARTH_RADIUS_FOR_GEOPOTENTIAL * heightMeters) / (EARTH_RADIUS_FOR_GEOPOTENTIAL + heightMeters)
  );
}

function pressureAt(layer: Layer, heightMeters: number): number {
  const delta = heightMeters - layer.baseHeightMeters;
  if (layer.lapseRateKelvinPerMeter === 0)
    return (
      layer.basePressurePascals *
      Math.exp((-G0 * delta) / (R_SPECIFIC_AIR * layer.baseTemperatureKelvin))
    );
  const temperature = layer.baseTemperatureKelvin + layer.lapseRateKelvinPerMeter * delta;
  return (
    layer.basePressurePascals *
    Math.pow(
      temperature / layer.baseTemperatureKelvin,
      -G0 / (layer.lapseRateKelvinPerMeter * R_SPECIFIC_AIR),
    )
  );
}

function densityAtHeight(heightMeters: number): number {
  if (!Number.isFinite(heightMeters)) throw new RangeError("Altitude must be finite");
  const geometric = Math.max(0, heightMeters);
  const geopotential = geometricToGeopotential(geometric);
  if (geopotential >= TOP_OF_MODEL_METERS) {
    const layer = LAYERS.at(-1);
    if (!layer) throw new Error("Atmosphere layers are missing");
    const topTemperature =
      layer.baseTemperatureKelvin +
      layer.lapseRateKelvinPerMeter * (TOP_OF_MODEL_METERS - layer.baseHeightMeters);
    const topDensity = pressureAt(layer, TOP_OF_MODEL_METERS) / (R_SPECIFIC_AIR * topTemperature);
    return topDensity * Math.exp(-(geopotential - TOP_OF_MODEL_METERS) / UPPER_SCALE_HEIGHT_METERS);
  }
  let selected = LAYERS[0];
  for (const layer of LAYERS) {
    if (geopotential >= layer.baseHeightMeters) selected = layer;
  }
  if (!selected) throw new Error("Atmosphere layer is missing");
  const temperature =
    selected.baseTemperatureKelvin +
    selected.lapseRateKelvinPerMeter * (geopotential - selected.baseHeightMeters);
  const density = pressureAt(selected, geopotential) / (R_SPECIFIC_AIR * temperature);
  return Number.isFinite(density) && density >= 0 ? density : 0;
}

/** US Standard Atmosphere 1976 piecewise model with an exponential upper tail. */
export const standardAtmosphere: Atmosphere = {
  id: "us-standard-atmosphere-1976",
  version: "1",
  densityKgPerM3: densityAtHeight,
};

/** Zero-density atmosphere, useful for comparing vacuum and air models. */
export const vacuumAtmosphere: Atmosphere = {
  id: "vacuum",
  version: "1",
  densityKgPerM3: () => 0,
};

/** Still air adapter; useful when a wind field is explicitly requested but inactive. */
export const stillAir: WindField = {
  id: "still-air",
  version: "1",
  windEcefMps: () => [0, 0, 0],
};

/** Constant ECEF wind adapter for tests, scenarios and future weather adapters. */
export function constantWindEcef(
  windEcef: EcefVector,
  id = "constant-wind",
  version = "1",
): WindField {
  if (!windEcef.every(Number.isFinite)) throw new RangeError("Wind must be finite");
  const frozen: EcefVector = [windEcef[0], windEcef[1], windEcef[2]];
  return { id, version, windEcefMps: () => frozen };
}
