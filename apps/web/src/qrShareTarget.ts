/** Choose the game homepage or the current room’s canonical invitation. */
import { gameShareUrl } from "./gameShareUrl";

export function qrShareTarget(
  roomUrl: string | undefined,
  homepage: boolean,
  base: string,
  origin: string,
) {
  const game = homepage || !roomUrl;
  return {
    url: game ? gameShareUrl(base, origin) : roomUrl,
    title: game ? "Gopher Slingshot" : "Join my Gopher Slingshot room",
    alt: game ? "Game homepage QR code" : "Room sharing QR code",
    hint: game ? "Scan to open Gopher Slingshot." : "Scan to join this room.",
  };
}
