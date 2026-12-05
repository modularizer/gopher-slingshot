/** The bundled place catalogs are consistent data: unique, in range, and every mode resolves. */
import { describe, expect, it } from "vitest";
import { findMode, modes, places, placeById, placeGroups, groupPlaces } from "../locations";

describe("place catalog", () => {
  it("has a large, varied catalog", () => {
    expect(places.length).toBeGreaterThan(500);
    expect(placeGroups.length).toBeGreaterThanOrEqual(15);
  });

  it("gives every place a unique, URL-safe id and a real position", () => {
    const seen = new Set<string>();
    for (const { id, name, locale, point } of places) {
      expect(id).toMatch(/^[a-z0-9][a-z0-9-]{0,62}$/);
      expect(seen.has(id), `duplicate id ${id}`).toBe(false);
      seen.add(id);
      expect(name.length, id).toBeGreaterThan(0);
      expect(locale?.length ?? 0, id).toBeGreaterThan(0);
      expect(Math.abs(point.latitudeDeg), id).toBeLessThanOrEqual(90);
      expect(Math.abs(point.longitudeDeg), id).toBeLessThanOrEqual(180);
      expect(point.latitudeDeg === 0 && point.longitudeDeg === 0, id).toBe(false);
    }
  });

  it("has no two places on top of each other, which would be one place listed twice", () => {
    const rounded = new Map<string, string>();
    for (const { id, point } of places) {
      const key = `${point.latitudeDeg.toFixed(3)},${point.longitudeDeg.toFixed(3)}`;
      expect(rounded.get(key), `${id} repeats ${rounded.get(key) ?? ""}`).toBeUndefined();
      rounded.set(key, id);
    }
  });

  it("finds every place by id and groups any subset under its catalog", () => {
    for (const place of places) expect(placeById(place.id)).toBe(place);
    expect(placeById("not-a-place")).toBeUndefined();
    const subset = ["paris", "mlb-mets", "city-oslo"].map((id) => placeById(id) ?? places[0]);
    expect(groupPlaces(subset as typeof places).map(({ name }) => name)).toEqual([
      "World landmarks",
      "Baseball stadiums",
      "Capital cities",
    ]);
  });
});

describe("game modes", () => {
  it("lists only known places, each at most once, with enough to play ten rounds", () => {
    for (const mode of modes) {
      expect(new Set(mode.ids).size, mode.id).toBe(mode.ids.length);
      for (const id of mode.ids) expect(placeById(id), `${mode.id}: ${id}`).toBeDefined();
    }
    for (const mode of modes.filter(({ id }) => id !== "wonders")) {
      expect(mode.ids.length, mode.id).toBeGreaterThanOrEqual(10);
    }
  });

  it("keeps the ids and names that older links use", () => {
    const names = Object.fromEntries(modes.map(({ id, name }) => [id, name]));
    expect(names).toMatchObject({
      world: "Around the World",
      wonders: "World Wonders",
      cities: "Cities",
      usa: "United States",
      stadiums: "Baseball Stadiums",
    });
    expect(findMode("each-paris")?.ids).toEqual(["paris"]);
  });

  it("covers the requested collections", () => {
    const sizes = Object.fromEntries(modes.map(({ id, ids }) => [id, ids.length]));
    expect(sizes.stadiums).toBe(30);
    expect(sizes.football).toBeGreaterThanOrEqual(30);
    expect(sizes.soccer).toBeGreaterThanOrEqual(30);
    expect(sizes.capitols).toBe(50);
    for (const id of ["parliaments", "capitals", "mountains", "lakes", "beaches", "vacations"]) {
      expect(sizes[id], id).toBeGreaterThanOrEqual(30);
    }
    expect(sizes.libraries).toBeGreaterThanOrEqual(25);
  });
});
