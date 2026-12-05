/** Four quick lessons for a first shot, with the globe rule saved for the last card. */
import { useEffect, useId, useRef, useState } from "react";
import { AimArt, GoalArt, LaunchArt } from "./LaunchLessonsArt";
import { GlobeArt } from "./GlobeLessonArt";
import { exampleHeading } from "./guideBearing";

const lessons = [
  { title: "Land as close as you can", art: GoalArt },
  { title: "Point your shot", art: AimArt },
  { title: "Load, lock, then launch", art: LaunchArt },
  { title: "Think globe, not flat map", art: undefined },
];

function GlobeLesson({ south, setSouth }: { south: boolean; setSouth: (value: boolean) => void }) {
  const latitude = south ? "45° S" : "45° N";
  return (
    <>
      <div className="guide-hemispheres" role="group" aria-label="Example hemisphere">
        <button
          type="button"
          aria-pressed={!south}
          onClick={() => {
            setSouth(false);
          }}
        >
          Northern hemisphere
        </button>
        <button
          type="button"
          aria-pressed={south}
          onClick={() => {
            setSouth(true);
          }}
        >
          Southern hemisphere
        </button>
      </div>
      <figure className="guide-art">
        <GlobeArt south={south} />
      </figure>
      <div className="guide-copy">
        <p>
          A latitude line wraps around Earth like a belt. Your gopher doesn’t steer to follow it.
          The flight arcs up and down, but its track on the globe is roughly a great circle. A dig
          goes straight through Earth.
        </p>
        <p>
          At <strong>{latitude}</strong>, with the two spots 60° of longitude apart, start eastbound
          at <strong>{exampleHeading(south)}°</strong> instead of 90°. Going back west, start at{" "}
          <strong>{exampleHeading(south, true)}°</strong> instead of 270°. Both headings point a
          little <strong>{south ? "south" : "north"}</strong> of the map line.
        </p>
        <p className="guide-note">
          This is your starting <strong>Heading</strong>. If the room enables the{" "}
          <strong>Map</strong> compass, that readout already shows where your shot goes on a flat
          map.
        </p>
      </div>
    </>
  );
}

function LessonCopy({ step }: { step: number }): React.JSX.Element {
  if (step === 0)
    return (
      <div className="guide-copy">
        <p>
          Each round gives you a launch spot and a target somewhere on Earth. Guess the direction
          and distance, then send your gopher as close as you can.
        </p>
        <p>
          Pick a costume in the lobby and start solo or share the room with friends. After your
          shot, the replay and globe show where you landed. The closer you get, the more points you
          earn, up to 5,000 a round.
        </p>
      </div>
    );
  if (step === 1)
    return (
      <div className="guide-copy">
        <p>
          <strong>With phone motion on:</strong> Face the direction you want to shoot. Point the top
          of the phone up to fly or down to dig.
        </p>
        <p>
          <strong>With a mouse or touch:</strong> Drag empty space to turn and tilt the view. The
          way you're looking is the way you'll shoot. Aim below the horizon to dig.
        </p>
      </div>
    );
  return (
    <div className="guide-copy">
      <p>
        <strong>Flight:</strong> Pull the gopher down to set distance. Watch the miles, let go to
        lock the shot, then press <strong>Launch</strong>. If another sling pops up, tap its picture
        to switch ranges.
      </p>
      <p>
        <strong>Dig:</strong> Aim down. With manual controls, drag the gopher up to load. Press{" "}
        <strong>Dig</strong>. Your angle decides where it comes out, not how hard you pulled.
      </p>
    </div>
  );
}

export default function GuideSteps({
  onDone,
  doneLabel,
}: {
  onDone: () => void;
  doneLabel: string;
}): React.JSX.Element {
  const [step, setStep] = useState(0);
  const [south, setSouth] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const headingId = useId();
  const lesson = lessons[step] ?? lessons[0];
  const Art = lesson?.art;
  const last = step === lessons.length - 1;

  const navigating = useRef(false);
  useEffect(() => {
    if (navigating.current) heading.current?.focus();
  }, [step]);

  function go(next: number): void {
    navigating.current = true;
    setStep(next);
  }

  return (
    <section className="guide-lesson" aria-labelledby={headingId}>
      <p className="guide-progress">
        Step {step + 1} of {lessons.length}
      </p>
      <h2 id={headingId} ref={heading} tabIndex={-1}>
        {lesson?.title}
      </h2>
      {Art ? (
        <>
          <figure className="guide-art">
            <Art />
          </figure>
          <LessonCopy step={step} />
        </>
      ) : (
        <GlobeLesson south={south} setSouth={setSouth} />
      )}
      <div className="guide-actions">
        {step > 0 && (
          <button
            className="secondary"
            type="button"
            onClick={() => {
              go(step - 1);
            }}
          >
            Back
          </button>
        )}
        <button
          type="button"
          onClick={
            last
              ? onDone
              : () => {
                  go(step + 1);
                }
          }
        >
          {last ? doneLabel : "Next"}
        </button>
      </div>
    </section>
  );
}
