/** Keep only this tab's current match cameo IDs so fresh rounds won't repeat the same gag. */
import { tabStorage } from "../tabStorage";
import { cameoForReplay } from "./cameoSchedule";

const key = "gopher-replay-cameos-v1";

function read(match: number): (string | null)[] {
  try {
    const value: unknown = JSON.parse(tabStorage.getItem(key) ?? "null");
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

export function rememberReplayCameo(match: number, round: number, id: string): void {
  if (!Number.isInteger(round) || round < 0 || round >= 10) return;
  const known = read(match);
  if (known[round] === id) return;
  known[round] = id;
  tabStorage.setItem(key, JSON.stringify([match, known]));
}
