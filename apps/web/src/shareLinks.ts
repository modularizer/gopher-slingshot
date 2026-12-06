/** The device share sheet and the canonical invitation for a specific room. */
import type { Game } from "./games";
import { plainRoomCode } from "./publicLobby";
import { roomAddress } from "./roomRouting";

export function roomInviteUrl(code: string, game?: Game): string {
  return new URL(
    roomAddress(import.meta.env.BASE_URL, plainRoomCode(code), game),
    window.location.origin,
  ).href;
}

export async function nativeShare(
  data: ShareData,
): Promise<"shared" | "cancelled" | "unavailable"> {
  if (typeof navigator.share !== "function") return "unavailable";
  try {
    await navigator.share(data);
    return "shared";
  } catch (error) {
    return error instanceof Error && error.name === "AbortError" ? "cancelled" : "unavailable";
  }
}
