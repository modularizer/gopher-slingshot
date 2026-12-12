/** Frame visibility follows the turntable from the parking slot to its live host. */
import { afterEach, expect, it, vi } from "vitest";
import { visibleFrames } from "./visibleFrames";

afterEach(() => {
  vi.unstubAllGlobals();
});

it("discards parked intersection records and rechecks the attached canvas", () => {
  let intersect: (entries: { isIntersecting: boolean }[]) => void = () => undefined;
  const observe = vi.fn();
  const unobserve = vi.fn();
  const takeRecords = vi.fn();
  const request = vi.fn(() => 1);
  class Observer {
    constructor(callback: typeof intersect) {
      intersect = callback;
    }
    observe = observe;
    unobserve = unobserve;
    takeRecords = takeRecords;
    disconnect = vi.fn();
  }
  vi.stubGlobal("IntersectionObserver", Observer);
  vi.stubGlobal("document", {
    hidden: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  });
  vi.stubGlobal("window", { clearTimeout: vi.fn() });
  vi.stubGlobal("requestAnimationFrame", request);
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
  const canvas = {} as HTMLCanvasElement;
  const frames = visibleFrames(canvas, () => undefined);
  intersect([{ isIntersecting: false }]);
  expect(frames.visible).toBe(false);
  frames.reobserve();
  expect(takeRecords).toHaveBeenCalledOnce();
  expect(unobserve).toHaveBeenCalledWith(canvas);
  expect(observe).toHaveBeenCalledTimes(2);
  expect(frames.visible).toBe(true);
  expect(request).toHaveBeenCalledOnce();
  intersect([{ isIntersecting: false }]);
  expect(frames.visible).toBe(false);
  frames.dispose();
});
