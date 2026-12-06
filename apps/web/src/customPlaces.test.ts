/** Custom places in the address: blob codec, ids and limits. */
import { describe, expect, it } from "vitest";
import {
  customPlaceId,
  decodeCustomPlaces,
  encodeCustomPlaces,
  resolveCustomPlace,
  type CustomPlace,
} from "./customPlaces";
import { parseGame, settingsFor, gameOf } from "./games";
import { resolveOrigin, roundOriginIds, validOriginId } from "./launchOrigins";
import { findMode } from "./locations";

const lisbon: CustomPlace = {
  name: "Praça do Comércio",
  city: "Lisbon",
  country: "Portugal",
  lat: 38.7075,
  lng: -9.1364,
};
const reykjavik: CustomPlace = {
  name: "Hallgrímskirkja",
  city: "Reykjavík",
  lat: 64.1417,
  lng: -21.9266,
};
const nuuk: CustomPlace = { name: "Nuuk", country: "Greenland", lat: 64.1835, lng: -51.7216 };

describe("custom place blobs", () => {
  it("round-trips a list, accents included, as url-safe base64", () => {
    const blob = encodeCustomPlaces([lisbon, reykjavik]);
    expect(blob).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(decodeCustomPlaces(blob)).toEqual([lisbon, reykjavik]);
  });

  it("refuses anything that is not a valid list of places", () => {
    const bad = (value: unknown): string => encodeCustomPlaces(value as CustomPlace[]);
    expect(decodeCustomPlaces("")).toBeUndefined();
    expect(decodeCustomPlaces("not base64!")).toBeUndefined();
    expect(decodeCustomPlaces(bad([]))).toBeUndefined();
    expect(decodeCustomPlaces(bad({ name: "x" }))).toBeUndefined();
    expect(decodeCustomPlaces(bad([{ name: "x", lat: 91, lng: 0 }]))).toBeUndefined();
    expect(decodeCustomPlaces(bad([{ name: "x", lat: 0, lng: 181 }]))).toBeUndefined();
    expect(decodeCustomPlaces(bad([{ name: "", lat: 0, lng: 0 }]))).toBeUndefined();
    expect(decodeCustomPlaces(bad([{ name: "x".repeat(61), lat: 0, lng: 0 }]))).toBeUndefined();
    expect(
      decodeCustomPlaces(bad(Array.from({ length: 11 }, () => ({ name: "x", lat: 0, lng: 0 })))),
    ).toBeUndefined();
  });

  it("gives each place a self-describing id that every peer resolves identically", () => {
    const id = customPlaceId(lisbon);
    const place = resolveOrigin(id);
    expect(place?.name).toBe("Praça do Comércio");
    expect(place?.locale).toBe("Lisbon, Portugal");
    expect(place?.point.latitudeDeg).toBeCloseTo(38.7075, 4);
    expect(validOriginId(id)).toBe(true);
    expect(resolveCustomPlace("cp:%%%")).toBeUndefined();
  });
});

describe("custom games", () => {
  const origins = encodeCustomPlaces([lisbon, reykjavik]);
  const targets = encodeCustomPlaces([nuuk]);

  it("accepts blobs for origins and destinations, with rounds", () => {
    expect(parseGame(origins, targets, 4)).toEqual({ origins, targets, rounds: 4 });
    expect(parseGame("me", targets)).toEqual({ origins: "me", targets });
    expect(parseGame("garbage", targets)).toBeUndefined();
    expect(parseGame("each", targets)).toBeUndefined();
  });

  it("maps to room settings and back", () => {
    const settings = settingsFor({ origins, targets, rounds: 4 }, "photo-times-square");
    expect(settings.modeId.startsWith("cu:")).toBe(true);
    expect(settings.originId.startsWith("cs:")).toBe(true);
    expect(settings.allowPlayerOrigins).toBe(false);
    expect(findMode(settings.modeId)?.ids).toEqual([customPlaceId(nuuk)]);
    expect(validOriginId(settings.originId)).toBe(true);
    expect(gameOf({ ...settings, rounds: 4 })).toEqual({
      origins,
      targets,
      rounds: 4,
      difficulty: "easy",
    });
  });

  it("rotates custom origins in the order given, never on top of the target", () => {
    const set = "cs:" + origins;
    const ids = roundOriginIds(
      set,
      [customPlaceId(nuuk), customPlaceId(nuuk), customPlaceId(nuuk)],
      1,
    );
    expect(ids).toEqual([customPlaceId(lisbon), customPlaceId(reykjavik), customPlaceId(lisbon)]);
  });
});
