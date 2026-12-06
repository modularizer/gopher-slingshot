/** Detail changes preserve the starter and the seat that is already on screen. */
import { Group } from "three";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { GopherModel } from "./gopherModel";
import { castTurntable } from "./turntableCast";
import { starterStageAsset } from "./stageAssets";

const loader = vi.hoisted(() => vi.fn());
vi.mock("./gopherModel", () => ({ loadGopher: loader }));

function model() {
  return { root: new Group(), pose: vi.fn(), dispose: vi.fn() } as unknown as GopherModel;
}

describe("turntable cast", () => {
  beforeEach(() => {
    loader.mockReset();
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
