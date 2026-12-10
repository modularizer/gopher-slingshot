/** Give each clue a quiet, full-screen read before the controls appear. */
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { TriviaReadAloud } from "./TriviaReadAloud";
import { costumes } from "./gopher/costumes";
import { triviaPlaybackEnd } from "./roomTriviaReplay";
import { triviaReadingMs, triviaReplayGraceMs } from "./triviaReadingTime";
import type { RoomState } from "./room";
import { tabStorage } from "./tabStorage";
import { useTurnExpiry } from "./useTurnDeadline";
import "./triviaRoundIntro.css";

import { triviaPlaybackToken, triviaSeenKey } from "./triviaIntroState";

function useReadingClock(token: string, reading: boolean, budget: number) {
  const [clock, setClock] = useState<{ token: string; localEnd: number; now: number }>();
  useEffect(() => {
    if (!reading) return;
    const localEnd = Date.now() + budget;
    const update = (): void => {
      setClock({ token, localEnd, now: Date.now() });
    };
    update();
    const timer = window.setInterval(update, 100);
    return () => {
      window.clearInterval(timer);
    };
  }, [budget, reading, token]);
  return clock?.token === token ? clock : undefined;
}

export function useTriviaReading(state: RoomState, eligible: boolean, question?: string) {
  const playback = state.triviaPlayback;
  const replay = playback?.replay ?? 0;
  const token = triviaPlaybackToken(state);
  const [seen, setSeen] = useState(() => tabStorage.getItem(triviaSeenKey));
  const reading = eligible && seen !== token;
  function continueToAim(): void {
    tabStorage.setItem(triviaSeenKey, token);
    setSeen(token);
  }
  const budget = triviaReadingMs(question);
  const local = useReadingClock(token, reading, budget);
  const end = playback ? triviaPlaybackEnd(playback) : local?.localEnd;
  useTurnExpiry(reading ? end : null, continueToAim);
  const remaining = end === undefined || !local ? budget : Math.max(0, end - local.now);
  return { reading, continueToAim, remaining, replay, startsAt: playback?.startsAt };
}

export function TriviaRoundIntro({
  question,
  round,
  rounds,
  onContinue,
  remaining,
  costumeId,
  startsAt,
  replay,
  onReplay,
}: {
  question: string;
  round: number;
  rounds: number;
  onContinue: () => void;
  remaining: number;
  costumeId?: string | undefined;
  startsAt?: number | undefined;
  replay: number;
  onReplay?: (() => void) | undefined;
}): React.JSX.Element {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), [round]);
  const host = costumes.find(({ id }) => id === costumeId) ?? costumes[0];
  const progress = Math.min(1, remaining / triviaReadingMs(question));
  return (
    <section className="trivia-round-intro" aria-label="Trivia question">
      <div className="trivia-round-card">
        <img
          className="trivia-round-host"
          src={import.meta.env.BASE_URL + (host?.src ?? "characters/01-classic.png")}
          width={88}
          height={88}
          alt=""
        />
        <p>
          Trivia · {round + 1} / {rounds}
        </p>
        <h2 ref={heading} tabIndex={-1}>
          {question}
        </h2>
        <div className="trivia-round-actions">
          <TriviaReadAloud
            key={question + replay.toString()}
            question={question}
            startsAt={startsAt}
          />
          <button
            className="trivia-round-start"
            type="button"
            onClick={onContinue}
            style={{ "--reading-remaining": progress } as CSSProperties}
          >
            <span>Start aiming</span>
            <span className="trivia-round-count" aria-hidden="true">
              {Math.ceil(remaining / 1000)}s
            </span>
          </button>
        </div>
        {onReplay && (
          <div className="trivia-replay-slot">
            {remaining > 0 && remaining <= triviaReplayGraceMs && (
              <button className="secondary trivia-ask-again" type="button" onClick={onReplay}>
                ↻ Replay question
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
