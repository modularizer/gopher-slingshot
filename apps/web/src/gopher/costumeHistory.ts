/** Keep a browser's most recently played costumes and confirmed per-room picks. */
import { costumes } from "./costumes";

const recentKey = "gopher-played-costumes-v1";
const lockedKey = (room: string, peer: string): string => "gopher-room-pick:" + room + ":" + peer;
const isCostume = (id: unknown): id is string =>
  typeof id === "string" && costumes.some((look) => look.id === id);

export function hasPlayedBefore(storage: Pick<Storage, "getItem">): boolean {
  try {
    const raw: unknown = JSON.parse(storage.getItem(recentKey) ?? "[]");
    return Array.isArray(raw) && raw.some(isCostume);
  } catch {
    return false;
  }
}

export function costumeHistory(): string[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(recentKey) ?? "[]");
    const history = Array.isArray(raw) ? raw.filter(isCostume) : [];
    const previous = localStorage.getItem("gopher-costume");
    return [...new Set([...history, ...(isCostume(previous) ? [previous] : [])])];
  } catch {
    return [];
  }
}

export function recordPlayedCostume(id: string): void {
  if (!isCostume(id)) return;
  try {
    localStorage.setItem(
      recentKey,
      JSON.stringify([id, ...costumeHistory().filter((look) => look !== id)]),
    );
  } catch {
    // The game remains playable when browser storage is disabled.
  }
}

export function savedRoomPick(room: string, peer: string): string | undefined {
  try {
    const id = localStorage.getItem(lockedKey(room, peer));
    return isCostume(id) ? id : undefined;
  } catch {
    return undefined;
  }
}

export function storeRoomPick(room: string, peer: string, id?: string): void {
  try {
    if (isCostume(id)) localStorage.setItem(lockedKey(room, peer), id);
    else localStorage.removeItem(lockedKey(room, peer));
  } catch {
    // The live room is still authoritative.
  }
}
