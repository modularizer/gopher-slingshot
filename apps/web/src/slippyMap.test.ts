/** Web-Mercator tile math round trips and tile coverage. */
import { describe, expect, it } from "vitest";
import {
  fromViewport,
  fromWorldPixel,
  satelliteTileUrl,
  tileSize,
  toViewport,
  toWorldPixel,
  visibleTiles,
} from "./slippyMap";

const here = { latitudeDeg: 47.6205, longitudeDeg: -122.3493 };

describe("slippy map", () => {
  it("puts the equator and antimeridian at the world's middle", () => {
    expect(toWorldPixel({ latitudeDeg: 0, longitudeDeg: 0 }, 1)).toEqual({
      x: tileSize,
      y: tileSize,
    });
  });

  it("round-trips a point through world pixels", () => {
    const back = fromWorldPixel(toWorldPixel(here, 17), 17);
    expect(back.latitudeDeg).toBeCloseTo(here.latitudeDeg, 9);
    expect(back.longitudeDeg).toBeCloseTo(here.longitudeDeg, 9);
  });

  it("maps the viewport centre to the map centre", () => {
    expect(toViewport(here, here, 16, 400, 300)).toEqual({ x: 200, y: 150 });
    const back = fromViewport({ x: 200, y: 150 }, here, 16, 400, 300);
    expect(back.latitudeDeg).toBeCloseTo(here.latitudeDeg, 9);
  });

  it("covers the viewport with tiles that all exist", () => {
    const tiles = visibleTiles(here, 16, 400, 300);
    expect(tiles.length).toBeGreaterThanOrEqual(4);
    expect(tiles.every((tile) => tile.y >= 0 && tile.y < 2 ** 16)).toBe(true);
    expect(tiles.some((tile) => tile.left <= 0 && tile.top <= 0)).toBe(true);
  });

  it("wraps tile columns across the antimeridian", () => {
    const tiles = visibleTiles({ latitudeDeg: 0, longitudeDeg: 179.99 }, 3, 600, 100);
    expect(tiles.every((tile) => tile.x >= 0 && tile.x < 8)).toBe(true);
  });

  it("names tiles z/y/x", () => {
    expect(satelliteTileUrl(5, 7, 11)).toMatch(/\/tile\/5\/11\/7$/);
  });
});
