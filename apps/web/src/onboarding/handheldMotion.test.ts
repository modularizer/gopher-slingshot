/** Keep phone camera movement subtle and abrupt-movement reactions finite. */
import { describe, expect, it } from "vitest";
import { createRelativeTilt, createShakeEnvelope, turntableShake } from "./handheldMotion";

const degrees = (value: number) => (value * 180) / Math.PI;

describe("home phone parallax", () => {
  it("starts from the position the player is already holding and caps the orbit at five degrees", () => {
    const tilt = createRelativeTilt();
    const start = { alpha: 70, beta: 55, gamma: 5 };
    expect(tilt.read(start, 0, 0)).toEqual({ yaw: 0, pitch: 0, speed: 0 });
    expect(tilt.read({ ...start, beta: null }, 0, 60)).toBeUndefined();
    const small = tilt.read({ ...start, gamma: 10 }, 0, 250);
    const strong = tilt.read({ ...start, beta: 95, gamma: 40 }, 0, 500);
    if (!small || !strong) throw new Error("Missing valid sensor response");
    expect(Math.abs(degrees(small.yaw))).toBeGreaterThan(0.5);
    expect(Math.abs(degrees(strong.yaw))).toBeLessThanOrEqual(5);
    expect(Math.abs(degrees(strong.pitch))).toBeLessThanOrEqual(5);
    expect(degrees(Math.hypot(strong.yaw, strong.pitch))).toBeCloseTo(5, 8);
  });

  it("does not wobble on screen rotation or treat gentle tilts as jolts", () => {
    const tilt = createRelativeTilt();
    const start = { alpha: null, beta: 50, gamma: 2 };
    tilt.read(start, 0, 0);
    const slow = tilt.read({ ...start, gamma: 3 }, 0, 42);
    const abrupt = tilt.read({ ...start, gamma: 29 }, 0, 64);
    expect(slow?.speed ?? Infinity).toBeLessThan(1);
    expect(abrupt?.speed ?? 0).toBeGreaterThan(2.55);
    expect(tilt.read(start, 90, 65)).toEqual({ yaw: 0, pitch: 0, speed: 0 });
  });

  it("ignores noise, caps an impact, wobbles back, and becomes idle again", () => {
    const shake = createShakeEnvelope();
    expect(shake.bump(0.005, 0)).toBe(false);
    expect(shake.bump(0.9, 10)).toBe(true);
    expect(shake.at(10)).toEqual({ wobble: 0.15, active: true });
    expect(shake.bump(0.3, 20)).toBe(false);
    const returnWobble = shake.at(158);
    expect(returnWobble.wobble).toBeLessThan(0);
    expect(Math.abs(returnWobble.wobble)).toBeLessThan(0.15);
    expect(shake.at(1300)).toEqual({ wobble: 0, active: false });
  });

  it("gives the turntable a stronger follow-through without waking the mascot differently", () => {
    const shake = createShakeEnvelope(turntableShake);
    expect(shake.bump(0.9, 0)).toBe(true);
    expect(shake.at(70)).toEqual({ wobble: 0, active: true });
    expect(shake.bump(0.9, 78)).toBe(false);
    expect(shake.at(90).wobble).toBeCloseTo(0.096);
    expect(shake.at(105).wobble).toBeCloseTo(0.192);
    expect(shake.at(250).wobble).toBeLessThan(0);
    expect(shake.at(1400).active).toBe(true);
    expect(shake.at(1575)).toEqual({ wobble: 0, active: false });
  });
});
