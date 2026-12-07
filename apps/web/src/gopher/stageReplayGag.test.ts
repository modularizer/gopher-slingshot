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

  it("skips even cached gags under memory or render pressure", () => {
    const select = stageReplayGag(() => true);
    expect(select(shot, true, false)?.cameo).toBeUndefined();
    expect(select(shot, true, true)?.cameo).toBeUndefined();
    expect(canPrepareGag({ deviceMemory: 2 }, false, false)).toBe(false);
    expect(canPrepareGag({ connection: { saveData: true } }, false, false)).toBe(false);
    expect(canPrepareGag({}, true, false)).toBe(false);
    expect(canPrepareGag({}, false, true)).toBe(false);
    expect(canPrepareGag({}, false, false)).toBe(true);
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
