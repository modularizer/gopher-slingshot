/** Orientation loss should hand control back, not leave a stale gyro locked on screen. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { motionSilenceMs, trustedOrientation, watchPhoneMotion } from "./phoneMotionStream";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const regular = {
  type: "deviceorientation",
  alpha: 25,
  beta: 35,
  gamma: 0,
  absolute: false,
};

describe("phone motion", () => {
  it("accepts an iPhone compass sample even when an absolute event handler exists", () => {
    expect(trustedOrientation(regular as DeviceOrientationEvent, true)).toBeNull();
    const apple = { ...regular, webkitCompassHeading: 190 } as unknown as DeviceOrientationEvent;
    expect(trustedOrientation(apple, true)?.heading).toBeCloseTo(190);
    expect(
      trustedOrientation({ ...regular, absolute: true } as DeviceOrientationEvent, true),
    ).not.toBeNull();
  });

  it("makes no decision while hidden and waits for fresh readings after returning", () => {
    vi.useFakeTimers({ toFake: ["performance", "setInterval", "clearInterval"] });
    const document = Object.assign(new EventTarget(), { hidden: false });
    const window = Object.assign(new EventTarget(), { setInterval, clearInterval });
    vi.stubGlobal("document", document);
    vi.stubGlobal("window", window);
    let last = 0;
    const pause = vi.fn();
    const stop = watchPhoneMotion(() => last, pause);
    document.hidden = true;
    vi.advanceTimersByTime(motionSilenceMs * 2);
    expect(pause).not.toHaveBeenCalled();
    document.hidden = false;
    document.dispatchEvent(new Event("visibilitychange"));
    vi.advanceTimersByTime(motionSilenceMs - 500);
    expect(pause).not.toHaveBeenCalled();
    last = performance.now();
    vi.advanceTimersByTime(motionSilenceMs - 500);
    expect(pause).not.toHaveBeenCalled();
    vi.advanceTimersByTime(500);
    expect(pause).toHaveBeenCalledOnce();
    stop();
    expect(vi.getTimerCount()).toBe(0);
  });
});
