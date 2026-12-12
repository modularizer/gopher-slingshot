/** Let players inspect an earned character’s real unlock condition without equipping it. */
import { useContext, useId, useState } from "react";
import { RoomProfiles } from "../playerProgress/profileScore";
import { gearCatalog } from "../playerProgress/rewards";
import type { specialCharacter } from "./specialCharacters";
import "./wardrobeUnlock.css";

type Special = NonNullable<ReturnType<typeof specialCharacter>>;

function LockIcon() {
  return (
    <svg viewBox="0 0 20 20" width="16" height="16" fill="none" aria-hidden="true">
      <path
        d="M6 8V6a4 4 0 1 1 8 0v2M4 8h12v9H4zM10 11v3"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function WardrobeUnlock({ character }: { character: Special }) {
  const [expanded, setExpanded] = useState(false);
  const details = useId();
  const profile = useContext(RoomProfiles);
  const localId = profile?.localId;
  const badge = gearCatalog.find(({ id }) => id === character.unlock);
  return (
    <div className="wardrobe-unlock" style={{ color: character.color }}>
      <button
        type="button"
        className="wardrobe-unlock-trigger"
        aria-expanded={expanded}
        aria-controls={details}
        aria-label={"How to unlock " + character.label}
        onClick={() => {
          setExpanded((value) => !value);
        }}
      >
        <LockIcon />
        How to unlock
      </button>
      {expanded && (
        <div className="wardrobe-unlock-details" id={details}>
          <strong>{badge?.name ?? character.label}</strong>
          <p>{badge?.requirement ?? "Complete the matching achievement in My Gopher."}</p>
          {profile && localId && profile.canOpen(localId) && (
            <button
              type="button"
              className="secondary"
              aria-haspopup="dialog"
              onClick={(event) => {
                profile.open(localId, event.currentTarget);
              }}
            >
              My Gopher
            </button>
          )}
        </div>
      )}
    </div>
  );
}
