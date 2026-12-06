/** Resolve an entered code or a same-game invite without navigating to arbitrary QR payloads. */
import { pastedLink, readRoute, roomPath, validRoomCode } from "./roomRouting";

export function roomInviteDestination(
  input: string,
  base: string,
  origin: string,
): string | undefined {
  const code = input.trim().toUpperCase();
  if (validRoomCode(code)) return roomPath(base, code);
  const address = pastedLink(input);
  if (!address) return;
  const url = new URL(address);
  if (url.origin !== origin || !url.pathname.startsWith(base)) return;
  const route = readRoute(url, base, () => "PREVIEW");
  return route.screen === "room" && !route.fresh && !route.solo ? url.href : undefined;
}
