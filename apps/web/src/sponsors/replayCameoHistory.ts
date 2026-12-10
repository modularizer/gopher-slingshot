/** Keep only this tab's current match cameo IDs so fresh rounds won't repeat the same gag. */
import { tabStorage } from "../tabStorage";
import {
  cameoForReplay,
  journeyRounds,
  type JourneyCameo,
  type ReplayCameoLane,
} from "./cameoSchedule";
import { seededShuffle } from "../seededRandom";

const key = "gopher-replay-cameos-v1";

function read(match: number, storage = key): (string | null)[] {
  try {
    const value: unknown = JSON.parse(tabStorage.getItem(storage) ?? "null");
    if (!Array.isArray(value) || value[0] !== match || !Array.isArray(value[1])) return [];
    const entries: unknown[] = value[1];
    return entries.slice(0, 10).map((entry) => (typeof entry === "string" ? entry : null));
  } catch {
    return [];
  }
}

export function replayCameoInMatch<T extends string>(
  match: number,
  round: number,
  rounds: number,
  seed: number,
  eligible: readonly T[],
  rare?: T,
): T | undefined {
  const known = read(match);
  const previous = eligible.find((id) => id === known[round]);
  if (previous) return previous;
  if (rare && !known.includes(rare)) return rare;
  return cameoForReplay(
    round,
    rounds,
    seed,
    eligible,
    known.filter((id): id is string => id !== null),
  );
}

const journeyKey = "gopher-journey-cameos-v1";

export function journeyCameoInMatch(
  match: number,
  round: number,
  rounds: number,
  seed: number,
  eligible: readonly JourneyCameo[],
): JourneyCameo | undefined {
  if (!journeyRounds(rounds, seed).includes(round)) return;
  const known = read(match, journeyKey);
  const seen = eligible.find((id) => id === known[round]);
  if (seen) return seen;
  const last = [...known.slice(0, round)].reverse().find((id) => id !== null);
  const choices = seededShuffle(eligible, seed ^ 0x28adae79 ^ round);
  return (
    choices.find((id) => !known.includes(id)) ?? choices.find((id) => id !== last) ?? choices[0]
  );
}

export function rememberReplayCameo(
  match: number,
  round: number,
  id: string,
  lane: ReplayCameoLane = "primary",
): void {
  if (!Number.isInteger(round) || round < 0 || round >= 10) return;
  const storage = lane === "journey" ? journeyKey : key;
  const known = read(match, storage);
  if (known[round] === id) return;
  known[round] = id;
  tabStorage.setItem(storage, JSON.stringify([match, known]));
}
