/** Arrival imagery has time to establish the ground before the real crash. */
import { Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { flightPhotoFrame, landingPhotoRotation, tunnelPhotoFrame } from "./landingPhotoFrame";

const anchor = { point: new Vector3(6, 0, -91), rotationY: 0.4 };

describe("landing panorama cue", () => {
  it("fully grounds the panorama before impact and cannot cut in after contact", () => {
    const contact = 6;
    expect(flightPhotoFrame(4, contact, anchor).amount).toBe(0);
    const descent = flightPhotoFrame(4.9, contact, anchor);
    expect(descent.amount).toBeGreaterThan(0);
    expect(descent.amount).toBeLessThan(1);
    expect(descent.anchor).toBe(anchor);
    expect(descent.mayBegin).toBe(true);
    expect(flightPhotoFrame(5.6, contact, anchor)).toEqual({
      amount: 1,
      mayBegin: false,
      anchor,
    });
    expect(flightPhotoFrame(6.5, contact, anchor).mayBegin).toBe(false);
  });

  it("does not bring the landing into the launch shot on a very short replay", () => {
    expect(flightPhotoFrame(0, 0.8, anchor).amount).toBe(0);
    expect(flightPhotoFrame(0.65, 0.8, anchor).amount).toBeGreaterThan(0);
    expect(tunnelPhotoFrame(5.5, 6).amount).toBe(0);
    expect(tunnelPhotoFrame(6.75, 6).anchor).toBeUndefined();
  });

  it("aligns forward to the incoming true bearing", () => {
    expect(landingPhotoRotation(90, new Vector3(0, 0, -1))).toBeCloseTo(Math.PI / 2);
    expect(landingPhotoRotation(90, new Vector3(1, 0, 0))).toBeCloseTo(0);
  });
});
