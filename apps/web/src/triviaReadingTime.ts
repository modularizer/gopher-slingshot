/** A shared speech budget, with two seconds after narration for replay. */
import narration from "./triviaNarration.json";

export interface NarrationClip {
  readonly file: string;
  readonly durationMs: number;
}

const clips: Readonly<Record<string, NarrationClip>> = narration;

export const triviaClipFor = (question: string): NarrationClip | undefined => clips[question];
export const triviaReplayGraceMs = 2_000;

export function triviaSpeechMs(question?: string): number {
  if (!question?.trim()) return 8_000;
  const clip = triviaClipFor(question);
  if (clip) return clip.durationMs;
  // The browser voice is chosen by the device and does not expose duration in advance.
  const words = question.trim().split(/\s+/u).length;
  return Math.max(3_000, Math.ceil((words / 2.65) * 1000));
}

export function triviaReadingMs(question?: string): number {
  return triviaSpeechMs(question) + triviaReplayGraceMs;
}
