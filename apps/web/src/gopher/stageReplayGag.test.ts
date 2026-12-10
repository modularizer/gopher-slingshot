/** Optional gag downloads cannot block or restart the scored replay. */
import { describe, expect, it, vi } from "vitest";
import { BoxGeometry, Group, Mesh, MeshBasicMaterial } from "three";
import { mountOptionalGag } from "../sponsors/mountOptionalGag";
import { stageReplayGag } from "./stageReplayGag";
import type { LaunchPresentation } from "./launchPresentation";
import { canPrepareGag } from "../sponsors/gagBudget";
import { optionalFactory } from "../sponsors/optionalReplayGags";

const shot: LaunchPresentation = {
  launcher: "planet",
  power: 1,
  elevation: 24,
  mode: "flight",
  cameo: "fizz",
};

describe("optional replay gag gate", () => {
  it("holds the normal shot until a ready gag can be selected at handoff", () => {
    const ready = vi.fn(() => true);
    const select = stageReplayGag(ready);
    const opening = select(shot, false, true);
    expect(opening?.cameo).toBeUndefined();
    expect(opening?.power).toBe(shot.power);
    expect(ready).not.toHaveBeenCalled();
    expect(select(shot, true, true)).toBe(shot);
  });

  it("never switches a normal flight to a late gag, but a new flight can select it", () => {
    let loaded = false;
    const select = stageReplayGag(() => loaded);
    const normal = select(shot, true, true);
    loaded = true;
    expect(normal?.cameo).toBeUndefined();
    expect(select(shot, true, true)).toBe(normal);
    const next = { ...shot };
    expect(select(next, true, true)).toBe(next);
  });

  it("skips cached gags if the device or user settings disallow them", () => {
    const select = stageReplayGag(() => true);
    expect(select(shot, true, false)?.cameo).toBeUndefined();
    expect(select(shot, true, true)?.cameo).toBeUndefined();
    expect(canPrepareGag({ deviceMemory: 2 }, false, false)).toBe(false);
    expect(canPrepareGag({ connection: { saveData: true } }, false, false)).toBe(false);
    expect(canPrepareGag({}, true, false)).toBe(false);
    expect(canPrepareGag({}, false, true)).toBe(false);
    expect(canPrepareGag({}, false, false)).toBe(true);
  });

  it("uses a ready lightweight act rather than dropping all gags under render pressure", () => {
    const heavy: LaunchPresentation = { ...shot, cameo: "window-seat", fallbackCameo: "fizz" };
    const ready = vi.fn(() => true);
    const select = stageReplayGag(ready);
    const chosen = select(heavy, true, true, true);
    expect(chosen?.cameo).toBe("fizz");
    expect(ready).toHaveBeenCalledExactlyOnceWith("fizz");
    expect(select(heavy, true, true, false)).toBe(chosen);
    expect(stageReplayGag(ready)(shot, true, true, true)).toBe(shot);
  });

  it("uses a prepared fallback when a primary download misses the handoff", () => {
    const heavy: LaunchPresentation = { ...shot, cameo: "window-seat", fallbackCameo: "fizz" };
    const ready = vi.fn((id) => id === "fizz");
    expect(stageReplayGag(ready)(heavy, true, true)?.cameo).toBe("fizz");
    expect(stageReplayGag(ready)(heavy, true, false)?.cameo).toBeUndefined();
  });

  it("plays the built-in scene when the browser disables optional downloads", () => {
    const mapShot: LaunchPresentation = { ...shot, builtInCameo: "flight-pocket-map" };
    const ready = vi.fn(() => false);
    const select = stageReplayGag(ready);
    expect(select(mapShot, true, true, true, false)?.cameo).toBe("flight-pocket-map");
    expect(ready).not.toHaveBeenCalled();
    expect(stageReplayGag(ready)(mapShot, true, false)?.cameo).toBeUndefined();
    const fallbackOnly = { ...mapShot, cameo: undefined };
    expect(stageReplayGag(ready)(fallbackOnly, false, true)?.cameo).toBeUndefined();
    expect(stageReplayGag(ready)(fallbackOnly, true, true)?.cameo).toBe("flight-pocket-map");
  });

  it("preserves a landing act when adding an independently ready flight gag", () => {
    const dual = { ...shot, cameo: "anthill", journeyCameo: "fizz" } as const;
    expect(stageReplayGag(() => true)(dual, true, true)).toBe(dual);
    expect(stageReplayGag((id) => id === "anthill")(dual, true, true)).toMatchObject({
      cameo: "anthill",
      journeyCameo: "flight-pocket-map",
    });
    const dig = { ...dual, mode: "tunnel", journeyCameo: "tunnel-work-crew" } as const;
    expect(stageReplayGag((id) => id === "anthill")(dig, true, true)).toMatchObject({
      cameo: "anthill",
      journeyCameo: undefined,
    });
  });

  it("leaves the original midflight gag in place without stacking another one", () => {
    const dual = { ...shot, journeyCameo: "carry-on-bird" } as const;
    expect(stageReplayGag(() => true)(dual, true, true)).toMatchObject({
      cameo: "fizz",
      journeyCameo: undefined,
    });
  });

  it("never starts the dinosaur pair for a water or unknown landing", () => {
    for (const arrivalTerrain of ["ocean", undefined] as const) {
      const proposed = {
        ...shot,
        cameo: undefined,
        journeyCameo: "dinosaur-carry",
        arrivalTerrain,
      } as LaunchPresentation;
      const ready = vi.fn(() => true);
      const picked = stageReplayGag(ready)(proposed, true, true);
      expect(picked?.journeyCameo).toBe("flight-pocket-map");
      expect(ready).not.toHaveBeenCalled();
    }
  });

  it("cleans up a broken prop without removing the standing scene", () => {
    const root = new Group();
    const chair = new Group();
    const geometry = new BoxGeometry();
    const material = new MeshBasicMaterial();
    const disposeGeometry = vi.spyOn(geometry, "dispose");
    const disposeMaterial = vi.spyOn(material, "dispose");
    root.add(chair);
    const failed = mountOptionalGag<Mesh>(() => {
      root.add(new Mesh(geometry, material));
      throw new Error("allocation failed");
    }, root);
    expect(failed).toBeUndefined();
    expect(root.children).toEqual([chair]);
    expect(disposeGeometry).toHaveBeenCalledOnce();
    expect(disposeMaterial).toHaveBeenCalledOnce();
  });

  it("shares one preparation and treats missing code as a recoverable miss", async () => {
    const load = vi.fn<() => Promise<string>>();
    load.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce("factory");
    const asset = optionalFactory(load);
    expect(asset.peek()).toBeUndefined();
    const first = asset.prepare();
    expect(asset.prepare()).toBe(first);
    await expect(first).resolves.toBeUndefined();
    expect(load).toHaveBeenCalledTimes(1);
    expect(asset.peek()).toBeUndefined();
    await expect(asset.prepare()).resolves.toBe("factory");
    await expect(asset.prepare()).resolves.toBe("factory");
    expect(load).toHaveBeenCalledTimes(2);
  });
});
