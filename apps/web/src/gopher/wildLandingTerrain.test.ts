/** Verify representative land-cover cells and the scored surface override at a coast. */
import { describe, expect, it } from "vitest";
import { wildLandingTerrain, type WildTerrain } from "./wildLandingTerrain";

describe("remote landing terrain", () => {
  const regions: [number, number, number, WildTerrain][] = [
    [0, -140, 0, "ocean"],
    [0, 179.99, 0, "ocean"],
    [0, -180, 0, "ocean"],
    [-3, -63, 40, "forest"],
    [20, 20, 150, "dry"],
    [46, -99, 550, "open"],
    [27.98, 86.92, 7700, "mountain"],
    [-74, 0, 900, "snow"],
  ];
  it.each(regions)(
    "matches (%s, %s, %sm) to %s",
    (latitudeDeg, longitudeDeg, heightMeters, cover) => {
      expect(wildLandingTerrain({ latitudeDeg, longitudeDeg, heightMeters })).toBe(cover);
    },
  );
  it("does not mistake land below sea level for ocean", () => {
    expect(
      wildLandingTerrain(
        { latitudeDeg: 31.32, longitudeDeg: 35.46, heightMeters: -395 },
        "ellipsoid",
      ),
    ).toBe("dry");
  });
  it("prefers positive scored terrain over a coarse MODIS water cell", () => {
    const point = { latitudeDeg: 0, longitudeDeg: -140, heightMeters: 1 };
    expect(wildLandingTerrain(point, "terrain")).toBe("open");
  });
});
