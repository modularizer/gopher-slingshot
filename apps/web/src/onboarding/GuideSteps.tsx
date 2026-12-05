/** Four short lessons with the counterintuitive geography up front. */
import { useEffect, useId, useRef, useState } from "react";
import { AimArt, LaunchArt } from "./LaunchLessonsArt";
import { GuideWelcomeArt } from "./GuideWelcomeArt";
import { RouteGlobeArt } from "./RouteGlobeArt";
import { tokyoHeading } from "./guideBearing";

const lessons = [
  { title: "Meet Jerry, your flying gopher", kind: "welcome", art: GuideWelcomeArt },
  { title: "Tokyo is south. Aim northwest.", kind: "globe" },
  { title: "Point your shot", kind: "aim", art: AimArt },
  { title: "Load, lock, then launch", kind: "launch", art: LaunchArt },
] as const;

function GlobeLesson(): React.JSX.Element {
  const [compare, setCompare] = useState(false);
  return (
    <>
      <figure className="guide-art">
        <RouteGlobeArt compare={compare} />
      </figure>
      <button
        className="secondary guide-compare"
        type="button"
        aria-pressed={compare}
        onClick={() => {
          setCompare(!compare);
        }}
      >
        Compare due west
      </button>
      <span className="guide-sr-only" aria-live="polite">
        {compare ? "The due-west shot misses Tokyo to the south." : ""}
      </span>
      <div className="guide-copy">
        <p>
          From San Francisco, start at <strong>{tokyoHeading}° (NW)</strong>, not 270° (W). The
          route bends north, then back south.
        </p>
        <p className="guide-note">
          Long east/west shots at similar latitudes: aim toward the nearer pole.
        </p>
      </div>
    </>
  );
}

function LessonCopy({ kind }: { kind: "welcome" | "aim" | "launch" }): React.JSX.Element {
  if (kind === "welcome")
    return (
      <div className="guide-copy">
        <p>
          Pick a gopher. Guess the direction and distance. Land closest for up to{" "}
          <strong>5,000 points</strong>.
        </p>
      </div>
    );
  if (kind === "aim")
    return (
      <div className="guide-copy">
        <p>
          <strong>Phone:</strong> Point the top up to fly, down to dig.
        </p>
        <p>
          <strong>Mouse or touch:</strong> Drag the scenery to aim.
        </p>
      </div>
    );
  return (
    <div className="guide-copy">
      <p>
        <strong>Fly:</strong> Pull down for miles. Let go to lock. Press <strong>Launch</strong>.
      </p>
      <p>
        <strong>Dig:</strong> Aim down. With manual controls, pull up. Press <strong>Dig</strong>.
      </p>
      <p className="guide-note">Tilt sets the dig exit. Pull doesn’t change the distance.</p>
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
  const heading = useRef<HTMLHeadingElement>(null);
  const headingId = useId();
  const lesson = lessons[step] ?? lessons[0];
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
        {lesson.title}
      </h2>
      {lesson.kind === "globe" ? (
        <GlobeLesson />
      ) : (
        <>
          <figure className="guide-art">
            <lesson.art />
          </figure>
          <LessonCopy kind={lesson.kind} />
        </>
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
