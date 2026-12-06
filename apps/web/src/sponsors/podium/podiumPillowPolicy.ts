/** Choose at most one occasion per match, with no client-local randomness or replay rerolls. */
function matchHash(key: string): number {
  let result = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) {
    result = Math.imul(result ^ key.charCodeAt(i), 0x01000193);
  }
  return result >>> 0;
}

/** A standard five-round match offers a one-in-five chance for any given takeover. */
export function podiumPillowAllowed(matchKey: string, round: number, rounds: number): boolean {
  return round >= 0 && round < rounds && matchHash(matchKey) % Math.max(5, rounds) === round;
}
