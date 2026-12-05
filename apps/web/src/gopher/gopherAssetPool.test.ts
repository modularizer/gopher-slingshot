/** Buffer lifetime promises keep shared geometry safe while limiting idle GLTF resources. */
import { describe, expect, it, vi } from "vitest";
import { gopherAssetPool } from "./gopherAssetPool";

describe("gopherAssetPool", () => {
  it("shares loads and frees a transient source only when its last rig leaves", async () => {
    const load = vi.fn((name: string) => Promise.resolve({ name }));
    const dispose = vi.fn();
    const pool = gopherAssetPool(load, dispose, 2);
    const lead = pool.acquire("classic", false);
    const neighbor = pool.acquire("classic", false);
    const model = await lead.value;
    await expect(neighbor.value).resolves.toBe(model);
    expect(load).toHaveBeenCalledTimes(1);
    lead.release();
    lead.release();
    await Promise.resolve();
    expect(dispose).not.toHaveBeenCalled();
    neighbor.release();
    await Promise.resolve();
    expect(dispose).toHaveBeenCalledExactlyOnceWith(model);
    const revisited = pool.acquire("classic", false);
    await expect(revisited.value).resolves.not.toBe(model);
    revisited.release();
  });

  it("caps idle warm assets without evicting any live rig", async () => {
    const dispose = vi.fn();
    const pool = gopherAssetPool((name) => Promise.resolve(name), dispose, 1);
    const active = pool.acquire("spotlight", true);
    const first = pool.acquire("round-1", true);
    const second = pool.acquire("round-2", true);
    await Promise.all([first.value, second.value, active.value]);
    first.release();
    second.release();
    await Promise.resolve();
    expect(dispose).toHaveBeenCalledExactlyOnceWith("round-1");
    active.release();
    await Promise.resolve();
    expect(dispose.mock.calls).toEqual([["round-1"], ["round-2"]]);
  });

  it("can retry a failed source without releasing a later request at the same URL", async () => {
    const load = vi
      .fn<(name: string) => Promise<string>>()
      .mockRejectedValueOnce(new Error("offline"));
    load.mockResolvedValue("loaded");
    const dispose = vi.fn();
    const pool = gopherAssetPool(load, dispose, 1);
    const failed = pool.acquire("space", false);
    await expect(failed.value).rejects.toThrow("offline");
    const next = pool.acquire("space", false);
    failed.release();
    await expect(next.value).resolves.toBe("loaded");
    expect(dispose).not.toHaveBeenCalled();
    next.release();
    await Promise.resolve();
    expect(dispose).toHaveBeenCalledExactlyOnceWith("loaded");
  });
});
