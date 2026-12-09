/** Claim Round 1 music once per local match, including when the tab is reloaded. */
import type { RoomState } from "../room";

const key = "gopher-round-intro-v1";
const heard = new Set<string>();

export function roundIntroMatch(
  state: Pick<RoomState, "code" | "phase" | "round" | "matchSerial" | "matchSeed">,
  eligible: boolean,
): string | undefined {
  return eligible && state.phase === "aim" && state.round === 0
    ? JSON.stringify([state.code, state.matchSerial, state.matchSeed])
    : undefined;
}

export function claimRoundIntro(
  match: string,
  storage: Pick<Storage, "getItem" | "setItem">,
): boolean {
  if (heard.has(match)) return false;
  heard.add(match);
  if (heard.size > 24) {
    const first = heard.values().next().value;
    if (first !== undefined) heard.delete(first);
  }
  try {
    const saved: string[] = JSON.parse(storage.getItem(key) ?? "[]") as string[];
    if (saved.includes(match)) return false;
    storage.setItem(key, JSON.stringify([...saved.slice(-23), match]));
  } catch {
    // The in-memory claim still prevents playback on a mid-round remount.
  }
  return true;
}
