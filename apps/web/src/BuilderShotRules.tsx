/** Shared lobby and room-builder controls for allowed shot modes and the compass. */
import { useId } from "react";
import type { Game } from "./games";
import { difficultyOf } from "./roomDifficulty";

/** Put both gameplay rules on one line, directly below the course controls. */
export function BuilderShotRules({
  game,
  onGame,
  inline = false,
}: {
  game: Game;
  onGame: (next: Game) => void;
  inline?: boolean;
}) {
  const modeId = useId();
  const compassId = useId();
  return (
    <div className={inline ? "lobby-shot-rules" : "room-builder-pair"}>
      <div className="room-builder-field">
        <label htmlFor={modeId}>Shot mode</label>
        <select
          id={modeId}
          value={game.shotMode ?? "both"}
          onChange={(event) => {
            const shotMode = event.target.value;
            if (shotMode === "both" || shotMode === "launch" || shotMode === "dig") {
              onGame({ ...game, shotMode });
            }
          }}
        >
          <option value="both">Launch &amp; dig</option>
          <option value="launch">Launch only</option>
          <option value="dig">Dig only</option>
        </select>
      </div>
      <div className="room-builder-field">
        <label htmlFor={compassId}>Compass</label>
        <select
          id={compassId}
          value={(game.compassAllowed ?? difficultyOf(game) !== "expert") ? "allowed" : "off"}
          onChange={(event) => {
            onGame({ ...game, compassAllowed: event.target.value === "allowed" });
          }}
        >
          <option value="allowed">Allowed</option>
          <option value="off">Off</option>
        </select>
      </div>
    </div>
  );
}
