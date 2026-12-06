/** Four short lessons with the counterintuitive geography up front. */
import { useEffect, useId, useRef, useState } from "react";
import { GuideVideo } from "./GuideVideo";
import { GuidePlayPhotos } from "./GuidePlayPhotos";
import { GuideWelcomeArt } from "./GuideWelcomeArt";
import { RouteGlobeArt } from "./RouteGlobeArt";
import { tokyoHeading } from "./guideBearing";

const lessons = [
  { title: "Meet Jerry", kind: "welcome" },
  { title: "Tokyo is south. Aim NW.", kind: "globe" },
  { title: "Aim your shot", kind: "aim" },
  { title: "Pull. Lock. Launch.", kind: "launch" },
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
      <ul className="guide-copy">
        <li>
          SF → Tokyo: <strong>{tokyoHeading}° NW</strong>
        </li>
        <li>
          Long east/west shots: <strong>aim toward the nearer pole</strong>
        </li>
      </ul>
    </>
  );
}

const quickTips = {
  welcome: [
    <>
      <strong>Pick a gopher</strong> and aim for the target
    </>,
    <>
      Closer landing = <strong>more points</strong>
    </>,
  ],
  aim: [
    <>
      <strong>AR:</strong> screen toward you, phone’s top edge toward the target
    </>,
    <>
      <strong>Manual aim:</strong> drag the scenery
    </>,
    <>
      <strong>Wrong heading?</strong> Compass (bottom right) → Calibrate compass
    </>,
  ],
  launch: [
    <>
      <strong>Fly:</strong> pull down for distance
    </>,
    <>
      <strong>Dig:</strong> tilt sets distance; pull up in manual aim
    </>,
    <>
      <strong>Let go to lock</strong>, then tap Launch or Dig
    </>,
  ],
} as const;

function LessonCopy({ kind }: { kind: keyof typeof quickTips }): React.JSX.Element {
  return (
    <ul className="guide-copy">
      {quickTips[kind].map((tip, index) => (
        <li key={index}>{tip}</li>
      ))}
    </ul>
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
  const [video, setVideo] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const headingId = useId();
  const lesson = lessons[step] ?? lessons[0];
  const last = step === lessons.length - 1;
  const navigating = useRef(false);
  useEffect(() => {
    if (navigating.current && !video) heading.current?.focus();
  }, [step, video]);

  function go(next: number): void {
    navigating.current = true;
    setStep(next);
  }

  if (video) {
    return (
      <GuideVideo
        doneLabel={doneLabel}
        onDone={onDone}
        onBack={() => {
          setVideo(false);
        }}
      />
    );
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
          {lesson.kind === "welcome" ? (
            <figure className="guide-art">
              <GuideWelcomeArt />
            </figure>
          ) : (
            <GuidePlayPhotos kind={lesson.kind} />
          )}
          <LessonCopy kind={lesson.kind} />
        </>
      )}
      <div className="guide-actions">
        {step === 0 && (
          <button
            className="secondary guide-watch-button"
            type="button"
            onClick={() => {
              navigating.current = true;
              setVideo(true);
            }}
          >
            Watch video
          </button>
        )}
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
