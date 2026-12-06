/** Picture-led lessons with the unexpected geography up front. */
import { lazy, Suspense, useEffect, useId, useRef, useState } from "react";
import { GuidePlayPhotos } from "./GuidePlayPhotos";
import { GuideWelcomeArt } from "./GuideWelcomeArt";
import { GlobeLesson, PoleLesson } from "./GeographyLessons";
import { guideHemisphere, type Hemisphere } from "./guideHemisphere";

const ExtendedGuide = lazy(async () => {
  const { GuideTopics, initialGuideTopic } = await import("./GuideTopics");
  function ExtendedGuidePage({
    initialHelp,
    onBack,
  }: {
    initialHelp?: string | undefined;
    onBack: () => void;
  }): React.JSX.Element {
    const [topic, setTopic] = useState(() =>
      initialHelp ? initialGuideTopic("?help=" + encodeURIComponent(initialHelp)) : undefined,
    );
    return <GuideTopics topic={topic} onTopic={setTopic} onBack={onBack} />;
  }
  return { default: ExtendedGuidePage };
});

const lessons = [
  { title: "Meet Jerry", kind: "welcome" },
  { title: "East and west loop", kind: "poles" },
  { title: "Tokyo is south. Aim northwest.", kind: "globe" },
  { title: "Aim your shot", kind: "aim" },
  { title: "Pull. Lock. Launch.", kind: "launch" },
] as const;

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
      <strong>Phone:</strong> aim the back like a camera, top tipped slightly forward. Or hold it
      flatter and aim with the top edge.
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

function LessonBody({
  kind,
  hemisphere,
  choose,
}: {
  kind: (typeof lessons)[number]["kind"];
  hemisphere: Hemisphere;
  choose: (hemisphere: Hemisphere) => void;
}): React.JSX.Element {
  if (kind === "poles") return <PoleLesson hemisphere={hemisphere} choose={choose} />;
  if (kind === "globe") return <GlobeLesson hemisphere={hemisphere} />;
  return (
    <>
      {kind === "welcome" ? (
        <figure className="guide-art">
          <GuideWelcomeArt />
        </figure>
      ) : (
        <GuidePlayPhotos kind={kind} />
      )}
      <LessonCopy kind={kind} />
    </>
  );
}

export default function GuideSteps({
  onDone,
  doneLabel,
  initialHelp,
}: {
  onDone: () => void;
  doneLabel: string;
  initialHelp?: string | undefined;
}): React.JSX.Element {
  const [step, setStep] = useState(0);
  const [showTopics, setShowTopics] = useState(Boolean(initialHelp));
  const [hemisphere, setHemisphere] = useState(guideHemisphere);
  const heading = useRef<HTMLHeadingElement>(null);
  const headingId = useId();
  const lesson = lessons[step] ?? lessons[0];
  const last = step === lessons.length - 1;
  const title =
    lesson.kind === "globe" && hemisphere === "south"
      ? "Sydney is north. Aim southeast."
      : lesson.title;
  const navigating = useRef(false);
  useEffect(() => {
    if (navigating.current && !showTopics) heading.current?.focus();
  }, [step, showTopics]);

  function go(next: number): void {
    navigating.current = true;
    setStep(next);
  }

  if (showTopics) {
    return (
      <Suspense fallback={<p role="status">Opening the FAQ…</p>}>
        <ExtendedGuide
          initialHelp={initialHelp}
          onBack={() => {
            navigating.current = true;
            setShowTopics(false);
          }}
        />
      </Suspense>
    );
  }

  return (
    <section className="guide-lesson" data-kind={lesson.kind} aria-labelledby={headingId}>
      <p className="guide-progress">
        Step {step + 1} of {lessons.length}
      </p>
      <h2 id={headingId} ref={heading} tabIndex={-1}>
        {title}
      </h2>
      <LessonBody kind={lesson.kind} hemisphere={hemisphere} choose={setHemisphere} />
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
        {last && (
          <button
            className="secondary"
            type="button"
            onClick={() => {
              setShowTopics(true);
            }}
          >
            FAQ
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
