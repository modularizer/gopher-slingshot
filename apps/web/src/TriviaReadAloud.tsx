/** Play the packaged clue or fall back to the device's best English voice when unavailable. */
import { useEffect } from "react";
import { playTriviaNarration } from "./audio/gameAudio";
import { SceneAudioToggle } from "./audio/SceneAudioToggle";
import { masterMuted, subscribeMasterMute } from "./audio/masterMutePreference";
import {
  type NarrationClip,
  triviaClipFor,
  triviaReplayGraceMs,
  triviaSpeechMs,
} from "./triviaReadingTime";

function voiceScore(voice: SpeechSynthesisVoice): number {
  const quality = /natural|enhanced|premium|neural/i.test(voice.name) ? 8 : 0;
  const accent = /^en-US$/i.test(voice.lang) ? 2 : 0;
  return quality + accent + (voice.localService ? 3 : 0);
}

/** Use the local device’s selected English speaking voice for an unrecorded clue or answer. */
export function playTriviaDeviceVoice(question: string): (() => void) | undefined {
  if (!("speechSynthesis" in window) || typeof SpeechSynthesisUtterance !== "function")
    return undefined;
  const utterance = new SpeechSynthesisUtterance(question);
  const english = speechSynthesis.getVoices().filter(({ lang }) => /^en\b/i.test(lang));
  utterance.voice = english.sort((a, b) => voiceScore(b) - voiceScore(a))[0] ?? null;
  utterance.lang = utterance.voice?.lang ?? "en-US";
  utterance.rate = 0.94;
  let finished = false;
  utterance.onend = utterance.onerror = () => {
    finished = true;
  };
  try {
    speechSynthesis.speak(utterance);
  } catch {
    return undefined;
  }
  return () => {
    if (!finished) speechSynthesis.cancel();
  };
}

export function TriviaReadAloud({
  question,
  startsAt,
  answerClip,
  onScheduled,
}: {
  question: string;
  startsAt?: number | undefined;
  answerClip?: NarrationClip | undefined;
  onScheduled?: ((endsAt: number) => void) | undefined;
}): React.JSX.Element {
  useEffect(() => {
    const from = startsAt ?? Date.now();
    const until =
      from + (answerClip ? answerClip.durationMs + triviaReplayGraceMs : triviaSpeechMs(question));
    const clip = answerClip ?? triviaClipFor(question);
    let stopClip: (() => void) | undefined;
    let endSpeech: (() => void) | undefined;
    let timer: number | undefined;
    function stop(): void {
      window.clearTimeout(timer);
      stopClip?.();
      stopClip = undefined;
      endSpeech?.();
      endSpeech = undefined;
    }
    function fallback(): void {
      const wait = Math.max(0, from - Date.now());
      if (wait > 0) {
        timer = window.setTimeout(fallback, wait);
      } else if (!endSpeech && !masterMuted() && Date.now() < until) {
        endSpeech = playTriviaDeviceVoice(question);
      }
    }
    function sync(): void {
      if (masterMuted()) stop();
      else if (Date.now() < until) {
        if (clip)
          stopClip = playTriviaNarration(
            "audio/trivia/" + clip.file,
            from,
            until,
            fallback,
            onScheduled,
          );
        else fallback();
      }
    }
    const unsubscribe = subscribeMasterMute(sync);
    sync();
    return () => {
      unsubscribe();
      stop();
    };
  }, [question, startsAt, answerClip, onScheduled]);

  return <SceneAudioToggle className="trivia-audio-toggle" />;
}
