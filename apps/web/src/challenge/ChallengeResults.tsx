/** Show the shared benchmark and the challenger score without turning it into a live room. */
import { lazy, Suspense, useMemo, useState } from "react";
import type { PhysicalResult } from "@gopher/engine";
import { ChallengeShare } from "./ChallengeShare";
import { maxChallengeScores, shareChallengeName, type ChallengeScore } from "./challengeScores";
import { storedRoomName } from "../roomName";
import { RoomNavigationLink } from "../roomNavigation";
import type { LaunchPresentation } from "../gopher/launchPresentation";
import type { Place } from "../locations";
import type { ShotOutcome } from "../shotScoring";
import { replayExportSupported } from "../replayExport/recordReplayCanvas";
import { showReplayExport } from "../replayExport/replayExportPort";
import { challengeSender, personalChallengeOrigin, type ShotChallenge } from "./shotChallenge";

const ChallengeGlobe = lazy(() => import("./ChallengeGlobe"));

export function ChallengeResults({
  challenge,
  base,
  score,
  result,
  target,
  origin,
  film,
  costume,
}: {
  challenge: ShotChallenge;
  base: string;
  score: ShotOutcome;
  result: PhysicalResult;
  target: Place;
  origin: Place;
  film: LaunchPresentation;
  costume: string;
}): React.JSX.Element {
  const plot = useChallengePlot(0, origin, target, result, score.score);
  const sender = challengeSender(challenge);
  const lead = score.score - sender.score;
  const verdict =
    lead === 0
      ? "It’s a tie!"
      : lead > 0
        ? "You beat the shared shot!"
        : `${sender.name} keeps the lead`;
  return (
    <main className="panel challenge-results">
      <header>
        <p className="challenge-eyebrow">One-shot challenge · {target.name}</p>
        <h1>{verdict}</h1>
      </header>
      <div className="challenge-scoreboard" aria-label="Score comparison">
        <div>
          <strong>{score.score.toLocaleString()}</strong>
          <span>You</span>
        </div>
        <div>
          <strong>{sender.score.toLocaleString()}</strong>
          <span>{sender.name}</span>
        </div>
      </div>
      {lead !== 0 && (
        <p>
          {Math.abs(lead).toLocaleString()} points {lead > 0 ? "ahead" : "behind"}.
        </p>
      )}
      {challenge.substituted && (
        <p className="muted">
          You played from public locations to keep the original shot’s location private.
        </p>
      )}
      {challenge.originMode === "personal" && (
        <p className="muted">
          {personalChallengeOrigin(origin.id)
            ? "Players shoot from their own locations."
            : "You used the public starting point."}
        </p>
      )}
      <KnownChallengeScores challenge={challenge} />
      <Suspense fallback={null}>
        <ChallengeGlobe shot={plot} />
      </Suspense>
      <div className="challenge-result-actions">
        <RoomNavigationLink className="primary-link" href={base + "cities/world"}>
          Go to the lobby
        </RoomNavigationLink>
        <ShareChallengeResult
          challenge={challenge}
          score={score.score}
          preset={challenge.originMode === "personal" && !personalChallengeOrigin(origin.id)}
          costume={costume}
        />
        {replayExportSupported() && (
          <button
            type="button"
            className="secondary"
            onClick={() => {
              showReplayExport({ shot: film, origin: origin.point, costume, round: 1 });
            }}
          >
            Download video
          </button>
        )}
      </div>
    </main>
  );
}

function useChallengePlot(
  index: number,
  origin: Place,
  target: Place,
  result: PhysicalResult,
  score: number,
) {
  return useMemo(
    () => ({
      round: index + 1,
      origin: origin.point,
      originName: origin.name,
      target: target.point,
      targetName: target.name,
      landing: result.landing,
      trajectory: result.trajectory,
      score,
      mode: result.mode,
      local: true,
    }),
    [index, origin, target, result, score],
  );
}

/** Review this shot before moving to the next round or the final comparison. */
export function ChallengeRoundResult({
  index,
  rounds,
  origin,
  target,
  result,
  score,
  onNext,
}: {
  index: number;
  rounds: number;
  origin: Place;
  target: Place;
  result: PhysicalResult;
  score: ShotOutcome;
  onNext: (score: number) => void;
}): React.JSX.Element {
  const plot = useChallengePlot(index, origin, target, result, score.score);
  return (
    <main className="panel challenge-results">
      <header>
        <p className="challenge-eyebrow">
          Round {index + 1} of {rounds}
        </p>
        <h1>{target.name}</h1>
      </header>
      <p className="recap-total">
        <strong>{score.score.toLocaleString()}</strong> points
      </p>
      <Suspense fallback={null}>
        <ChallengeGlobe shot={plot} />
      </Suspense>
      <button
        type="button"
        onClick={() => {
          onNext(score.score);
        }}
      >
        {index + 1 === rounds ? "Final results" : "Next round"}
      </button>
    </main>
  );
}

function KnownChallengeScores({
  challenge,
}: {
  challenge: ShotChallenge;
}): React.JSX.Element | null {
  if (!challenge.previous?.length) return null;
  const original = { name: challenge.name, score: challenge.score };
  const all = [original, ...challenge.previous];
  const ordered = all
    .map((entry, index) => ({ entry, index }))
    .sort((a, b) => b.entry.score - a.entry.score || a.index - b.index);
  return (
    <section className="challenge-known" aria-label="Shared scores">
      <h2>Shared scores</h2>
      <ol>
        {ordered.map(({ entry, index }) => (
          <li key={index}>
            <span>
              {entry.name}
              {scoreNote(entry, index)}
            </span>
            <strong>{entry.score.toLocaleString()}</strong>
          </li>
        ))}
      </ol>
    </section>
  );
}

function scoreNote(entry: ChallengeScore, index: number): React.JSX.Element | null {
  if (index === 0) return <small> · Original</small>;
  return entry.preset ? <small> · Public start</small> : null;
}

function ShareChallengeResult({
  challenge,
  score,
  preset,
  costume,
}: {
  challenge: ShotChallenge;
  score: number;
  preset: boolean;
  costume: string;
}): React.JSX.Element {
  const [saved] = useState(storedRoomName);
  const [name, setName] = useState(saved);
  const previous = challenge.previous ?? [];
  if (previous.length + 1 >= maxChallengeScores)
    return <p role="status">This link is full. No previous scores were removed.</p>;
  const added = {
    name: shareChallengeName(name),
    score,
    costume,
    ...(preset && { preset: true }),
  };
  return (
    <div className="challenge-share-result">
      {!saved && (
        <label>
          Name on your shared result
          <input
            value={name}
            maxLength={32}
            placeholder="A gopher"
            onChange={(event) => {
              setName(event.target.value);
            }}
          />
        </label>
      )}
      <ChallengeShare
        challenge={{ ...challenge, previous: [...previous, added] }}
        label="Share result"
      />
    </div>
  );
}

/** Show a final comparison only after every round, then forward the same course with the new total. */
export function GameChallengeResults({
  challenge,
  base,
  scores,
  costume,
  preset,
}: {
  challenge: ShotChallenge;
  base: string;
  scores: readonly number[];
  costume: string;
  preset: boolean;
}): React.JSX.Element {
  const total = scores.reduce((sum, score) => sum + score, 0);
  const sender = challengeSender(challenge);
  const lead = total - sender.score;
  return (
    <main className="panel challenge-results">
      <header>
        <p className="challenge-eyebrow">
          Game challenge · {scores.length} {scores.length === 1 ? "round" : "rounds"}
        </p>
        <h1>
          {lead === 0
            ? "It’s a tie!"
            : lead > 0
              ? "You beat the shared score!"
              : `${sender.name} keeps the lead`}
        </h1>
      </header>
      <div className="challenge-scoreboard" aria-label="Score comparison">
        <div>
          <strong>{total.toLocaleString()}</strong>
          <span>You</span>
        </div>
        <div>
          <strong>{sender.score.toLocaleString()}</strong>
          <span>{sender.name}</span>
        </div>
      </div>
      {lead !== 0 && (
        <p>
          {Math.abs(lead).toLocaleString()} points {lead > 0 ? "ahead" : "behind"}.
        </p>
      )}
      {preset && <p className="muted">You used a public start for a location-based round.</p>}
      <KnownChallengeScores challenge={challenge} />
      <section className="challenge-known" aria-label="Your rounds">
        <h2>Your rounds</h2>
        <ol>
          {scores.map((score, index) => (
            <li key={index}>
              <span>Round {index + 1}</span>
              <strong>{score.toLocaleString()}</strong>
            </li>
          ))}
        </ol>
      </section>
      <div className="challenge-result-actions">
        <RoomNavigationLink className="primary-link" href={base + "cities/world"}>
          Go to the lobby
        </RoomNavigationLink>
        <ShareChallengeResult
          challenge={challenge}
          score={total}
          preset={preset}
          costume={costume}
        />
      </div>
    </main>
  );
}
