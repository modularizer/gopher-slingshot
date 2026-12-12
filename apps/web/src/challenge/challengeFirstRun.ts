/** New players see the inline tips; prior rounds or challenges keep them collapsed. */
import { localShotKeyPrefix } from "../playerProgress/historyDb";

const key = "gopher-challenge-played-v1";

export function hasAimedBefore(): boolean {
  try {
    return (
      localStorage.getItem(key) === "yes" ||
      Object.keys(localStorage).some((entry) => entry.startsWith(localShotKeyPrefix))
    );
  } catch {
    return false;
  }
}

export function rememberChallengePlayed(): void {
  try {
    localStorage.setItem(key, "yes");
  } catch {
    // This shot still works when browser storage is blocked.
  }
}
