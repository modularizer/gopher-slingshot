/** Detached renderer lifetimes must not accumulate across rounds or kill a reused canvas. */
import { expect, it, vi } from "vitest";
import { releaseRenderer } from "./releaseRenderer";

it("releases a detached canvas immediately but preserves the context of a reused canvas", () => {
  const renderer = { dispose: vi.fn(), forceContextLoss: vi.fn() };
  const canvas = { isConnected: true };
  releaseRenderer(renderer, canvas);
  expect(renderer.dispose).toHaveBeenCalledOnce();
  expect(renderer.forceContextLoss).not.toHaveBeenCalled();
  canvas.isConnected = false;
  releaseRenderer(renderer, canvas);
  expect(renderer.dispose).toHaveBeenCalledTimes(2);
  expect(renderer.forceContextLoss).toHaveBeenCalledOnce();
});
