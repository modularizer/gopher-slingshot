/** Shared round-limit rules and deadline helpers for rooms. */
import { triviaReadingMs } from "./triviaReadingTime";

export const turnLimits = [0, 15, 30, 60, 90, 120] as const;
export type TurnLimit = (typeof turnLimits)[number];

export const turnLimitChoices = turnLimits.map((id) => ({
  id,
  label: id === 0 ? "Off" : `${id.toString()} sec`,
}));

export function validTurnLimit(value: unknown): value is TurnLimit {
  return turnLimits.some((seconds) => seconds === value);
}

export function validTurnDeadline(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

export function turnDeadline(
  seconds: TurnLimit | undefined,
  now: number,
  modeId?: string,
  question?: string,
): number | null {
  if (!seconds) return null;
  const reading =
    question !== undefined || modeId === "trivia" || modeId?.startsWith("trivia-")
      ? triviaReadingMs(question)
      : 0;
  return now + seconds * 1000 + reading;
}

export function turnHasEnded(deadline: number | null | undefined, now: number): boolean {
  return deadline != null && now >= deadline;
}

export function remainingTurnMs(deadline: number, seconds: TurnLimit, now: number): number {
  return Math.max(0, Math.min(seconds * 1000, deadline - now));
}

/** Convert another player's timestamp to a local deadline without assuming clocks agree. */
export function projectTurnDeadline(
  deadline: number,
  seconds: TurnLimit,
  sentAt: number,
  receivedAt: number,
): number {
  return receivedAt + remainingTurnMs(deadline, seconds, sentAt);
}
