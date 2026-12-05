/** Device-wide display name; only a name the player actually typed is ever stored. */
import { defaultPlayerName } from "./roomNames";

const key = "gopher-room-name";

export function cleanRoomName(value: string): string {
  return value.trim().slice(0, 40);
}

/** The typed name, or "" when the player has never chosen one. */
export function storedRoomName(): string {
  try {
    const saved = cleanRoomName(localStorage.getItem(key) ?? "");
    if (saved === defaultPlayerName) return "";
    if (saved) return saved;
    const old = cleanRoomName(sessionStorage.getItem(key) ?? "");
    if (old && old !== defaultPlayerName) persistRoomName(old);
    return old === defaultPlayerName ? "" : old;
  } catch {
    return "";
  }
}

/** Saves a typed name; an empty name forgets it so the character's name applies again. */
export function persistRoomName(name: string): void {
  try {
    if (name) localStorage.setItem(key, name);
    else {
      localStorage.removeItem(key);
      sessionStorage.removeItem(key);
    }
  } catch {
    // Some private browsing contexts prohibit persistent storage.
  }
}

/** The name sent to the room: the typed one, or the marker meaning "use my character's name". */
export function wireRoomName(typed: string): string {
  return typed || defaultPlayerName;
}
