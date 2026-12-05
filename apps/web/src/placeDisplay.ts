/**
 * How much of each round's places the aim screen shows. The defaults show everything, as the game
 * always has; a game can hide the city and country, or hide the destination entirely behind a
 * picture of it so that finding where it is becomes part of the game.
 */
import type { Place } from "./locations";
import type { RoomState } from "./room";

/** `full`: name with city, state or country. `name`: the name alone. `pano`: a picture, no text. */
export type TargetDetail = "full" | "name" | "pano";
/** `full`: name with city, state or country. `name`: the name alone. */
export type OriginDetail = "full" | "name";

export interface PlaceDisplay {
  target: TargetDetail;
  origin: OriginDetail;
}

export const defaultPlaceDisplay: PlaceDisplay = { target: "full", origin: "full" };

export const targetDetailChoices: { id: TargetDetail; label: string }[] = [
  { id: "full", label: "Name, city and country" },
  { id: "name", label: "Name only" },
  { id: "pano", label: "A picture, no name" },
];

export const originDetailChoices: { id: OriginDetail; label: string }[] = [
  { id: "full", label: "Name, city and country" },
  { id: "name", label: "Name only" },
];

export function isPlaceDisplay(value: unknown): value is PlaceDisplay {
  if (typeof value !== "object" || value === null) return false;
  const { target, origin } = value as Record<string, unknown>;
  return (
    (target === "full" || target === "name" || target === "pano") &&
    (origin === "full" || origin === "name")
  );
}

/** The room's display settings, with the defaults for a room that never set any. */
export function placeDisplayOf(state: Pick<RoomState, "placeDisplay">): PlaceDisplay {
  return state.placeDisplay ?? defaultPlaceDisplay;
}

/** The city, state or country line of a place, or undefined when the setting hides it. */
export function shownLocale(place: Place, detail: TargetDetail | OriginDetail): string | undefined {
  return detail === "full" ? place.locale : undefined;
}

/** Change the display settings; only in the lobby, and only to a valid value. */
export function configurePlaceDisplay(state: RoomState, display: PlaceDisplay): RoomState {
  const current = placeDisplayOf(state);
  if (
    state.phase !== "lobby" ||
    !isPlaceDisplay(display) ||
    (current.target === display.target && current.origin === display.origin)
  )
    return state;
  return { ...state, placeDisplay: display, revision: state.revision + 1 };
}
