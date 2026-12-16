/** Meet the randomly assigned character before jumping into the one-shot round. */
import { lazy, Suspense, useMemo, useState } from "react";
import { costumes, standardCostumes } from "../gopher/costumes";
import { challengeWardrobe } from "./challengeCharacters";
import { PersonalChallengeStart } from "./PersonalChallengeStart";
import { challengeSender, type ShotChallenge } from "./shotChallenge";
import { resolveOrigin } from "../launchOrigins";
import type { Place } from "../locations";

const CharacterPreview = lazy(() => import("./ChallengeCharacterPreview"));
const Turntable = lazy(() => import("../gopher/CharacterTurntable"));

export function ChallengeIntro({
  challenge,
  origin,
  target,
  costume,
  choose,
  start,
}: {
  challenge: ShotChallenge;
  origin: Place;
  target: Place;
  costume: string;
  choose: (id: string) => void;
  start: (place: Place) => void;
}): React.JSX.Element {
  const [open, setOpen] = useState(false);
  const wardrobe = useMemo(() => challengeWardrobe(challenge), [challenge]);
  const character = costumes.find(({ id }) => id === costume) ?? standardCostumes[0];
  return (
    <main className="panel challenge-start">
      <p className="challenge-eyebrow">{challengeSender(challenge).name}’s challenge</p>
      <div className="challenge-character">
        <div className="challenge-character-stage">
          {!open && (
            <Suspense fallback={<p role="status">Loading your 3D gopher…</p>}>
              <CharacterPreview costume={character.id} />
            </Suspense>
          )}
        </div>
        <div className="challenge-character-heading">
          <h1>You’re {character.name}</h1>
          <button
            type="button"
            className="secondary"
            aria-haspopup="dialog"
            onClick={() => {
              setOpen(true);
            }}
          >
            Choose another character
          </button>
        </div>
      </div>
      <p className="challenge-intro-goal">{introGoal(challenge, target)}</p>
      <ChallengeStartActions challenge={challenge} origin={origin} start={start} />
      {open && (
        <Suspense fallback={<p role="status">Opening the wardrobe…</p>}>
          <Turntable
            value={costume}
            occupied={wardrobe.occupied}
            onChoose={(id) => {
              if (wardrobe.allowed.some((character) => character.id === id)) choose(id);
              setOpen(false);
            }}
            onClose={() => {
              setOpen(false);
            }}
          />
        </Suspense>
      )}
    </main>
  );
}

function introGoal(challenge: ShotChallenge, target: Place): string {
  if (!challenge.game) return challenge.trivia?.question ?? `One shot at ${target.name}`;
  const count = challenge.game.rounds.length;
  return `${count.toString()} ${count === 1 ? "round" : "rounds"} · Same course, your turn`;
}

function ChallengeStartActions({
  challenge,
  origin,
  start,
}: {
  challenge: ShotChallenge;
  origin: Place;
  start: (place: Place) => void;
}): React.JSX.Element {
  const personalRound = challenge.game?.rounds.find((round) => round.originMode === "personal");
  if (challenge.originMode === "personal" || personalRound)
    return (
      <PersonalChallengeStart
        fallback={(personalRound && resolveOrigin(personalRound.originId)) ?? origin}
        start={start}
      />
    );
  return (
    <div className="challenge-start-actions">
      <p>From {origin.name}</p>
      <button
        type="button"
        onClick={() => {
          start(origin);
        }}
      >
        {challenge.game ? "Play challenge" : "Aim your shot"}
      </button>
    </div>
  );
}
