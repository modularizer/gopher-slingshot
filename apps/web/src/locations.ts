/** Curated offline locations, grouped into selectable game modes. */
import type { GeoPoint } from "@gopher/engine";
import { customDestinationPrefix, customPlaceIds } from "./customPlaces";

export interface Place {
  id: string;
  name: string;
  /** City plus state or country, shown beneath the name. */
  locale?: string;
  point: GeoPoint;
}
const place = (id: string, name: string, locale: string, lat: number, lon: number): Place => ({
  id,
  name,
  locale,
  point: { latitudeDeg: lat, longitudeDeg: lon, heightMeters: 0 },
});
export const places: Place[] = [
  place("nyc", "New York", "New York, New York", 40.7484, -73.9857),
  place("paris", "Eiffel Tower", "Paris, France", 48.8584, 2.2945),
  place("tokyo", "Tokyo Tower", "Tokyo, Japan", 35.6586, 139.7454),
  place("sydney", "Sydney Opera House", "Sydney, Australia", -33.8568, 151.2153),
  place("rio", "Christ the Redeemer", "Rio de Janeiro, Brazil", -22.9519, -43.2105),
  place("rome", "Colosseum", "Rome, Italy", 41.8902, 12.4922),
  place("cairo", "Great Pyramid", "Giza, Egypt", 29.9792, 31.1342),
  place("london", "Big Ben", "London, England", 51.5007, -0.1246),
  place("sf", "Golden Gate Bridge", "San Francisco, California", 37.8199, -122.4783),
  place("dc", "Washington Monument", "Washington, D.C.", 38.8895, -77.0353),
  place("la", "Dodger Stadium", "Los Angeles, California", 34.0739, -118.24),
  place("nyy", "Yankee Stadium", "Bronx, New York", 40.8296, -73.9262),
  place("chi", "Wrigley Field", "Chicago, Illinois", 41.9484, -87.6553),
  place("bos", "Fenway Park", "Boston, Massachusetts", 42.3467, -71.0972),
  place("sea", "T-Mobile Park", "Seattle, Washington", 47.5914, -122.3325),
];
export const modes = [
  { id: "world", name: "Around the World", ids: places.map((p) => p.id) },
  {
    id: "wonders",
    name: "World Wonders",
    ids: ["paris", "rio", "rome", "cairo", "london", "sydney"],
  },
  {
    id: "cities",
    name: "Cities",
    ids: ["nyc", "paris", "tokyo", "sydney", "rio", "rome", "cairo", "london", "sf", "dc"],
  },
  { id: "usa", name: "United States", ids: ["nyc", "sf", "dc", "la", "nyy", "chi", "bos", "sea"] },
  { id: "stadiums", name: "Baseball Stadiums", ids: ["la", "nyy", "chi", "bos", "sea"] },
];
/** "Everyone's locations" games aim every round at one place: the mode id is `each-<place>`. */
export const eachPrefix = "each-";
export const eachModeId = (placeId: string): string => eachPrefix + placeId;
/** The single destination of an everyone's-locations mode, if `modeId` is one. */
export function eachDestination(modeId: string): string | undefined {
  const id = modeId.startsWith(eachPrefix) ? modeId.slice(eachPrefix.length) : undefined;
  return places.some((place) => place.id === id) ? id : undefined;
}
/** A location collection, or the one-place collection behind an everyone's-locations mode. */
export function findMode(modeId: string): { id: string; name: string; ids: string[] } | undefined {
  const known = modes.find(({ id }) => id === modeId);
  if (known) return known;
  const place = places.find(({ id }) => id === eachDestination(modeId));
  if (place) return { id: modeId, name: place.name, ids: [place.id] };
  const custom = modeId.startsWith(customDestinationPrefix) && modeId.length <= 4100;
  const ids = custom ? customPlaceIds(modeId.slice(customDestinationPrefix.length)) : [];
  return ids.length > 0 ? { id: modeId, name: "Custom places", ids } : undefined;
}
/** Launcher travel budgets use SI metres; labels and artwork are presentation data.
 * On upward shots, maxSpeed controls ballistic travel; range controls the downward
 * straight-tunnel budget. These ranges are nominal tiers, not guaranteed landing distances.
 */
export const launchers = [
  {
    id: "grass",
    name: "Grass",
    rangeLabel: "400 yd",
    range: 365.76,
    maxSpeed: 60,
    ballisticCoefficient: 500,
    asset: "slingshots/00a-grass.svg",
  },
  {
    id: "toothpick",
    name: "Toothpick",
    rangeLabel: "1 mile",
    range: 1609.344,
    maxSpeed: 125,
    ballisticCoefficient: 1500,
    asset: "slingshots/00b-toothpick.svg",
  },
  {
    id: "sapling",
    name: "Sapling",
    rangeLabel: "5 miles",
    range: 8046.72,
    maxSpeed: 280,
    ballisticCoefficient: 3000,
    asset: "slingshots/00c-sapling.svg",
  },
  {
    id: "neighborhood",
    name: "Twig",
    rangeLabel: "20 miles",
    range: 32186.88,
    maxSpeed: 560,
    ballisticCoefficient: 5000,
    asset: "slingshots/01-twig.svg",
  },
  {
    id: "region",
    name: "Oak",
    rangeLabel: "100 miles",
    range: 160934.4,
    maxSpeed: 1260,
    ballisticCoefficient: 20000,
    asset: "slingshots/02-oak.svg",
  },
  {
    id: "country",
    name: "Titanium",
    rangeLabel: "500 miles",
    range: 804672,
    maxSpeed: 2800,
    ballisticCoefficient: 50000,
    asset: "slingshots/03-titanium.svg",
  },
  {
    id: "continent",
    name: "Rocket",
    rangeLabel: "2,000 miles",
    range: 3218688,
    maxSpeed: 5500,
    ballisticCoefficient: 80000,
    asset: "slingshots/04-rocket.svg",
  },
  {
    id: "orbital",
    name: "Orbital",
    rangeLabel: "6,000 miles",
    range: 9656064,
    maxSpeed: 7850,
    ballisticCoefficient: 100000,
    asset: "slingshots/04b-orbital.svg",
  },
  {
    id: "planet",
    name: "Planet Buster",
    rangeLabel: "18,000 miles",
    range: 28968192,
    maxSpeed: 10800,
    ballisticCoefficient: 120000,
    asset: "slingshots/05-planet-buster.svg",
  },
] as const;
