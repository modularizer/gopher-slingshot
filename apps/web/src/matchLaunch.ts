/** One-tab record that carries a public lobby's players into their private match room. */

/** Role and expectations for the first load of a handed-off match room. */
export interface MatchLaunch {
  code: string;
  host: boolean;
  expected: number;
  min: number;
}
const key = "gopher-match-launch-v1";
const maxAgeMs = 60000;
type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** Remember that this tab is about to enter `launch.code`. */
export function storeLaunch(storage: Store, launch: MatchLaunch, now: number): void {
  storage.setItem(key, JSON.stringify({ ...launch, at: now }));
}
function isLaunch(value: unknown): value is MatchLaunch & { at: number } {
  if (value === null || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.code === "string" &&
    typeof v.host === "boolean" &&
    typeof v.at === "number" &&
    Number.isSafeInteger(v.expected) &&
    Number.isSafeInteger(v.min)
  );
}
/** Consume the stored launch if it targets `code` and is recent; otherwise leave nothing behind. */
export function takeLaunch(storage: Store, code: string, now: number): MatchLaunch | null {
  const raw = storage.getItem(key);
  if (raw === null) return null;
  storage.removeItem(key);
  let parsed: unknown = null;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isLaunch(parsed) || parsed.code !== code || now - parsed.at > maxAgeMs) return null;
  return { code: parsed.code, host: parsed.host, expected: parsed.expected, min: parsed.min };
}
