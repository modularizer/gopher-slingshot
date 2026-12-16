/** Show the prize, not an achievement symbol. Characters and gear use the same art as play. */
import type { AchievementId } from "./achievements";
import { goalRewards } from "./goalDisplay";
import { goalRewardSprite } from "./goalRewardSprite";
import { gameStageAsset } from "../gopher/stageAssets";

const atlas = gameStageAsset("rewards/goal-gear.webp");

/** When a goal also unlocks a character, the wearable remains visible in the corner. */
export function GoalRewardIcon({ id }: { id: AchievementId }): React.JSX.Element {
  const sprite = goalRewardSprite(id);
  const { character } = goalRewards(id);
  return (
    <span
      className="goal-reward-icon"
      data-character-reward={Boolean(character)}
      aria-hidden="true"
    >
      {character && (
        <img
          src={gameStageAsset("characters/" + character.id + ".webp")}
          alt=""
          loading="lazy"
          decoding="async"
        />
      )}
      {sprite && (
        <span
          className="goal-gear-icon"
          style={{ ...sprite, backgroundImage: `url("${atlas}")` }}
        />
      )}
    </span>
  );
}
