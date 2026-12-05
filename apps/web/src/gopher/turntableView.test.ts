/** Zoom and pan keep the wardrobe framed and anchored under the pointer. */
import { describe, expect, it } from "vitest";
import { idleView, maxZoom, panView, wheelFactor, zoomAt } from "./turntableView";

describe("turntable view", () => {
  it("keeps the point under the pointer fixed while zooming", () => {
    const next = zoomAt(idleView, 0.5, -0.25, 2);
    expect(next.zoom).toBe(2);
    expect(next.zoom * 0.5 + next.x).toBeCloseTo(0.5);
    expect(next.zoom * -0.25 + next.y).toBeCloseTo(-0.25);
  });
  it("limits zoom and never lets the picture leave the frame", () => {
    expect(zoomAt(idleView, 0, 0, 100).zoom).toBe(maxZoom);
    expect(zoomAt(idleView, 0, 0, 0.01)).toEqual(idleView);
    const zoomed = zoomAt(idleView, 0, 0, 2);
    expect(panView(zoomed, 5, -5)).toEqual({ zoom: 2, x: 1, y: -1 });
  });
  it("returns to the home framing when zoomed out", () => {
    expect(zoomAt(panView(zoomAt(idleView, 0.9, 0.9, 3), 1, 1), 0, 0, 0.1)).toEqual(idleView);
  });
  it("scrolls up to zoom in and normalizes line-mode wheels", () => {
    expect(wheelFactor(-100, 0)).toBeGreaterThan(1);
    expect(wheelFactor(100, 0)).toBeLessThan(1);
    expect(wheelFactor(-1, 1)).toBeCloseTo(wheelFactor(-16, 0));
  });
});
