/** Every bundled place, grouped by catalog, with lookup by id. */
import { ancient } from "./ancient";
import { capitals } from "./capitals";
import { castles } from "./castles";
import { stateCapitols } from "./capitolsUs";
import { landmarks } from "./landmarks";
import { landmarksUs } from "./landmarksUs";
import { lakes, mountains, nationalParks } from "./nature";
import { newWorldCities } from "./newWorldCities";
import { parliaments } from "./parliaments";
import type { Place } from "./place";
import { baseball } from "./sportsBaseball";
import { football } from "./sportsFootball";
import { soccer } from "./sportsSoccer";
import { bridges, towers } from "./structures";
import { beaches, libraries, themeParks, vacations } from "./travel";

export interface PlaceGroup {
  name: string;
  places: readonly Place[];
}

/** Catalogs in the order pickers list them. A place belongs to exactly one group. */
export const placeGroups: readonly PlaceGroup[] = [
  { name: "World landmarks", places: landmarks },
  { name: "US landmarks", places: landmarksUs },
  { name: "Ancient sites", places: ancient },
  { name: "Castles and palaces", places: castles },
  { name: "Towers and skyscrapers", places: towers },
  { name: "Bridges", places: bridges },
  { name: "Mountains", places: mountains },
  { name: "Lakes", places: lakes },
  { name: "National parks", places: nationalParks },
  { name: "Beaches", places: beaches },
  { name: "Vacation destinations", places: vacations },
  { name: "Theme parks", places: themeParks },
  { name: "University libraries", places: libraries },
  { name: "Baseball stadiums", places: baseball },
  { name: "Football stadiums", places: football },
  { name: "Soccer stadiums", places: soccer },
  { name: "State capitols", places: stateCapitols },
  { name: "Parliaments and congresses", places: parliaments },
  { name: "Capital cities", places: capitals },
  { name: "More world cities", places: newWorldCities },
];

export const places: Place[] = placeGroups.flatMap(({ places: group }) => [...group]);

const byId = new Map(places.map((place) => [place.id, place]));

/** The bundled place with this id, if any. */
export function placeById(id: string): Place | undefined {
  return byId.get(id);
}

/** The given places under their catalog's name, in catalog order; empty groups are dropped. */
export function groupPlaces(list: readonly Place[]): PlaceGroup[] {
  const wanted = new Set(list.map(({ id }) => id));
  return placeGroups
    .map(({ name, places: group }) => ({ name, places: group.filter(({ id }) => wanted.has(id)) }))
    .filter(({ places: group }) => group.length > 0);
}
