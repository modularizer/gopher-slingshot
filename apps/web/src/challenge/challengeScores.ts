/** A self-contained share chain. Its fragment keeps scores out of HTTP requests. */
import { validChallengeCostume } from "./challengeCharacters";
import { cleanName } from "../recapLink";

export interface ChallengeScore {
  name: string;
  score: number;
  preset?: boolean | undefined;
  costume?: string | undefined;
}

export const maxChallengeScores = 256;
const maxFragmentLength = 48_000;

export function shareChallengeName(name: string): string {
  return cleanName(name.replace(/[\u202a-\u202e\u2066-\u2069]/gu, ""));
}

export function encodeChallengeScores(scores: readonly ChallengeScore[]): string {
  const text = JSON.stringify(
    scores.map(({ name, score, preset, costume }) => [
      shareChallengeName(name),
      score,
      preset ? 1 : 0,
      costume ?? "",
    ]),
  );
  const bytes = new TextEncoder().encode(text);
  return btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(""))
    .replace(/\+/gu, "-")
    .replace(/\//gu, "_")
    .replace(/=+$/u, "");
}

function scoreTuple(value: unknown): value is readonly unknown[] {
  return Array.isArray(value) && (value.length === 3 || value.length === 4);
}
function validScore(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && value <= 20_000;
}
function scoreRow(value: unknown): ChallengeScore | undefined {
  if (!scoreTuple(value)) return;
  const [name, score, preset, costume] = value;
  if (typeof name !== "string" || !validScore(score) || (preset !== 0 && preset !== 1)) return;
  return {
    name: shareChallengeName(name),
    score,
    ...(preset === 1 && { preset: true }),
    ...(validChallengeCostume(costume) && { costume }),
  };
}

export function decodeChallengeScores(raw: string | null): ChallengeScore[] | undefined {
  if (raw === null) return [];
  if (raw.length > maxFragmentLength || !/^[a-z0-9_-]+$/iu.test(raw)) return;
  try {
    const binary = atob(raw.replace(/-/gu, "+").replace(/_/gu, "/"));
    const parsed: unknown = JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(
        Uint8Array.from(binary, (char) => char.charCodeAt(0)),
      ),
    );
    if (!Array.isArray(parsed) || parsed.length >= maxChallengeScores) return;
    const scores = parsed.map(scoreRow);
    if (scores.some((row) => row === undefined)) return;
    return scores.filter((row): row is ChallengeScore => row !== undefined);
  } catch {
    return undefined;
  }
}
