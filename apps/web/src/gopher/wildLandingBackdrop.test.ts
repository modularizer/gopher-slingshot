/** Remote art is bounded, locally served, and independent of impact physics. */
import { Group, Scene, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { cinematicContactSeconds } from "./cinematicFlight";
import { oceanLandingImpact } from "./oceanLandingImpact";
import { nearbyLandingRadius, wildLandingBackdrop } from "./wildLandingBackdrop";

describe("remote landing fallback", () => {
  it("retains the error bound and avoids choosing a faraway street for wilderness", () => {
    expect(nearbyLandingRadius(30, "forest")).toBe(30);
    expect(nearbyLandingRadius(4_000, "forest")).toBe(850);
    expect(nearbyLandingRadius(4_000)).toBe(4_000);
  });

  it("uses deterministic distinct open-water looks and the selected land biome", () => {
    const start = { latitudeDeg: -28, longitudeDeg: -133, heightMeters: 0 };
    const first = wildLandingBackdrop("ocean", start);
    expect(wildLandingBackdrop("ocean", start)).toEqual(first);
    expect(wildLandingBackdrop("ocean", { ...start, longitudeDeg: -125 }).href).not.toBe(
      first.href,
    );
    expect(wildLandingBackdrop("dry", start).href).toContain("landing-scenes/dry.webp");
    expect(first.href).toContain("landing-scenes/ocean");
  });

  it("plays the splash at the unchanged contact point, never during descent", () => {
    const scene = new Scene();
    const point = new Vector3(8, 0.19, -5);
    const advance = oceanLandingImpact(scene, point);
    const splash = scene.children[0];
    expect(splash).toBeInstanceOf(Group);
    advance(cinematicContactSeconds - 0.1);
    expect(splash?.visible).toBe(false);
    advance(cinematicContactSeconds + 0.2);
    expect(splash?.visible).toBe(true);
    expect(splash?.position.x).toBe(point.x);
    expect(splash?.position.z).toBe(point.z);
    expect(point.y).toBe(0.19);
    advance(cinematicContactSeconds + 1.5);
    expect(splash?.visible).toBe(false);
  });
});
