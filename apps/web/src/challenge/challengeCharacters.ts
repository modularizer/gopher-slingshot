/** Pick from characters not already present in the link; only repeat if the wardrobe is full. */
import { costumes, standardCostumes } from "../gopher/costumes";
import { canUseCharacter } from "../gopher/specialCharacters";
import type { ShotChallenge } from "./shotChallenge";

export function validChallengeCostume(id: unknown): id is string {
  return typeof id === "string" && costumes.some((character) => character.id === id);
}

export function takenChallengeCostumes(challenge: ShotChallenge): Set<string> {
  const taken = new Set<string>();
  if (challenge.costume) taken.add(challenge.costume);
  for (const entry of challenge.previous ?? []) if (entry.costume) taken.add(entry.costume);
  return taken;
}

export function challengeWardrobe(challenge: ShotChallenge) {
  const taken = takenChallengeCostumes(challenge);
  const allowed = costumes.filter(({ id }) => canUseCharacter(id));
  const available = allowed.filter(({ id }) => !taken.has(id));
  return {
    allowed: available.length ? available : allowed,
    occupied: available.length ? taken : new Set<string>(),
  };
}

export function randomChallengeCostume(challenge: ShotChallenge, random = Math.random): string {
  const { allowed } = challengeWardrobe(challenge);
  return allowed[Math.floor(random() * allowed.length)]?.id ?? standardCostumes[0].id;
}
