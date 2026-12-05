/** A stage in front of a live camera builds no scenery and asks for no panorama. */
import { Scene } from "three";
import { describe, expect, it, vi } from "vitest";
import { prepareStage } from "./stageEnvironment";

function request() {
  return { load: vi.fn(() => new Promise<null>(() => undefined)), show: vi.fn() };
}

describe("prepareStage", () => {
  it("builds only lights, with no background, fog, foreground or photo lookup, when bare", async () => {
    const scene = new Scene();
    const photo = request();
    const stage = prepareStage(scene, false, "street", undefined, photo, true);
    await stage.ready;
    expect(photo.load).not.toHaveBeenCalled();
    expect(scene.background).toBeNull();
    expect(scene.fog).toBeNull();
    expect(scene.children.every((node) => "isLight" in node)).toBe(true);
    expect(() => {
      stage.dispose();
    }).not.toThrow();
  });

  it("looks the panorama up, behind a sky-colored placeholder, when not bare", () => {
    const scene = new Scene();
    const photo = request();
    const stage = prepareStage(scene, false, "street", undefined, photo);
    expect(photo.load).toHaveBeenCalledTimes(1);
    expect(scene.background).not.toBeNull();
    stage.dispose();
  });
});
