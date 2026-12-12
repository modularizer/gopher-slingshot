/** Disabling pack sync leaves local editing and normal multiplayer untouched. */
const key = "gopher-room-pack-sync";
export function roomPackSyncEnabled(): boolean {
  if (import.meta.env.VITE_ROOM_PACK_SYNC === "0") return false;
  try {
    return localStorage.getItem(key) !== "off";
  } catch {
    return false;
  }
}
export function setRoomPackSync(enabled: boolean): void {
  try {
    localStorage.setItem(key, enabled ? "on" : "off");
  } catch {
    /* Unsupported storage keeps sync disabled. */
  }
}
