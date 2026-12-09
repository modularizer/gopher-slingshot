/** Orientation loss should hand control back, not leave a stale gyro locked on screen. */
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  motionSilenceMs,
  phoneMotionReader,
  trustedOrientation,
  watchPhoneMotion,
} from "./phoneMotionStream";
import { correctedPhoneElevation, launchElevationFromTilt } from "./rangeIntent";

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

  it("uses the latest phone tilt even when north and pitch arrive on different events", () => {
    const read = phoneMotionReader(true);
    const compass = {
      ...regular,
      type: "deviceorientationabsolute",
      absolute: true,
    } as DeviceOrientationEvent;
    const down = { ...regular, alpha: null, beta: -60 } as DeviceOrientationEvent;
    expect(read(compass, 0)?.elevation).toBeCloseTo(35);
    const reading = read(down, 115);
    expect(reading?.heading).toBeCloseTo(335);
    expect(reading?.elevation).toBeCloseTo(-60);
    expect(read(compass, 130)?.elevation).toBeCloseTo(-60);
    expect(read(compass, 500)?.elevation).toBeCloseTo(35);
  });

  it("accepts relative orientation when the browser advertises absolute events but never fires them", () => {
    const read = phoneMotionReader(true);
    const down = { ...regular, beta: -120 } as DeviceOrientationEvent;
    const sample = read(down, 0);
    expect(sample?.elevation).toBeCloseTo(-60);
    expect(sample?.heading).toBeCloseTo(155);
  });

  it("keeps heading continuous when the absolute compass stops but relative readings continue", () => {
    const read = phoneMotionReader(true);
    const compass = {
      ...regular,
      type: "deviceorientationabsolute",
      absolute: true,
    } as DeviceOrientationEvent;
    expect(read(compass, 0)?.heading).toBeCloseTo(335);
    expect(read({ ...regular, alpha: 75 } as DeviceOrientationEvent, 100)?.heading).toBeCloseTo(
      335,
    );
    expect(read({ ...regular, alpha: 85 } as DeviceOrientationEvent, 1300)?.heading).toBeCloseTo(
      325,
    );
  });

  it("doesn't let calibration reinterpret a deliberate downward or upward tilt", () => {
    expect(launchElevationFromTilt(20, correctedPhoneElevation(-23, 29))).toBe(-23);
    expect(launchElevationFromTilt(-20, correctedPhoneElevation(23, -19))).toBe(23);
    expect(correctedPhoneElevation(-30, 6)).toBe(-24);
    expect(launchElevationFromTilt(20, correctedPhoneElevation(-4, 0))).toBe(20);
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
