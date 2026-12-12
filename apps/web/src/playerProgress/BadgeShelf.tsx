/** Earned gear and special characters, on the same 3D gopher used in the game. */
import { useContext, useEffect, useRef, useState, type CSSProperties } from "react";
import { playProfileCue } from "../audio/profileAudio";
import { specialCharacters } from "../gopher/specialCharacters";
import { useCostumeChoice, WardrobeRoomCharacter } from "../gopher/CostumePicker";
import { achievementFacts, type AchievementFacts } from "./achievements";
import { loadProgress } from "./progressSource";
import {
  earnedBadges,
  equippedOutfit,
  gearCatalog,
  savedBadges,
  saveGear,
  slots,
  type RewardId,
} from "./rewards";
import { TrailMedal } from "./TrailMedal";
import { TrailStage, trophyColors } from "./TrailStage";
import type { playerProgress } from "./summarize";
import "./wardrobeNavigation.css";

type Progress = ReturnType<typeof playerProgress>;
type Gear = (typeof gearCatalog)[number];
export type ChooseSpecial = (id: string) => "chosen" | "taken" | "spectating";

const shortGear: Partial<Record<RewardId, string>> = {
  "trail-pin": "Trail pin",
  "veteran-watch": "Compass watch",
  "distance-crown": "Crown",
  "jade-circlet": "Circlet",
  "wayfinder-sash": "Silk sash",
  quiz: "Quiz pin",
  "quiz-five": "Specs",
  passport: "Passport sash",
  both: "Cuff",
  crew: "Crew crest",
  radio: "Headphones",
  precision: "Range watch",
  bullseye: "Deadeye",
};

function GearRail({
  gear,
  picked,
  earned,
  pick,
}: {
  gear: Gear[];
  picked: RewardId;
  earned: ReadonlySet<RewardId>;
  pick: (id: RewardId) => void;
}) {
  const rail = useRef<HTMLDivElement>(null);
  useEffect(() => {
    rail.current
      ?.querySelector('[aria-pressed="true"]')
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [picked, gear.length]);
  return (
    <div ref={rail} className="trophy-rail wardrobe-items" role="group" aria-label="Gear">
      {gear.map((item) => (
        <button
          type="button"
          key={item.id}
          aria-pressed={picked === item.id}
          aria-label={item.gear + (earned.has(item.id) ? ", owned" : ", locked")}
          style={{ "--gem": trophyColors[item.id].light } as CSSProperties}
          onClick={() => {
            if (picked !== item.id) playProfileCue("tab");
            pick(item.id);
          }}
        >
          <TrailMedal icon={item.id} earned={earned.has(item.id)} />
          <span>{shortGear[item.id] ?? item.name}</span>
        </button>
      ))}
    </div>
  );
}

function unlockText(id: RewardId): string {
  const badge = gearCatalog.find((entry) => entry.id === id);
  return badge ? `Earn ${badge.name}. ${badge.requirement}` : "Locked";
}

function SpecialCharacters({
  earned,
  choose,
}: {
  earned: ReadonlySet<RewardId>;
  choose: ChooseSpecial | undefined;
}) {
  const { id: preference, setId } = useCostumeChoice();
  const active = useContext(WardrobeRoomCharacter);
  const current = active ?? preference;
  const [picked, setPicked] = useState(
    specialCharacters.find(({ id }) => id === current) ?? specialCharacters[0],
  );
  const [message, setMessage] = useState("");
  const [celebration, celebrate] = useState(0);
  const owns = earned.has(picked.unlock);
  const wearing = picked.id === current;

  return (
    <div className="wardrobe-content" style={{ "--gem": picked.color } as CSSProperties}>
      <div className="trophy-hero">
        <TrailStage costume={picked.id} wardrobe="special" celebration={celebration} />
        <div className="trophy-hero-copy">
          <h2>{picked.label}</h2>
          <p>{picked.name}</p>
        </div>
        <span className="trophy-state">{wearing ? "Selected" : owns ? "Unlocked" : "Locked"}</span>
      </div>
      <div className="trophy-rail special-rail" role="group" aria-label="Special gophers">
        {specialCharacters.map((character) => (
          <button
            type="button"
            key={character.id}
            aria-pressed={character.id === picked.id}
            style={{ "--gem": character.color } as CSSProperties}
            aria-label={
              character.label + (earned.has(character.unlock) ? ", unlocked" : ", locked")
            }
            onClick={() => {
              if (character.id !== picked.id) playProfileCue("tab");
              setPicked(character);
              setMessage("");
            }}
          >
            <TrailMedal icon={character.unlock} earned={earned.has(character.unlock)} />
            {character.label}
          </button>
        ))}
      </div>
      <div className="trophy-goal">
        <p>
          {message || (owns ? "Available in the character turntable." : unlockText(picked.unlock))}
        </p>
        {owns && (
          <button
            type="button"
            className="trophy-wear"
            onClick={() => {
              const result = choose?.(picked.id) ?? "chosen";
              if (result === "chosen") {
                setId(picked.id);
                setMessage(picked.label + " selected.");
                playProfileCue("equip");
                celebrate((n) => n + 1);
              } else {
                setMessage(
                  result === "taken"
                    ? "Someone in this room already picked this gopher."
                    : "Join as a player to pick a gopher.",
                );
              }
            }}
          >
            Use character
          </button>
        )}
      </div>
    </div>
  );
}

// The wardrobe keeps selection, filter and equipment state independent.
function chosenGear(gear: readonly (typeof gearCatalog)[number][], selected?: RewardId) {
  return gear.find(({ id }) => id === selected) ?? gear[0] ?? gearCatalog[0];
}
function GearWardrobe({
  initial,
  earned,
  progress,
}: {
  initial?: RewardId | undefined;
  earned: ReadonlySet<RewardId>;
  progress?: { value: Progress; facts: AchievementFacts } | undefined;
}) {
  const [outfit, setOutfit] = useState(equippedOutfit);
  const [filter, setFilter] = useState<"owned" | "all">(() =>
    (initial && !earned.has(initial)) || !earned.size ? "all" : "owned",
  );
  const [selected, setSelected] = useState<RewardId | undefined>(
    () => initial ?? outfit.head ?? outfit.chest ?? outfit.paw,
  );
  const [error, setError] = useState("");
  const [celebration, celebrate] = useState(0);
  const gear = gearCatalog.filter(({ id }) => filter === "all" || earned.has(id));
  const item = chosenGear(gear, selected);
  const owns = earned.has(item.id);
  const wearing = outfit[item.slot] === item.id;
  const count = progress ? Math.min(item.goal, item.count(progress.value, progress.facts)) : 0;
  const preview = filter === "owned" && !gear.length ? outfit : { ...outfit, [item.slot]: item.id };
  function gearDetails(): React.JSX.Element {
    return (
      <>
        {gear.length > 0 ? (
          <>
            <GearRail gear={gear} picked={item.id} earned={earned} pick={setSelected} />
            <div className="trophy-goal">
              <p>
                {wearing
                  ? "Saved for your shots and replays."
                  : owns
                    ? "Try it on, then wear it."
                    : item.requirement}
              </p>
              {owns ? (
                <button
                  type="button"
                  className="trophy-wear"
                  onClick={() => {
                    if (saveGear(item.id, !wearing)) {
                      setOutfit(equippedOutfit());
                      setError("");
                      if (!wearing) {
                        playProfileCue("equip");
                        celebrate((n) => n + 1);
                      } else playProfileCue("tab");
                    } else setError("Couldn’t save your outfit.");
                  }}
                >
                  {wearing ? "Take off" : "Wear it"}
                </button>
              ) : (
                <div className="trophy-mini-progress">
                  <b>
                    {count}/{item.goal}
                  </b>
                  <progress value={count} max={item.goal} aria-label={item.name + " progress"} />
                </div>
              )}
            </div>
          </>
        ) : (
          <p className="trophy-goal">Earn a badge to add your first piece of gear.</p>
        )}
      </>
    );
  }
  return (
    <div
      className="wardrobe-content"
      style={{ "--gem": trophyColors[item.id].light } as CSSProperties}
    >
      <div className="trophy-hero">
        <TrailStage
          outfit={preview}
          accent={item.id}
          wardrobe={item.slot}
          celebration={celebration}
        />
        <div className="trophy-hero-copy">
          <h2>{item.gear}</h2>
          <p>{item.name}</p>
        </div>
        <span className="trophy-state">{wearing ? "Wearing" : owns ? "Try-on" : "Locked"}</span>
      </div>
      <div className="wardrobe-equipped" aria-label="Current outfit">
        {slots.map((slot) => {
          const id = outfit[slot];
          const equipped = gearCatalog.find((entry) => entry.id === id);
          return (
            <button
              type="button"
              key={slot}
              disabled={!id}
              title={equipped?.gear}
              aria-label={equipped ? "Wearing " + equipped.gear : "Empty " + slot + " slot"}
              onClick={() => {
                setSelected(id);
                setFilter("owned");
              }}
            >
              {id ? <TrailMedal icon={id} /> : <span aria-hidden="true">·</span>}
              {slot === "head" ? "Head" : slot === "chest" ? "Chest" : "Paw"}
            </button>
          );
        })}
        <button
          type="button"
          className="wardrobe-filter"
          onClick={() => {
            setFilter(filter === "all" ? "owned" : "all");
          }}
        >
          {filter === "all" ? `Owned (${String(earned.size)})` : "Show locked"}
        </button>
      </div>
      {gearDetails()}
      {error && <small role="status">{error}</small>}
    </div>
  );
}

function WardrobeViewIcon({ characters }: { characters?: boolean }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {characters ? (
        <path d="M7 9C2 8 3 3 7 5l2 2a11 11 0 0 1 6 0l2-2c4-2 5 3 0 4 1.6 1.3 3 3.1 3 5.3 0 3.7-3.8 5.7-8 5.7s-8-2-8-5.7c0-2.2 1.4-4 3-5.3Zm1.8 3.8h.1m6.2 0h.1m-5 3.6 1.8.8 1.8-.8" />
      ) : (
        <path d="m9 4-5 3-2 5 4 2 2-3v9h8v-9l2 3 4-2-2-5-5-3a3 3 0 0 1-6 0Z" />
      )}
    </svg>
  );
}

export function BadgeShelf({
  initial,
  chooseSpecial,
}: {
  initial?: RewardId | undefined;
  chooseSpecial?: ChooseSpecial | undefined;
}) {
  const [progress, setProgress] = useState<{ value: Progress; facts: AchievementFacts }>();
  const [earned, setEarned] = useState(savedBadges);
  const [pending, setPending] = useState(true);
  const [characters, setCharacters] = useState(false);
  useEffect(() => {
    let active = true;
    void loadProgress()
      .then((value) => {
        if (!active) return;
        const facts = achievementFacts(value.shots);
        setProgress({ value, facts });
        setEarned(earnedBadges(value, facts));
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setPending(false);
      });
    return () => {
      active = false;
    };
  }, []);
  return (
    <section className="trophy-shelf" aria-label="Wardrobe">
      <div className="wardrobe-nav" role="group" aria-label="Wardrobe collection">
        <button
          type="button"
          aria-pressed={!characters}
          onClick={() => {
            if (characters) playProfileCue("tab");
            setCharacters(false);
          }}
        >
          <WardrobeViewIcon />
          Gear
        </button>
        <button
          type="button"
          aria-pressed={characters}
          onClick={() => {
            if (!characters) playProfileCue("tab");
            setCharacters(true);
          }}
        >
          <WardrobeViewIcon characters />
          Special Gophers
        </button>
      </div>
      {pending ? (
        <p role="status">Opening your wardrobe…</p>
      ) : characters ? (
        <SpecialCharacters earned={earned} choose={chooseSpecial} />
      ) : (
        <GearWardrobe initial={initial} earned={earned} progress={progress} />
      )}
    </section>
  );
}
