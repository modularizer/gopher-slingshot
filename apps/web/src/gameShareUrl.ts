/** Build the same fresh-room address as Swipe to Play, without any current room data. */
import { defaultGame, gamePath } from "./games";

export function gameShareUrl(base: string, origin: string): string {
  return new URL(base + gamePath(defaultGame), origin).href;
}
