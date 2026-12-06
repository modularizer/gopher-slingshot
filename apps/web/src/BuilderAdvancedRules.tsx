/** More detailed private or solo rules in the pre-creation room builder. */
import type { Game } from "./games";
import { createRoom } from "./room";
import { RoomRuleFields } from "./RoomRuleFields";
import { readRoomRules, roomWithDraft, writeRoomRules, type RoomRuleDraft } from "./roomRuleQuery";

export function BuilderAdvancedRules({
  game,
  rules,
  onRules,
}: {
  game: Game;
  rules: RoomRuleDraft | undefined;
  onRules: (rules: RoomRuleDraft | undefined) => void;
}): React.JSX.Element {
  const defaults = createRoom("BUILDER", "builder", "Host");
  const normal = roomWithDraft(defaults, game);
  return (
    <details className="room-builder-advanced">
      <summary>Advanced room settings</summary>
      <div className="room-settings-rows">
        <RoomRuleFields
          state={roomWithDraft(defaults, game, rules)}
          onSettings={(state) => {
            const { originId, ...rest } = state;
            const params = new URLSearchParams();
            writeRoomRules(params, originId === normal.originId ? rest : state);
            onRules(readRoomRules(params));
          }}
          showDifficulty={false}
        />
      </div>
    </details>
  );
}
