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
    const reconnect = vi.fn();
    const stop = watchPhoneMotion(() => last, reconnect, pause);
    document.hidden = true;
    vi.advanceTimersByTime(motionSilenceMs * 2);
    expect(pause).not.toHaveBeenCalled();
    expect(reconnect).not.toHaveBeenCalled();
    document.hidden = false;
    document.dispatchEvent(new Event("visibilitychange"));
    window.dispatchEvent(new Event("pageshow"));
    expect(reconnect).toHaveBeenCalledOnce();
    vi.advanceTimersByTime(motionSilenceMs - 500);
    expect(pause).not.toHaveBeenCalled();
    last = performance.now();
    vi.advanceTimersByTime(motionSilenceMs - 500);
    expect(pause).not.toHaveBeenCalled();
    vi.advanceTimersByTime(500);
    expect(pause).toHaveBeenCalledOnce();
    expect(reconnect).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(motionSilenceMs * 2);
    expect(reconnect).toHaveBeenCalledTimes(2);
    // After a valid reading, a second loss gets a fresh recovery attempt.
    last = performance.now();
    vi.advanceTimersByTime(motionSilenceMs);
    expect(reconnect).toHaveBeenCalledTimes(3);
    expect(pause).toHaveBeenCalledTimes(2);
    stop();
    expect(vi.getTimerCount()).toBe(0);
  });
});
