/** One answer and target-only globe card, before showing the player’s shot paths and scores. */
import { useCallback, useEffect, useRef, useState } from "react";
import type { Place } from "./locations";
import type { RoomState } from "./room";
import { getTriviaQuestion } from "./places/triviaClues";
import { costumes } from "./gopher/costumes";
import { TriviaReadAloud } from "./TriviaReadAloud";
import { TriviaAnswerPhoto } from "./TriviaAnswerPhoto";
import {
  triviaAnswerFact,
  triviaAnswerNarration,
  triviaPinCoordinates,
} from "./triviaAnswerDetails";
import { type NarrationClip, triviaReadingMs, triviaReplayGraceMs } from "./triviaReadingTime";
import { AdvanceCountdownButton } from "./AdvanceCountdownButton";
import { unlockAudio } from "./audio/gameAudio";
import answerNarration from "./triviaAnswerNarration.json";
import { useTurnExpiry } from "./useTurnDeadline";
import { paintTriviaGlobe } from "./triviaGlobeProjection";
import "./triviaRoundIntro.css";
import "./triviaAnswerReveal.css";

export function isTriviaAnswerRound(state: Pick<RoomState, "phase" | "modeId">, target: Place) {
  return state.phase === "reveal" && getTriviaQuestion(state.modeId, target.id) !== undefined;
}

const answerClips: Readonly<Record<string, NarrationClip>> = answerNarration;

function useAnswerClock(budget: number, onDone: () => void) {
  const [clock, setClock] = useState(() => ({ cycle: 0, start: Date.now(), duration: budget }));
  useTurnExpiry(clock.start + clock.duration, onDone);
  const keepClipOnScreen = useCallback((endsAt: number) => {
    setClock((value) => {
      const duration = endsAt + triviaReplayGraceMs - value.start;
      return duration > value.duration ? { ...value, duration } : value;
    });
  }, []);
  function replay(): void {
    unlockAudio();
    setClock((value) => ({ cycle: value.cycle + 1, start: Date.now(), duration: budget }));
  }
  return { clock, keepClipOnScreen, replay };
}

function TargetGlobe({ target }: { target: Place }): React.JSX.Element {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (canvas.current) paintTriviaGlobe(canvas.current, target.point);
  }, [target.point]);
  return (
    <div className="trivia-target-globe">
      <canvas
        width={296}
        height={296}
        ref={canvas}
        role="img"
        aria-label={`Earth centered on ${target.name}. Pin at ${triviaPinCoordinates(target)}.`}
      />
      <span className="trivia-target-pin" aria-hidden="true" />
    </div>
  );
}

function AnswerHost({ costumeId }: { costumeId: string | undefined }): React.JSX.Element {
  const host = costumes.find(({ id }) => id === costumeId) ?? costumes[0];
  return (
    <img
      className="trivia-answer-host"
      src={import.meta.env.BASE_URL + (host?.src ?? "characters/01-classic.png")}
      width={44}
      height={44}
      alt=""
    />
  );
}

export function TriviaAnswerReveal({
  target,
  onDone,
  costumeId,
}: {
  target: Place;
  onDone: () => void;
  costumeId?: string | undefined;
}): React.JSX.Element {
  const narration = triviaAnswerNarration(target);
  const clip = answerClips[narration];
  const budget = Math.max(
    7_000,
    clip ? clip.durationMs + triviaReplayGraceMs : triviaReadingMs(narration),
  );
  const { clock, keepClipOnScreen, replay } = useAnswerClock(budget, onDone);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  const fact = triviaAnswerFact(target);
  return (
    <section className="trivia-round-intro trivia-answer-reveal" aria-label="Trivia answer">
      <div className="trivia-round-card">
        <div className="trivia-answer-kicker">
          <AnswerHost costumeId={costumeId} />
          <p>The answer was</p>
        </div>
        <h2 ref={heading} tabIndex={-1}>
          {target.name}
        </h2>
        {target.locale && <p className="trivia-answer-locale">{target.locale}</p>}
        <div className="trivia-answer-visual">
          <TriviaAnswerPhoto id={target.id} name={target.name} />
          <TargetGlobe target={target} />
        </div>
        <p className="trivia-answer-coordinates">{triviaPinCoordinates(target)}</p>
        {fact && (
          <p className="trivia-answer-fact">
            <strong>Fun fact:</strong> {fact}
          </p>
        )}
        <div className="trivia-round-actions">
          <TriviaReadAloud
            key={clock.cycle}
            question={narration}
            answerClip={clip}
            onScheduled={keepClipOnScreen}
          />
          <button
            type="button"
            className="secondary trivia-answer-replay"
            aria-label="Replay answer"
            title="Replay answer"
            onClick={replay}
          >
            <span aria-hidden="true">↻</span>
          </button>
          <AdvanceCountdownButton
            className="trivia-round-start"
            label="Shot results"
            ariaLabel="Show shot results"
            deadline={clock.start + clock.duration}
            durationMs={clock.duration}
            onClick={onDone}
          />
        </div>
      </div>
    </section>
  );
}
