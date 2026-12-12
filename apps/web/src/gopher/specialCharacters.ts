/** Earnable character identities; normal costume assignment never hands these out. */
import { savedBadges, type RewardId } from "../playerProgress/rewards";

export const specialCharacters = [
  { id: "frost-scout", name: "Pip", label: "Frost Scout", unlock: "both", color: "#9ed9f0" },
  { id: "aurora-sage", name: "Cosmo", label: "Aurora Sage", unlock: "passport", color: "#d3aaff" },
  { id: "ember-ace", name: "Ember", label: "Ember Ace", unlock: "bullseye", color: "#ffc08c" },
] as const satisfies readonly {
  id: string;
  name: string;
  label: string;
  unlock: RewardId;
  color: string;
}[];

export function specialCharacter(id: string | undefined) {
  return specialCharacters.find((character) => character.id === id);
}
export function canUseCharacter(id: string): boolean {
  const character = specialCharacter(id);
  return !character || savedBadges().has(character.unlock);
}
