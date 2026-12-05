/**
 * The landmark half of compass calibration, one small step at a time: confirm where you stand,
 * lock in an object you can see, point at it with the phone flat, point at it again upright
 * through the camera, then do another landmark or finish. At least two landmarks cross-check
 * each other; there is no upper limit.
 */
import { useEffect, useRef } from "react";
import type { AimCalibrator } from "./aimCalibrator";
import { CalibrationMap, type MapMarker } from "./CalibrationMap";
import { Readout } from "./CalibrationReadout";
import { Distance, Progress, Sightings } from "./CalibrationParts";
import {
  goodPoints,
  useCalibrationSession,
  type useAutoLocation,
  type WizardStep,
} from "./calibrationSession";
import { useCameraFeed } from "./useCameraFeed";

type Session = ReturnType<typeof useCalibrationSession>;
type Where = ReturnType<typeof useAutoLocation>;

const stepTitles: Record<WizardStep, string> = {
  place: "Where are you?",
  pick: "Pick a far landmark",
  flat: "Flat",
  upright: "Upright",
  done: "Done",
};

function markersFor(session: Session): MapMarker[] {
  const markers: MapMarker[] = session.sightings.map((sighting, index) => ({
    point: sighting.point,
    label: `#${(index + 1).toString()}`,
    kind: "landmark",
  }));
  if (session.stand) markers.push({ point: session.stand, label: "You", kind: "you" });
  if (session.pending) markers.push({ point: session.pending, label: "Object", kind: "pending" });
  return markers;
}

function Nav({
  session,
  back,
  next,
  nextLabel,
  nextDisabled,
}: {
  session: Session;
  back?: WizardStep;
  next: () => void;
  nextLabel: string;
  nextDisabled: boolean;
}): React.JSX.Element {
  return (
    <div className="calibration-actions">
      {back && (
        <button
          type="button"
          className="secondary"
          disabled={session.capturing}
          onClick={() => {
            session.setStep(back);
          }}
        >
          Back
        </button>
      )}
      <button type="button" disabled={nextDisabled || session.capturing} onClick={next}>
        {nextLabel}
      </button>
    </div>
  );
}

function MapStage({ session, where }: { session: Session; where: Where }): React.JSX.Element {
  const { point: located } = where;
  const { setStand } = session;
  const placing = session.step === "place";
  // Your own location is filled in once, when first known; it never overwrites a spot you chose.
  useEffect(() => {
    if (located) setStand((was) => was ?? located);
  }, [located]);
  const centre = session.stand ?? located;
  return (
    <CalibrationMap
      key={located ? "located" : "world"}
      start={centre ?? { latitudeDeg: 20, longitudeDeg: 0 }}
      startZoom={centre ? 18 : 3}
      markers={markersFor(session)}
      doubleTap={placing}
      onTap={placing ? setStand : session.setPending}
      onMoveYou={session.setStand}
    />
  );
}

function CameraView(): React.JSX.Element {
  const stream = useCameraFeed(true);
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const element = video.current;
    if (!element || !stream) return;
    element.srcObject = stream;
    void element.play().catch(() => undefined);
  }, [stream]);
  return (
    <div className="calibration-camera">
      <video ref={video} muted playsInline autoPlay />
      <span className="calibration-crosshair" aria-hidden="true" />
      {!stream && (
        <p>Camera not available. Line the back of the phone up with the object anyway.</p>
      )}
    </div>
  );
}

function PlaceStep({ session, where }: { session: Session; where: Where }): React.JSX.Element {
  return (
    <>
      <p>Double-tap the map where you are.</p>
      {where.note && <p role="status">{where.note}</p>}
      <MapStage session={session} where={where} />
      {!where.point && (
        <button type="button" className="secondary" onClick={where.find}>
          Try location again
        </button>
      )}
      <Nav
        session={session}
        next={() => {
          session.setStep("pick");
        }}
        nextLabel="Next"
        nextDisabled={!session.stand}
      />
    </>
  );
}

function PickStep({ session, where }: { session: Session; where: Where }): React.JSX.Element {
  return (
    <>
      <p>Tap something far away you can see.</p>
      <MapStage session={session} where={where} />
      <Distance meters={session.pendingMeters} />
      <Nav
        session={session}
        back="place"
        next={() => {
          session.setStep("flat");
        }}
        nextLabel="Next"
        nextDisabled={!session.pending}
      />
    </>
  );
}

/** Side view: a phone held level in a hand, its top edge aimed along the line to a far peak. */
function FlatDiagram(): React.JSX.Element {
  return (
    <svg
      className="calibration-diagram"
      viewBox="0 0 240 110"
      role="img"
      aria-label="A phone held flat in a hand, its top edge pointing at the object"
    >
      <path d="M150 92 190 92 240 92 240 110 0 110 0 92Z" fill="#1d3b2e" />
      <path d="M170 92 200 40 220 66 232 50 240 92Z" fill="#4c7a5e" />
      <path d="M200 40 195 49 200 47 205 50Z" fill="#fff" />
      <line
        x1="88"
        y1="52"
        x2="192"
        y2="52"
        stroke="#ffd36c"
        strokeWidth="2.5"
        strokeDasharray="6 5"
      />
      <path d="m184 46 10 6-10 6z" fill="#ffd36c" />
      <path d="M0 78C14 70 26 70 40 66L58 62 58 76C44 82 20 90 0 92Z" fill="#e8b98f" />
      <path d="M36 70 56 58 74 60 74 66 52 74Z" fill="#e8b98f" />
      <rect
        x="46"
        y="55"
        width="46"
        height="7"
        rx="2"
        fill="#2b3a44"
        stroke="#eef5e4"
        strokeWidth="1.5"
      />
      <rect x="84" y="56" width="5" height="2" rx="1" fill="#ffd36c" />
      <text x="8" y="22" fontSize="11" fill="#fff6d8">
        Flat, screen up
      </text>
      <text x="8" y="36" fontSize="11" fill="#ffd36c">
        Top edge → object
      </text>
    </svg>
  );
}

function PointStep({
  session,
  calibrator,
  upright,
}: {
  session: Session;
  calibrator: AimCalibrator;
  upright: boolean;
}): React.JSX.Element {
  return (
    <>
      <p>{upright ? "Phone upright. Crosshair on it." : "Phone flat. Top edge at it."}</p>
      {upright ? <CameraView /> : <FlatDiagram />}
      <Readout calibrator={calibrator} />
      <Nav
        session={session}
        back={upright ? "flat" : "pick"}
        next={() => {
          void (upright ? session.captureUpright() : session.captureFlat());
        }}
        nextLabel={upright ? "Capture now" : "Capture flat"}
        nextDisabled={false}
      />
    </>
  );
}

function DoneStep({
  session,
  calibrator,
  onFinish,
}: {
  session: Session;
  calibrator: AimCalibrator;
  onFinish: () => void;
}): React.JSX.Element {
  const { headingFit, pitchFit } = session;
  const enough = session.sightings.length >= goodPoints;
  return (
    <>
      <Sightings session={session} />
      {headingFit && (
        <p>
          Heading {headingFit.offset > 0 ? "+" : ""}
          {headingFit.offset}° · {session.quality}
          {!enough &&
            ` · ${session.sightings.length.toString()} of ${goodPoints.toString()}, add more`}
        </p>
      )}
      {pitchFit && (
        <p>
          Tilt {pitchFit.offset > 0 ? "+" : ""}
          {pitchFit.offset}°
        </p>
      )}
      <div className="calibration-actions">
        <button
          type="button"
          className={enough ? "secondary" : undefined}
          onClick={() => {
            session.setStep("pick");
          }}
        >
          Add another
        </button>
        <button
          type="button"
          className={enough ? undefined : "secondary"}
          disabled={session.sightings.length === 0}
          onClick={() => {
            session.apply();
            onFinish();
          }}
        >
          Finish
        </button>
        <button type="button" className="secondary" onClick={calibrator.clear}>
          Reset
        </button>
      </div>
    </>
  );
}

export function LandmarkWizard({
  calibrator,
  where,
  onFinish,
}: {
  calibrator: AimCalibrator;
  where: Where;
  onFinish: () => void;
}): React.JSX.Element {
  const session = useCalibrationSession(calibrator);
  const { step } = session;
  return (
    <section className="calibration-wizard" aria-label={stepTitles[step]}>
      <Progress session={session} />
      <h3>{stepTitles[step]}</h3>
      {step === "place" && <PlaceStep session={session} where={where} />}
      {step === "pick" && <PickStep session={session} where={where} />}
      {(step === "flat" || step === "upright") && (
        <PointStep session={session} calibrator={calibrator} upright={step === "upright"} />
      )}
      {step === "done" && (
        <DoneStep session={session} calibrator={calibrator} onFinish={onFinish} />
      )}
      <p role="status">{session.message}</p>
    </section>
  );
}
