/** Round targeting and budget policy for one-on-one custom gags. */
import type { RoomState } from "../room";
import { canRunSupplemental, constrainedLink } from "../supplementalBudget";
import type { LoadedBundle } from "./readPack";
import type { PackOffer } from "./roomWire";

export function nextGagRound(
  room: RoomState | undefined,
  offer: Pick<PackOffer, "match" | "round">,
): boolean {
  return (
    !!room?.matchId &&
    room.phase === "reveal" &&
    room.matchId === offer.match &&
    room.round + 1 === offer.round &&
    offer.round < room.rounds
  );
}

export function gagAtLaunch(room: RoomState | undefined, me: string, offer: PackOffer): boolean {
  return (
    !!room?.matchId &&
    room.phase === "aim" &&
    room.matchId === offer.match &&
    room.round === offer.round &&
    !room.turnTimedOut &&
    room.players.some((p) => p.id === me && !p.spectator && !p.submitted)
  );
}

export function transferAllowed(
  room: RoomState | undefined,
  purpose: PackOffer["purpose"],
): boolean {
  if (purpose !== "gag") return canRunSupplemental();
  const net = (
    navigator as Navigator & {
      connection?: {
        saveData?: boolean;
        effectiveType?: string;
        downlink?: number;
        rtt?: number;
      };
    }
  ).connection;
  return room?.phase === "aim" && !document.hidden && navigator.onLine && !constrainedLink(net);
}

export function singleGag(bundle: LoadedBundle): boolean {
  const { root, members } = bundle;
  return (
    members.length === 1 &&
    root.entries.length === 1 &&
    root.entries[0]?.kind === "gag-o-gram" &&
    !root.geography &&
    !root.settings &&
    (root.clips ?? []).every((clip) => clip.gag === root.entries[0]?.id)
  );
}
