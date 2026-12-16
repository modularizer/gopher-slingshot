/** Stable catalog order and the actual rewards attached to each goal. */
import { specialCharacters } from "../gopher/specialCharacters";
import { achievementCatalog, type AchievementFacts, type AchievementId } from "./achievements";
import { gearCatalog, type RewardId } from "./rewards";

const wearables = new Map(gearCatalog.map(({ id, gear }) => [id, gear]));

/** Show the reward names from the same catalogs that grant the unlock. */
export function goalRewards(id: AchievementId) {
  return {
    gear: wearables.get(id),
    character: specialCharacters.find(({ unlock }) => unlock === id),
  };
}

/** Progress never changes the position of a goal in the list. */
export function goalStops(facts: AchievementFacts, owned: ReadonlySet<RewardId>) {
  return achievementCatalog.map((goal) => ({
    goal,
    count: owned.has(goal.id) ? goal.goal : Math.min(goal.goal, goal.count(facts)),
  }));
}

export type GoalStop = ReturnType<typeof goalStops>[number];
