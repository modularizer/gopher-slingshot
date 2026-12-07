/** A private lobby timer: start after an idle stretch, then only occasional nonrepeating gags. */
export type LobbyFight = "pillow" | "food" | "snow";
export type LobbyGag = "rain-hat" | "sneakers" | LobbyFight;
const soloGags = ["rain-hat", "sneakers"] as const satisfies readonly LobbyGag[];
const groupGags = [...soloGags, "pillow", "food", "snow"] as const satisfies readonly LobbyGag[];
export const lobbyGagSeconds = {
  "rain-hat": 5.9,
  sneakers: 5.6,
  pillow: 5.3,
  food: 5.2,
  snow: 5.1,
} satisfies Record<LobbyGag, number>;

export function lobbyQuietMs(seen: boolean, random: number): number {
  return seen ? 68_000 + random * 38_000 : 32_000 + random * 14_000;
}

export function nextLobbyGag(
  previous: LobbyGag | undefined,
  random: number,
  paired = false,
): LobbyGag {
  const options = (paired ? groupGags : soloGags).filter((candidate) => candidate !== previous);
  return options[Math.min(options.length - 1, Math.floor(random * options.length))] ?? "rain-hat";
}

export function createLobbyCadence(random = Math.random) {
  let last: LobbyGag | undefined;
  let due = Infinity;
  let seen = false;
  return {
    meet(now: number): void {
      if (due === Infinity) due = now + lobbyQuietMs(seen, random());
    },
    quiet(now: number): void {
      due = now + lobbyQuietMs(seen, random());
    },
    played(): void {
      seen = true;
    },
    wait(now: number): number {
      return Math.max(0, due - now);
    },
    claim(now: number, paired = false): LobbyGag | undefined {
      if (now < due) return;
      last = nextLobbyGag(last, random(), paired);
      seen = true;
      due = now + lobbyQuietMs(seen, random());
      return last;
    },
  };
}
