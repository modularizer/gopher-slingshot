/** Relative receipt age based on this device's clock, never a timestamp from another peer. */
const relative = new Intl.RelativeTimeFormat("en", { numeric: "always" });
const units = [
  ["day", 86400, "d"],
  ["hour", 3600, "h"],
  ["minute", 60, "m"],
  ["second", 1, "s"],
] as const;

export function chatAge(atMs: number, nowMs: number, spellOut = false): string {
  const age = Math.max(0, Math.floor((nowMs - atMs) / 1000));
  for (const [unit, seconds, suffix] of units) {
    if (age < seconds) continue;
    const count = Math.floor(age / seconds);
    return spellOut ? relative.format(-count, unit) : `${count.toString()}${suffix} ago`;
  }
  return "Just now";
}
