/** Capture consistent room names and portraits locally; never accept them from chat frames. */
import { effectiveCostume } from "../roomCostumes";
import type { RoomPlayer, RoomState } from "../room";

export interface ChatAuthor {
  name: string;
  costumeId?: string | undefined;
  spectator: boolean;
}

export function chatAuthor(player: RoomPlayer | undefined, room: RoomState): ChatAuthor {
  return {
    name: player?.name ?? "Player",
    costumeId: player ? (player.costumeId ?? effectiveCostume(player, room.players)) : undefined,
    spectator: player?.spectator ?? false,
  };
}
