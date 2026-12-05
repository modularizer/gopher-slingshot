/** Place display settings: defaults show everything, and the setting travels as a validated event. */
import { describe, expect, it } from "vitest";
import {
  configurePlaceDisplay,
  defaultPlaceDisplay,
  isPlaceDisplay,
  placeDisplayOf,
  shownLocale,
} from "./placeDisplay";
import { createRoom, startRoom } from "./room";
import { validEvent } from "./roomEventWire";
import { foldRoom, nextEvent } from "./roomLog";
import { placeById } from "./locations";
import { settingsEvents } from "./roomSettingsEvents";
import { decodePeerMessage } from "./peerValidation";

const host = "host11111111";
const lobby = () => createRoom("DISPLAYROOM", host, "Host");

describe("place display settings", () => {
  it("shows everything by default, as the game always has", () => {
    expect(defaultPlaceDisplay).toEqual({ target: "full", origin: "full" });
    expect(placeDisplayOf(lobby())).toEqual(defaultPlaceDisplay);
    const paris = placeById("paris");
    if (!paris) throw new Error("no place");
    expect(shownLocale(paris, "full")).toBe("Paris, France");
    expect(shownLocale(paris, "name")).toBeUndefined();
    expect(shownLocale(paris, "pano")).toBeUndefined();
  });

  it("changes in the lobby only, ignores no-ops and bad values", () => {
    const room = lobby();
    const set = configurePlaceDisplay(room, { target: "pano", origin: "name" });
    expect(placeDisplayOf(set)).toEqual({ target: "pano", origin: "name" });
    expect(set.revision).toBe(room.revision + 1);
    expect(configurePlaceDisplay(set, { target: "pano", origin: "name" })).toBe(set);
    expect(configurePlaceDisplay(room, { target: "hologram" } as never)).toBe(room);
    expect(configurePlaceDisplay(room, defaultPlaceDisplay)).toBe(room);
    const playing = startRoom(set, 5);
    expect(playing.phase).toBe("aim");
    expect(configurePlaceDisplay(playing, defaultPlaceDisplay)).toBe(playing);
    expect(placeDisplayOf(playing)).toEqual({ target: "pano", origin: "name" });
  });

  it("validates shape", () => {
    expect(isPlaceDisplay({ target: "name", origin: "full" })).toBe(true);
    for (const bad of [null, {}, { target: "pano", origin: "pano" }, { target: "full" }, "full"]) {
      expect(isPlaceDisplay(bad)).toBe(false);
    }
  });

  it("travels as an event every peer folds the same way, and only changed settings are sent", () => {
    const from = lobby();
    expect(settingsEvents(from, from)).toEqual([]);
    const to = configurePlaceDisplay(from, { target: "name", origin: "full" });
    const events = settingsEvents(from, to);
    expect(events).toEqual([
      { kind: "place-display", display: { target: "name", origin: "full" } },
    ]);
    const body = events[0];
    if (!body) throw new Error("no event");
    const hello = nextEvent([], host, { kind: "hello", name: "Host", spectator: false }, 1);
    const change = nextEvent([hello], host, body, 2);
    expect(validEvent(change)).toBe(true);
    expect(
      validEvent({ ...change, body: { kind: "place-display", display: { target: "x" } } }),
    ).toBe(false);
    const folded = foldRoom("DISPLAYROOM", [hello, change]);
    expect(folded && placeDisplayOf(folded)).toEqual({ target: "name", origin: "full" });
    const read = (value: object) =>
      decodePeerMessage("GS1:" + JSON.stringify({ kind: "state", value }));
    expect(read(to)).toMatchObject({ kind: "state", value: { placeDisplay: { target: "name" } } });
    expect(read({ ...to, placeDisplay: { target: "x", origin: "full" } })).toBeNull();
  });
});
