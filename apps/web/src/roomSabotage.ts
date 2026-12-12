/** Replicated prank inventory and delivery. No writes to shots, timers, or results. */
import type { RoomPlayer, RoomState } from "./room";
import { hashSeed } from "./seededRandom";
import { isScoreMeshRoom } from "./scoreMeshTopology";

export const originalSabotages = ["beam-noodles", "wet-cement", "goose-inspector"] as const;
export const giftKinds = ["coffee-gift", "teddy-gift"] as const;
export const sabotageKinds = [...originalSabotages, ...giftKinds] as const;
export type SabotageKind = (typeof sabotageKinds)[number];

export function isGift(item: SabotageKind): boolean {
  return item === "coffee-gift" || item === "teddy-gift";
}

/** Once a match starts, its draw pool must not change on rejoin or app update. */
export function sabotagePool(state: RoomState): readonly SabotageKind[] {
  return state.prankGifts ? sabotageKinds : originalSabotages;
}

export function freezePrankGifts(state: RoomState): RoomState {
  const players = state.players.filter((p) => !p.spectator);
  return players.length > 0 && players.every((p) => p.supportsPrankGifts)
    ? {
        ...state,
        prankGifts: true,
        ...(players.every((p) => p.supportsGagOGram) && { gagOGramChoice: true }),
        ...(players.every((p) => p.supportsGagConsent) && { gagConsent: true }),
      }
    : state;
}

export const sabotageName: Record<SabotageKind, string> = {
  "beam-noodles": "Beam Noodles",
  "wet-cement": "Wet Cement",
  "goose-inspector": "Goose Inspector",
  "coffee-gift": "Coffee Break",
  "teddy-gift": "Teddy Copilot",
};

export interface SabotageCommand {
  match: string;
  round: number;
  target: string;
  item: SabotageKind;
}
export interface SabotageDelivery extends SabotageCommand {
  sender: string;
  senderName: string;
  senderCostume: string | undefined;
}

export function markSabotageSupport(
  state: RoomState,
  peer: string,
  enabled: boolean | undefined,
  gifts?: true,
  choose?: true,
  consent?: true,
): RoomState {
  if (!enabled) return state;
  return {
    ...state,
    players: state.players.map((p) =>
      p.id === peer
        ? {
            ...p,
            supportsSabotage: true,
            ...(gifts && { supportsPrankGifts: true }),
            ...(choose && { supportsGagOGram: true }),
            ...(consent && { supportsGagConsent: true }),
          }
        : p,
    ),
  };
}

export function activeSabotage(state: RoomState, target: string | undefined, round = state.round) {
  return state.sabotage?.find((entry) => entry.round + 1 === round && entry.target === target);
}

export function sentSabotage(state: RoomState, sender: string) {
  return state.sabotage?.find((entry) => entry.round === state.round && entry.sender === sender);
}

function supportsRoomSabotage(players: RoomPlayer[], sender: string): boolean {
  let shooters = 0;
  let senderIsShooter = false;
  for (const player of players) {
    if (player.spectator) continue;
    if (!player.supportsSabotage) return false;
    shooters++;
    if (player.id === sender) senderIsShooter = true;
  }
  return senderIsShooter && shooters >= 2;
}

function eligibleRound(state: RoomState) {
  return (
    state.phase === "reveal" &&
    state.round + 1 < state.rounds &&
    typeof state.matchId === "string" &&
    !isScoreMeshRoom(state.code)
  );
}

export function availableSabotage(state: RoomState, sender: string): SabotageKind | undefined {
  if (!eligibleRound(state) || sentSabotage(state, sender)) return;
  if (!supportsRoomSabotage(state.players, sender)) return;
  if (!state.results.some((shot) => shot.playerId === sender && shot.status !== "no-shot")) return;
  const order = hashSeed((state.matchId ?? "") + ":" + sender) + state.round;
  const pool = sabotagePool(state);
  return pool[order % pool.length];
}

/** Spend one slot on any item only in matches that started with the picker. */
export function availableSabotageItems(state: RoomState, sender: string): readonly SabotageKind[] {
  const drawn = availableSabotage(state, sender);
  if (!drawn) return [];
  return state.gagOGramChoice ? sabotagePool(state) : [drawn];
}

type TargetRoster = Pick<RoomState, "players" | "sabotage" | "round">;

function targetEligibility(state: TargetRoster, sender: string) {
  const queued = new Set<string>();
  for (const delivery of state.sabotage ?? []) {
    if (delivery.round === state.round) queued.add(delivery.target);
  }
  return (player: RoomPlayer) =>
    !player.spectator && player.id !== sender && !queued.has(player.id);
}

export function sabotageTargets(state: TargetRoster, sender: string): RoomPlayer[] {
  return state.players.filter(targetEligibility(state, sender));
}

export function hasSabotageTarget(state: TargetRoster, sender: string): boolean {
  return state.players.some(targetEligibility(state, sender));
}

export function applySabotage(state: RoomState, peer: string, command: SabotageCommand): RoomState {
  return state.gagConsent ? state : deliverSabotage(state, peer, command);
}

function deliverSabotage(state: RoomState, peer: string, command: SabotageCommand): RoomState {
  if (command.match !== state.matchId || command.round !== state.round) return state;
  if (!availableSabotageItems(state, peer).includes(command.item)) return state;
  const eligible = targetEligibility(state, peer);
  if (!state.players.some((p) => p.id === command.target && eligible(p))) return state;
  const player = state.players.find((p) => p.id === peer);
  if (!player) return state;
  return {
    ...state,
    revision: state.revision + 1,
    sabotage: [
      ...(state.sabotage ?? []),
      {
        ...command,
        sender: peer,
        senderName: player.name,
        senderCostume: player.costumeId,
      },
    ],
  };
}

export function canOfferGags(state: RoomState): boolean {
  return (
    Boolean(state.gagConsent) && state.players.every((p) => p.spectator || p.supportsGagConsent)
  );
}

/** Built-in gags ship with Gopher, so there is nothing to download. */
export function offerGag(state: RoomState, sender: string, command: SabotageCommand): RoomState {
  return canOfferGags(state) ? deliverSabotage(state, sender, command) : state;
}
