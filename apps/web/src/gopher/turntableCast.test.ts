/** Detail changes preserve the starter and the seat that is already on screen. */
import { Group } from "three";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { GopherModel } from "./gopherModel";
import { castTurntable } from "./turntableCast";
import { costumes } from "./costumes";
import { starterStageAsset } from "./stageAssets";

const { loader, cue } = vi.hoisted(() => ({ loader: vi.fn(), cue: vi.fn() }));
vi.mock("../audio/gameAudio", () => ({ playCue: cue }));
vi.mock("./gopherModel", () => ({ loadGopher: loader }));

function model() {
  return { root: new Group(), pose: vi.fn(), dispose: vi.fn() } as unknown as GopherModel;
}

describe("turntable cast", () => {
  beforeEach(() => {
    loader.mockReset();
    cue.mockClear();
  });

  it("wobbles visible gophers together and settles without disturbing the stage", async () => {
    const slots = Array.from({ length: 4 }, () => new Group());
    const work = Array.from({ length: 4 }, () => Promise.resolve(model()));
    loader.mockImplementation(() => work.shift());
    const cast = castTurntable(slots, vi.fn(), () => true);
    cast.startStarters([0, 1, 2]);
    await Promise.resolve();
    cast.startStarters([3]);
    await Promise.resolve();
    for (const index of [0, 1, 2]) cast.show(index, true);
    const hidden = slots[2];
    if (!hidden) throw new Error("Missing hidden seat fixture");
    hidden.visible = false;
    const rotations = () => slots.map((slot) => slot.children[0]?.rotation.z);
    const frame = (shake: number, reduced = false) =>
      cast.animate(0, 100, 0, 0.032, false, reduced, shake);

    expect(frame(0.15)).toBe(true);
    const [front, neighbor] = rotations();
    expect(front).toBeGreaterThan(0.08);
    expect(neighbor).toBeGreaterThan(front ?? 0);
    expect(rotations().slice(2)).toEqual([0, 0]);
    expect(slots.map((slot) => slot.rotation.z)).toEqual([0, 0, 0, 0]);

    frame(-0.04);
    expect(rotations()[0]).toBeLessThan(0);
    expect(frame(0)).toBe(true);
    expect(rotations()).toEqual([0, 0, 0, 0]);
    expect(frame(0)).toBe(false);
    expect(frame(0.15, true)).toBe(false);
    expect(rotations()).toEqual([0, 0, 0, 0]);
    cast.dispose();
  });

  it("clicks once when a fast spin settles, but not during small nudges or reduced motion", () => {
    const cast = castTurntable([], vi.fn(), () => true);
    const frame = (turning: number, reduced = false) =>
      cast.animate(0, 100, turning, 0.032, false, reduced, 0);
    frame(1.2);
    frame(0.1);
    frame(5, true);
    frame(0, true);
    expect(cue).not.toHaveBeenCalled();
    frame(-5);
    frame(-1);
    expect(cue).not.toHaveBeenCalled();
    frame(-0.3);
    frame(0);
    expect(cue.mock.calls).toEqual([["turntable_stop", { gain: 0.46 }]]);
    cast.dispose();
  });

  it("uses a different selection cue for every built-in gopher (including unlocks)", async () => {
    const slots = costumes.map(() => new Group());
    loader.mockImplementation(() => Promise.resolve(model()));
    const cast = castTurntable(slots, vi.fn(), () => true);
    for (const index of costumes.keys()) {
      cast.startStarters([index]);
      await Promise.resolve();
    }
    cast.animate(0, 0, 0, 0.03, true, false, 0);
    expect(cue).not.toHaveBeenCalled(); // Do not play on initial mount.
    for (let count = 1; count <= costumes.length; count++)
      cast.animate(count % costumes.length, count * 200, 0, 0.03, true, false, 0);
    const cues = cue.mock.calls.map(([id]) => String(id)).filter((id) => id.startsWith("select_"));
    expect(new Set(cues)).toEqual(new Set(costumes.map(({ id }) => `select_${id}`)));
    expect(cues).toHaveLength(costumes.length);
    cast.dispose();
  });

  it("waits for the group and swaps a detailed costume into the same seat", async () => {
    const slots = [new Group(), new Group()];
    const small = [model(), model()];
    const large = model();
    let finishStarter: (value: GopherModel) => void = () => undefined;
    let finishDetail: (value: GopherModel) => void = () => undefined;
    const pendingStarter = new Promise<GopherModel>((resolve) => {
      finishStarter = resolve;
    });
    const pendingDetail = new Promise<GopherModel>((resolve) => {
      finishDetail = resolve;
    });
    loader.mockImplementation((id: string, variant: unknown) =>
      variant !== starterStageAsset
        ? pendingDetail
        : id === "classic"
          ? Promise.resolve(small[0])
          : pendingStarter,
    );
    const cast = castTurntable(slots, vi.fn(), () => true);
    cast.startStarters([0, 1]);
    await Promise.resolve();
    expect(cast.hasAll([0, 1])).toBe(false);
    if (!small[1]) throw new Error("Missing fixture");
    finishStarter(small[1]);
    await pendingStarter;
    expect(cast.hasAll([0, 1])).toBe(true);

    const seat = slots[1]?.children[0];
    expect(seat?.children).toEqual([small[1].root]);
    cast.keepDetail([0, 1], [0, 1], true);
    cast.pumpDetail();
    expect(cast.show(1, true)).toBe(true);
    expect(seat?.children).toEqual([small[1].root]);
    finishDetail(large);
    await pendingDetail;
    expect(slots[1]?.children[0]).toBe(seat);
    expect(seat?.children).toEqual([large.root]);
    expect(cast.show(1, true)).toBe(true);
    cast.keepDetail([0], [0, 1], true);
    expect(seat?.children).toEqual([large.root]);
    cast.keepDetail([0], [0], true);
    expect(seat?.children).toEqual([small[1].root]);
    cast.dispose();
  });
});
