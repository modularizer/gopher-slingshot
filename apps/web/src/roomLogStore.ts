/** Keeps a room's event log in this tab's session so a reload rejoins with its history. */
import { tabStorage } from "./tabStorage";
import { validEvent } from "./roomEventWire";
import type { RoomEvent } from "./roomLog";

const maxEvents = 4000;
const keyFor = (code: string, id: string): string => `gopher-room-log-v1:${code}:${id}`;

export function loadRoomLog(code: string, id: string): RoomEvent[] {
  try {
    const raw = tabStorage.getItem(keyFor(code, id));
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.slice(0, maxEvents).filter(validEvent) : [];
  } catch {
    return [];
  }
}

export function saveRoomLog(code: string, id: string, events: readonly RoomEvent[]): void {
  try {
    tabStorage.setItem(keyFor(code, id), JSON.stringify(events.slice(-maxEvents)));
  } catch {
    // The room keeps working without a saved copy.
  }
}
