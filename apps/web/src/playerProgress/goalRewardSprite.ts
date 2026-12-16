/** Positions in the baked sprite sheet of the actual goal wearable meshes. */
import type { AchievementId } from "./achievements";
import layout from "./goalRewardLayout.json";

const tiles = new Map(layout.ids.map((id, index) => [id, index]));

/** Each icon is a static tile; it never creates its own renderer. */
export function goalRewardSprite(id: AchievementId) {
  const index = tiles.get(id);
  if (index === undefined) return;
  const col = index % layout.columns;
  const row = Math.floor(index / layout.columns);
  return {
    backgroundSize: (layout.columns * 100).toString() + "% " + (layout.rows * 100).toString() + "%",
    backgroundPosition:
      ((col * 100) / (layout.columns - 1)).toString() +
      "% " +
      ((row * 100) / (layout.rows - 1)).toString() +
      "%",
  };
}
