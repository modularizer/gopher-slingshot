/**
 * State of one landmark calibration visit, as a short wizard per landmark: confirm where you
 * stand, lock in an object you can see, point at it with the phone flat, point at it again with
 * the phone upright through its camera, then add another landmark or finish. Bearings are always
 * worked out from where "You" is now, so correcting your position never loses a sighting.
 */
import { useEffect, useState } from "react";
import { surfaceDistanceMeters } from "@gopher/engine";
import {
  angleDifference,
  averageHeading,
  fitPitch,
  headingQuality,
  type HeadingSample,
  type PitchSample,
} from "./aimCalibrationFit";
import { fitSwing } from "./compassSwing";
import type { AimAxis, AimCalibrator, RawReading, StableSample } from "./aimCalibrator";
import { bearingDegrees } from "./bearing";
import type { LatLon } from "./slippyMap";

export type WizardStep = "place" | "pick" | "flat" | "upright" | "done";
export const wizardOrder: readonly WizardStep[] = ["place", "pick", "flat", "upright", "done"];

/** Landmarks needed before the result can be cross-checked; more are welcome. */
export const minimumPoints = 2;
/** Landmarks to aim for before finishing is the obvious next move. */
export const goodPoints = 4;
/** A wobble over this many degrees inside the capture window means the phone was not held still. */
export const maxWobbleDegrees = 6;
/** Flat pointing: the top edge must be within this many degrees of the horizon. */
export const flatToleranceDegrees = 25;
/** Upright pointing: the camera must look within this many degrees of the horizon. */
export const uprightToleranceDegrees = 35;
/**
 * A bearing is only as good as the tap that placed the object: a 10 m slip is 6° at 100 m but
 * 0.6° at 1 km. Landmarks nearer than this are flagged; mountain peaks and distant towers are best.
 */
export const nearLandmarkMeters = 500;
/** Far enough that a tap slip of a few metres is under a degree. */
export const farLandmarkMeters = 2000;
/** The two poses should agree about the object's direction to within this many degrees. */
export const poseDisagreementDegrees = 10;

export interface Sighting extends HeadingSample {
  point: LatLon;
  meters: number;
  flat: number;
  upright: number;
  /** How far the flat and upright headings differ, degrees. */
  disagreement: number;
}

interface Taken {
  point: LatLon;
  flat: StableSample;
  upright: StableSample;
}

const geo = (point: LatLon) => ({ ...point, heightMeters: 0 });

/** Live raw reading, refreshed a few times a second while `active`. */
export function useLiveReading(calibrator: AimCalibrator, active: boolean): RawReading | undefined {
  const [reading, setReading] = useState<RawReading | undefined>(undefined);
  const { peek } = calibrator;
  useEffect(() => {
    if (!active) return;
    const timer = window.setInterval(() => {
      setReading(peek());
    }, 200);
    return () => {
      window.clearInterval(timer);
    };
  }, [active, peek]);
  return reading;
}

function problemWith(sample: StableSample | undefined, axis: AimAxis): string | undefined {
  if (!sample) return "No motion readings. Turn on phone aiming and try again.";
  if (sample.spread > maxWobbleDegrees)
    return "The phone moved too much. Brace your arm and retry.";
  if (axis === "top" && Math.abs(sample.elevation) > flatToleranceDegrees) {
    return "Hold the phone flat, screen up, with its top edge level and pointing at the object.";
  }
  if (axis === "camera" && Math.abs(sample.elevation) > uprightToleranceDegrees) {
    return "Stand the phone upright and aim the camera level at the object.";
  }
  return undefined;
}

function sightingsFrom(stand: LatLon | undefined, taken: readonly Taken[]): Sighting[] {
  if (!stand) return [];
  return taken.map(({ point, flat, upright }) => ({
    point,
    flat: flat.heading,
    upright: upright.heading,
    measured: averageHeading([flat.heading, upright.heading]),
    trueBearing: bearingDegrees(geo(stand), geo(point)),
    meters: surfaceDistanceMeters(geo(stand), geo(point)),
    disagreement: Math.abs(angleDifference(flat.heading, upright.heading)),
  }));
}

function pitchSamplesFrom(taken: readonly Taken[]): PitchSample[] {
  return taken.flatMap(({ flat, upright }) => [
    { axis: "top" as const, expected: 0, measured: flat.elevation },
    { axis: "camera" as const, expected: 0, measured: upright.elevation },
  ]);
}

export function useCalibrationSession(calibrator: AimCalibrator) {
  const [step, setStep] = useState<WizardStep>("place");
  const [stand, setStand] = useState<LatLon | undefined>(undefined);
  const [pending, setPending] = useState<LatLon | undefined>(undefined);
  const [taken, setTaken] = useState<readonly Taken[]>([]);
  const [flat, setFlat] = useState<StableSample | undefined>(undefined);
  const [message, setMessage] = useState("");
  const [capturing, setCapturing] = useState(false);

  async function grab(axis: AimAxis): Promise<StableSample | undefined> {
    setCapturing(true);
    setMessage("Hold still…");
    const sample = await calibrator.capture(axis);
    setCapturing(false);
    const problem = problemWith(sample, axis);
    setMessage(problem ?? "");
    return problem ? undefined : sample;
  }
  async function captureFlat(): Promise<void> {
    const sample = await grab("top");
    if (!sample) return;
    setFlat(sample);
    setStep("upright");
  }
  async function captureUpright(): Promise<void> {
    const sample = await grab("camera");
    if (!sample || !pending || !flat) return;
    setTaken((was) => [...was, { point: pending, flat, upright: sample }]);
    setPending(undefined);
    setFlat(undefined);
    setStep("done");
  }

  const sightings = sightingsFrom(stand, taken);
  const headingFit = fitSwing(sightings);
  const pitchFit = fitPitch(pitchSamplesFrom(taken));
  return {
    step,
    setStep: (next: WizardStep) => {
      setMessage("");
      setStep(next);
    },
    stand,
    setStand,
    pending,
    setPending,
    pendingMeters: stand && pending ? surfaceDistanceMeters(geo(stand), geo(pending)) : undefined,
    sightings,
    removeSighting: (index: number) => {
      setTaken((was) => was.filter((_, at) => at !== index));
    },
    message,
    capturing,
    captureFlat,
    captureUpright,
    headingFit,
    pitchFit,
    quality: headingQuality(headingFit),
    apply: (): void => {
      calibrator.apply({
        heading: headingFit?.offset ?? calibrator.correction.heading,
        swing: headingFit?.harmonics ?? calibrator.correction.swing,
        elevation: pitchFit?.offset ?? calibrator.correction.elevation,
        at: Date.now(),
      });
    },
  };
}

/** The phone's own position, requested once on mount. A refusal leaves a note and `find` to retry. */
export function useAutoLocation() {
  const [point, setPoint] = useState<LatLon | undefined>(undefined);
  const [note, setNote] = useState("");
  function find(): void {
    if (!("geolocation" in navigator)) {
      setNote("This device cannot find its location. Tap the map where you are standing.");
      return;
    }
    setNote("Finding your location…");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setNote("");
        setPoint({ latitudeDeg: coords.latitude, longitudeDeg: coords.longitude });
      },
      () => {
        setNote("Location was not shared. Pan the map to where you stand and tap it.");
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }
  useEffect(find, []);
  return { point, note, find };
}
