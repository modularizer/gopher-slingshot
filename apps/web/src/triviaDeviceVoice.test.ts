/** Expanded clues use the real device speech adapter without breaking recorded clues. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { playTriviaDeviceVoice } from "./TriviaReadAloud";
import { triviaReadingMs, triviaSpeechMs } from "./triviaReadingTime";

afterEach(() => vi.unstubAllGlobals());

describe("unrecorded trivia narration", () => {
  it("speaks the exact new line in a selected high-quality local English voice and cancels on exit", () => {
    const voices = [
      { name: "French", lang: "fr-FR", localService: true },
      { name: "English", lang: "en-US", localService: true },
      { name: "English Natural", lang: "en-US", localService: true },
    ];
    class Utterance {
      readonly text: string;
      voice?: (typeof voices)[number];
      lang?: string;
      rate?: number;
      onend?: () => void;
      onerror?: () => void;

      constructor(text: string) {
        this.text = text;
      }
    }
    const speak = vi.fn<(utterance: Utterance) => void>();
    const cancel = vi.fn();
    const synthesis = { getVoices: () => voices, speak, cancel };
    vi.stubGlobal("window", { speechSynthesis: synthesis });
    vi.stubGlobal("speechSynthesis", synthesis);
    vi.stubGlobal("SpeechSynthesisUtterance", Utterance);
    const line = "A newly authored geography clue needs a voice.";
    const stop = playTriviaDeviceVoice(line);
    expect(speak).toHaveBeenCalledOnce();
    const utterance = speak.mock.calls[0]?.[0];
    expect(utterance).toMatchObject({
      text: line,
      voice: voices[2],
      lang: "en-US",
      rate: 0.94,
    });
    expect(triviaReadingMs(line)).toBe(triviaSpeechMs(line) + 2000);
    stop?.();
    expect(cancel).toHaveBeenCalledOnce();
    const stopFinished = playTriviaDeviceVoice(line);
    speak.mock.calls[1]?.[0].onend?.();
    stopFinished?.();
    expect(cancel).toHaveBeenCalledOnce();
  });

  it("leaves the written question playable on a device without speech synthesis", () => {
    vi.stubGlobal("window", {});
    expect(playTriviaDeviceVoice("Where is this landmark?")).toBeUndefined();
  });
});
