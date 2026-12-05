/**
 * What the calibration screen may ask of the phone-aiming hook: a stable raw reading to compare
 * against a known reference, and a place to put the resulting correction. The correction is kept
 * on this device with its time so a stale one can be flagged; sensor streams are never stored.
 */
import { averageHeading, windowSpread } from "./aimCalibrationFit";
import { noHarmonics, type Harmonics } from "./compassSwing";

export interface RawReading {
  /** Uncorrected sensor heading, degrees clockwise from north. */
  heading: number;
  /** Uncorrected elevation of the phone's top edge, degrees. */
  elevation: number;
  /** Where the rear camera looks, from the same uncorrected angles. */
  camera: { heading: number; elevation: number } | undefined;
}

/** Which end of the phone is being pointed at the object. */
export type AimAxis = "top" | "camera";

export interface Correction {
  /** Constant heading correction, degrees. */
  heading: number;
  /** Heading-dependent part of the correction from a compass swing; zeros when there is none. */
  swing: Harmonics;
  elevation: number;
  /** Epoch milliseconds when the correction was made; 0 when there is none. */
  at: number;
}

export interface StableSample {
  heading: number;
  elevation: number;
  /** Largest heading wobble inside the window, degrees. */
  spread: number;
}

export interface AimCalibrator {
  /** The newest raw reading, or undefined when motion is off or stale. */
  peek: () => RawReading | undefined;
  /** Hold still: resolves with the average of a short window, or undefined if readings stop. */
  capture: (axis: AimAxis) => Promise<StableSample | undefined>;
  correction: Correction;
  apply: (correction: Correction) => void;
  clear: () => void;
}

const storageKey = "gopher-aim-correction";
/** A correction older than this is dropped: magnets and places change. */
export const correctionLifetimeMs = 24 * 60 * 60 * 1000;
export const noCorrection: Correction = { heading: 0, swing: noHarmonics, elevation: 0, at: 0 };

function isHarmonics(value: unknown): value is Harmonics {
  return (
    Array.isArray(value) &&
    value.length === 4 &&
    value.every((term) => typeof term === "number" && Number.isFinite(term))
  );
}

function isCorrection(value: unknown): value is Correction {
  return (
    typeof value === "object" &&
    value !== null &&
    "heading" in value &&
    typeof value.heading === "number" &&
    "elevation" in value &&
    typeof value.elevation === "number" &&
    "at" in value &&
    typeof value.at === "number" &&
    "swing" in value &&
    isHarmonics(value.swing)
  );
}

/** The saved correction if it is still fresh. A saved one without a swing is read as offset-only. */
export function loadCorrection(now = Date.now()): Correction {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(storageKey) ?? "null");
    const upgraded =
      typeof saved === "object" && saved !== null && !("swing" in saved)
        ? { ...saved, swing: noHarmonics }
        : saved;
    if (isCorrection(upgraded) && now - upgraded.at < correctionLifetimeMs && upgraded.at <= now) {
      return upgraded;
    }
  } catch {
    /* Unreadable storage just means starting uncorrected. */
  }
  return noCorrection;
}

export function saveCorrection(correction: Correction): void {
  try {
    if (correction.at === 0) localStorage.removeItem(storageKey);
    else localStorage.setItem(storageKey, JSON.stringify(correction));
  } catch {
    /* Gameplay still works without persistence. */
  }
}

/** The rear camera is lined up on screen, so its capture is quick; the top edge is steadied. */
const windowMs: Record<AimAxis, number> = { top: 1200, camera: 500 };
const stepMs = 60;
const minimumReadings = 3;

function axisReading(reading: RawReading, axis: AimAxis): AxisReading | undefined {
  return axis === "top" ? reading : reading.camera;
}
type AxisReading = { heading: number; elevation: number };

/** Average a short window of raw readings of one axis taken from `peek`. */
export function captureWindow(
  peek: () => RawReading | undefined,
  axis: AimAxis,
): Promise<StableSample | undefined> {
  return new Promise((resolve) => {
    const readings: AxisReading[] = [];
    const started = performance.now();
    const timer = window.setInterval(() => {
      const reading = peek();
      const seen = reading && axisReading(reading, axis);
      if (seen) readings.push(seen);
      if (performance.now() - started < windowMs[axis]) return;
      window.clearInterval(timer);
      const headings = readings.map(({ heading }) => heading);
      if (readings.length < minimumReadings) {
        resolve(undefined);
        return;
      }
      resolve({
        heading: averageHeading(headings),
        elevation: readings.reduce((sum, { elevation }) => sum + elevation, 0) / readings.length,
        spread: windowSpread(headings),
      });
    }, stepMs);
  });
}
