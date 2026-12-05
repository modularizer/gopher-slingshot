/** First-run guide state is independent of merely having picked a costume in the lobby. */
import { hasPlayedBefore } from "../gopher/costumeHistory";

const guideKey = "gopher-guide-completed-v2";

export function needsFirstRunGuide(storage: Pick<Storage, "getItem">): boolean {
  try {
    return storage.getItem(guideKey) !== "yes" && !hasPlayedBefore(storage);
  } catch {
    return true;
  }
}

export function markGuideComplete(storage: Pick<Storage, "setItem">): void {
  try {
    storage.setItem(guideKey, "yes");
  } catch {
    // The current visit can still dismiss the guide without persistent storage.
  }
}
