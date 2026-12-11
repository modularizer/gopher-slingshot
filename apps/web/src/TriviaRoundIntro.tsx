/** Give each clue a quiet, full-screen read before the controls appear. */
import { useEffect, useRef, useState } from "react";
import { AdvanceCountdownButton } from "./AdvanceCountdownButton";
import { SceneAudioToggle } from "./audio/SceneAudioToggle";
import { TriviaReadAloud } from "./TriviaReadAloud";
import { costumes } from "./gopher/costumes";
import { triviaPlaybackEnd } from "./roomTriviaReplay";
import { triviaReadingMs, triviaReplayGraceMs } from "./triviaReadingTime";
import type { RoomState } from "./room";
import { tabStorage } from "./tabStorage";
import { useTurnExpired, useTurnExpiry } from "./useTurnDeadline";
import "./triviaRoundIntro.css";

import { triviaPlaybackToken, triviaSeenKey } from "./triviaIntroState";

function useReadingClock(
  token: string,
  reading: boolean,
  budget: number,
  sharedEnd: number | undefined,
) {
  const [clock, setClock] = useState<{ token: string; localEnd: number; now: number }>();
  useEffect(() => {
    if (!reading) return;
    const localEnd = sharedEnd ?? Date.now() + budget;
    const update = (): void => {
      setClock({ token, localEnd, now: Date.now() });
    };
    update();
    const timer = window.setInterval(update, 100);
    return () => {
      window.clearInterval(timer);
    };
  }, [budget, reading, token, sharedEnd]);
  return clock?.token === token ? clock : undefined;
}

export function useTriviaReading(state: RoomState, eligible: boolean, question?: string) {
  const playback = state.triviaPlayback;
  const replay = playback?.replay ?? 0;
  const token = triviaPlaybackToken(state);
  const [seen, setSeen] = useState(() => tabStorage.getItem(triviaSeenKey));
  const shared = Boolean(state.aimClock);
  const end = playbackEnd(playback);
  const seenCurrent = seen === token;
  const reading = useReadingGate(eligible, shared, end, seenCurrent);
  function continueToAim(): void {
    tabStorage.setItem(triviaSeenKey, token);
    setSeen(token);
  }
  const budget = triviaReadingMs(question);
  const local = useReadingClock(token, reading, budget, end);
  useLegacyReadingExpiry(reading, shared, end ?? local?.localEnd, continueToAim);
  const remaining = local ? Math.max(0, local.localEnd - local.now) : budget;
  return {
    reading,
    continueToAim,
    remaining,
    replay,
    startsAt: playback?.startsAt,
    shared,
    waiting: shared && seenCurrent,
  };
}

const playbackEnd = (playback: RoomState["triviaPlayback"]) =>
  playback ? triviaPlaybackEnd(playback) : undefined;

function useReadingGate(
  eligible: boolean,
  shared: boolean,
  end: number | undefined,
  seen: boolean,
) {
  const opened = useTurnExpired(shared ? end : null);
  return eligible && (shared ? !opened : !seen);
}

function useLegacyReadingExpiry(
  reading: boolean,
  shared: boolean,
  end: number | undefined,
  onDone: () => void,
) {
  useTurnExpiry(reading && !shared ? end : null, onDone);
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
  shared,
  waiting,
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
  shared: boolean;
  waiting: boolean;
}): React.JSX.Element {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), [round]);
  const host = costumes.find(({ id }) => id === costumeId) ?? costumes[0];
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
          {waiting ? (
            <SceneAudioToggle className="trivia-audio-toggle" />
          ) : (
            <TriviaReadAloud
              key={question + replay.toString()}
              question={question}
              startsAt={startsAt}
            />
          )}
          <AdvanceCountdownButton
            className="trivia-round-start"
            label={waiting ? "Waiting to aim" : shared ? "Skip narration" : "Start aiming"}
            disabled={waiting}
            onClick={onContinue}
            remainingMs={remaining}
            durationMs={triviaReadingMs(question)}
          />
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
