/** Picture-led lessons: objective, geography, and controls. */
import { lazy, Suspense, useCallback, useEffect, useId, useRef, useState } from "react";
import { AdvanceCountdownButton } from "../AdvanceCountdownButton";
import { GuidePlayPhotos } from "./GuidePlayPhotos";
import { GuideGreeting } from "./GuideGreeting";
import { GuideVideo } from "./GuideVideo";
import { GuideFinish } from "./GuideFinish";
import { GlobeLesson, PoleLesson } from "./GeographyLessons";
import { guideHemisphere, type Hemisphere } from "./guideHemisphere";
import { notePlay } from "../telemetry/playSignals";
import { useGuideAutoplay } from "./useGuideAutoplay";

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
  { title: "Land close to the target", kind: "objective" },
  { title: "East and west loop", kind: "poles" },
  { title: "Tokyo is south. Aim northwest.", kind: "globe" },
  { title: "Aim your shot", kind: "aim" },
  { title: "Pull. Lock. Launch.", kind: "launch" },
] as const;

const quickTips = {
  aim: [
    <>
      <strong>Phone:</strong> aim the back like a camera. Keep the top edge up to fly. You can also
      hold it flatter and aim with the top edge.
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
      <strong>Fly:</strong> pull down for distance. Tap the smaller sling at bottom left for finer
      control.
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

function ObjectiveLesson(): React.JSX.Element {
  return (
    <>
      <figure className="guide-art guide-objective-art">
        <img
          src={import.meta.env.BASE_URL + "guide/objective.webp"}
          width={324}
          height={258}
          alt="A gopher’s shot traced across the globe in the game replay."
        />
      </figure>
      <ul className="guide-copy">
        <li>Launch a gopher at real places like Paris or Tokyo.</li>
        <li>
          <strong>Five rounds by default.</strong> A new target each round.
        </li>
        <li>
          <strong>Land closer to score more.</strong> Play solo or with friends.
        </li>
      </ul>
    </>
  );
}

function LessonBody({
  kind,
  hemisphere,
  choose,
  announcing,
}: {
  kind: (typeof lessons)[number]["kind"];
  hemisphere: Hemisphere;
  choose: (hemisphere: Hemisphere) => void;
  announcing: boolean;
}): React.JSX.Element {
  if (kind === "objective") return <ObjectiveLesson />;
  if (kind === "poles") return <PoleLesson hemisphere={hemisphere} choose={choose} />;
  if (kind === "globe") return <GlobeLesson hemisphere={hemisphere} />;
  if (kind === "welcome") return <GuideGreeting announcing={announcing} />;
  return (
    <>
      <GuidePlayPhotos kind={kind} />
      <LessonCopy kind={kind} />
    </>
  );
}

function lessonTitle(lesson: (typeof lessons)[number], hemisphere: Hemisphere): string {
  return lesson.kind === "globe" && hemisphere === "south"
    ? "Sydney is north. Aim southeast."
    : lesson.title;
}

function welcomeVisible(step: number, watching: boolean, finished: unknown, topics: boolean) {
  return step === 0 && !watching && !finished && !topics;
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
  const [watching, setWatching] = useState(false);
  const [finished, setFinished] = useState<"guide" | "video">();
  const [showTopics, setShowTopics] = useState(Boolean(initialHelp));
  const [hemisphere, setHemisphere] = useState(guideHemisphere);
  const heading = useRef<HTMLHeadingElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const headingId = useId();
  const lesson = lessons[step] ?? lessons[0];
  const last = step === lessons.length - 1;
  const title = lessonTitle(lesson, hemisphere);
  const navigating = useRef(false);
  useEffect(() => {
    if (navigating.current && !showTopics && !watching) heading.current?.focus();
  }, [step, showTopics, watching]);

  function go(next: number): void {
    if (step === 0 && next === 1) notePlay("feature.guide-started");
    navigating.current = true;
    setStep(next);
  }

  function read(): void {
    if (step !== 0) notePlay("feature.guide-started");
    setFinished(undefined);
    setWatching(false);
    go(1);
  }

  const showVideo = useCallback(() => {
    setFinished(undefined);
    setWatching(true);
  }, []);
  const watch = useCallback(() => {
    showVideo();
    // A button tap can authorize audible playback. Timed playback waits for a visible player.
    void video.current?.play().catch(() => {
      // The visible player retries, including in muted mode if the browser requires it.
    });
  }, [showVideo]);
  const autoplay = useGuideAutoplay(
    welcomeVisible(step, watching, finished, showTopics),
    showVideo,
  );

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

  if (finished) {
    return (
      <GuideFinish
        finished={finished}
        doneLabel={doneLabel}
        onDone={onDone}
        onFaq={() => {
          setShowTopics(true);
        }}
        onOther={finished === "video" ? read : watch}
      />
    );
  }

  return (
    <>
      {!watching && (
        <section className="guide-lesson" data-kind={lesson.kind} aria-labelledby={headingId}>
          {step > 0 && (
            <p className="guide-progress">
              Step {step} of {lessons.length - 1}
            </p>
          )}
          <h2 id={headingId} ref={heading} tabIndex={-1}>
            {title}
          </h2>
          <LessonBody
            kind={lesson.kind}
            hemisphere={hemisphere}
            choose={setHemisphere}
            announcing={autoplay.announcing}
          />
          <GuideNavigation
            step={step}
            go={go}
            onVideo={watch}
            videoDeadline={autoplay.deadline}
            videoDuration={autoplay.durationMs}
            onNext={() => {
              if (last) {
                notePlay("feature.guide-finished");
                setFinished("guide");
              } else go(step + 1);
            }}
          />
        </section>
      )}
      {(step === 0 || watching) && (
        <GuideVideo
          active={watching}
          playerRef={video}
          onFinish={() => {
            setWatching(false);
            setFinished("video");
          }}
          onBack={read}
        />
      )}
    </>
  );
}

function GuideNavigation({
  step,
  go,
  onVideo,
  videoDeadline,
  videoDuration,
  onNext,
}: {
  step: number;
  go: (next: number) => void;
  onVideo: () => void;
  videoDeadline?: number | undefined;
  videoDuration: number;
  onNext: () => void;
}): React.JSX.Element {
  if (step === 0) {
    return (
      <div className="guide-actions guide-choice">
        <AdvanceCountdownButton
          label="Watch the video"
          onClick={onVideo}
          deadline={videoDeadline}
          durationMs={videoDuration}
        />
        <button
          type="button"
          className="secondary"
          onClick={() => {
            go(1);
          }}
        >
          Read the guide
        </button>
      </div>
    );
  }
  return (
    <div className="guide-actions">
      <button
        className="secondary"
        type="button"
        onClick={() => {
          go(step - 1);
        }}
      >
        Back
      </button>
      <button type="button" onClick={onNext}>
        Next
      </button>
    </div>
  );
}
