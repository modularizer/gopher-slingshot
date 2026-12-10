/** Curated offline locations, grouped into selectable game modes. */
import { customDestinationPrefix, customPlaceIds } from "./customPlaces";
import { placeById } from "./places/catalog";
import { ancient } from "./places/ancient";
import { capitals } from "./places/capitals";
import { castles } from "./places/castles";
import { stateCapitols } from "./places/capitolsUs";
import { landmarks } from "./places/landmarks";
import { landmarksUs } from "./places/landmarksUs";
import { lakes, mountains, nationalParks } from "./places/nature";
import { parliaments } from "./places/parliaments";
import { baseball } from "./places/sportsBaseball";
import { football } from "./places/sportsFootball";
import { soccer } from "./places/sportsSoccer";
import { bridges, towers } from "./places/structures";
import { beaches, libraries, themeParks, vacations } from "./places/travel";
import type { Place } from "./places/place";
import { triviaCategories } from "./places/triviaCategories";
import { triviaIds } from "./places/triviaClues";
import { citiesMixGroups, citiesMixId, worldMixGroups, worldMixId } from "./places/worldMix";

export type { Place } from "./places/place";
export { groupPlaces, placeById, placeGroups, places } from "./places/catalog";

const idsOf = (...lists: readonly (readonly Place[])[]): string[] =>
  lists.flatMap((list) => list.map(({ id }) => id));

/** A named collection of places a game can aim at or launch from. */
export interface Mode {
  id: string;
  name: string;
  ids: string[];
}

export const modes: Mode[] = [
  {
    id: "world",
    name: "Around the World",
    ids: idsOf(landmarks, landmarksUs, ancient, castles, towers, bridges),
  },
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
  {
    id: "usa",
    name: "United States",
    ids: ["nyc", "sf", "dc", "la", "nyy", "chi", "bos", "sea", ...idsOf(landmarksUs)],
  },
  { id: worldMixId, name: "Around the World", ids: worldMixGroups.flatMap(({ ids }) => ids) },
  { id: citiesMixId, name: "Cities", ids: citiesMixGroups.flatMap(({ ids }) => ids) },
  { id: "trivia", name: "Trivia (classic)", ids: triviaIds },
  ...triviaCategories.map(({ id, name, ids }) => ({ id, name: "Trivia · " + name, ids })),
  { id: "stadiums", name: "Baseball Stadiums", ids: idsOf(baseball) },
  { id: "football", name: "Football Stadiums", ids: idsOf(football) },
  { id: "soccer", name: "Soccer Stadiums", ids: idsOf(soccer) },
  { id: "capitols", name: "State Capitols", ids: idsOf(stateCapitols) },
  { id: "parliaments", name: "Parliaments and Congresses", ids: ["london", ...idsOf(parliaments)] },
  { id: "capitals", name: "Capital Cities", ids: idsOf(capitals) },
  { id: "mountains", name: "Mountains", ids: idsOf(mountains) },
  { id: "lakes", name: "Lakes", ids: idsOf(lakes) },
  { id: "beaches", name: "Beaches", ids: idsOf(beaches) },
  { id: "vacations", name: "Vacation Destinations", ids: idsOf(vacations) },
  { id: "libraries", name: "University Libraries", ids: idsOf(libraries) },
  { id: "parks", name: "National Parks", ids: idsOf(nationalParks) },
  { id: "themeparks", name: "Theme Parks", ids: idsOf(themeParks) },
  { id: "ancient", name: "Ancient Sites", ids: idsOf(ancient) },
  { id: "castles", name: "Castles and Palaces", ids: idsOf(castles) },
  { id: "towers", name: "Towers and Skyscrapers", ids: idsOf(towers) },
  { id: "bridges", name: "Bridges", ids: idsOf(bridges) },
];
/** "Everyone's locations" games aim every round at one place: the mode id is `each-<place>`. */
export const eachPrefix = "each-";
export const eachModeId = (placeId: string): string => eachPrefix + placeId;
/** The single destination of an everyone's-locations mode, if `modeId` is one. */
export function eachDestination(modeId: string): string | undefined {
  const id = modeId.startsWith(eachPrefix) ? modeId.slice(eachPrefix.length) : undefined;
  return id !== undefined && placeById(id) ? id : undefined;
}
/** A location collection, or the one-place collection behind an everyone's-locations mode. */
export function findMode(modeId: string): { id: string; name: string; ids: string[] } | undefined {
  const known = modes.find(({ id }) => id === modeId);
  if (known) return known;
  const place = placeById(eachDestination(modeId) ?? "");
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
