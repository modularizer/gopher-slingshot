/** Large phone panoramas should not keep their full decoded buffers alive. */
import { afterEach, expect, it, vi } from "vitest";
import { panoramaBitmap } from "./panoramaBitmap";

afterEach(() => vi.unstubAllGlobals());

it("resizes large panoramas on touch displays and closes the source even if resizing fails", async () => {
  const close = vi.fn();
  const source = { width: 4096, close };
  const compact = { width: 2048, close: vi.fn() };
  const decode = vi.fn().mockResolvedValueOnce(source).mockResolvedValueOnce(compact);
  vi.stubGlobal("createImageBitmap", decode);
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  const blob = new Blob();
  await expect(panoramaBitmap(blob)).resolves.toBe(compact);
  expect(decode.mock.calls).toEqual([
    [blob, { imageOrientation: "flipY" }],
    [source, { resizeWidth: 2048, resizeQuality: "medium" }],
  ]);
  expect(close).toHaveBeenCalledOnce();
  decode.mockResolvedValueOnce(source).mockRejectedValueOnce(new Error("allocation failed"));
  await expect(panoramaBitmap(blob)).rejects.toThrow("allocation failed");
  expect(close).toHaveBeenCalledTimes(2);
});

it("retains a bitmap that already fits the target without decoding it twice", async () => {
  const source = { width: 1536, close: vi.fn() };
  const decode = vi.fn().mockResolvedValue(source);
  vi.stubGlobal("createImageBitmap", decode);
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  await expect(panoramaBitmap(new Blob())).resolves.toBe(source);
  expect(decode).toHaveBeenCalledOnce();
  expect(source.close).not.toHaveBeenCalled();
});
