/** Scoreboard text remains available even in reduced motion or without WebGL. */
import { lazy, Suspense, useEffect, useState } from "react";
import type { PodiumEntrant } from "./gopher/PodiumScene";
import { podiumOrder } from "./podiumResults";
import "./gameResults.css";

const PodiumScene = lazy(() => import("./gopher/PodiumScene"));

interface PodiumProps {
  before: readonly PodiumEntrant[];
  after: readonly PodiumEntrant[];
  localId?: string | undefined;
  hideRows?: boolean;
  /** When given, standings rows become buttons that pick a player. */
  onSelect?: ((id: string) => void) | undefined;
  selectedId?: string | undefined;
  onSettled?: (() => void) | undefined;
  pillowFight?: boolean | undefined;
}

function usePodiumChange({ before, after }: PodiumProps) {
  const leaders = after.slice(0, 3);
  const order = podiumOrder(leaders);
  const [snapshot, setSnapshot] = useState(() => ({
    before: before.slice(0, 3),
    after: leaders,
    order,
  }));
  if (snapshot.order !== order) {
    const next = { before: snapshot.after, after: leaders, order };
    setSnapshot(next);
    return next;
  }
  return snapshot;
}

function PodiumRow({
  place,
  name,
  score,
  color,
  onSelect,
  selected,
  viewer,
}: {
  place: number;
  name: string;
  score: number;
  color: string | undefined;
  onSelect: (() => void) | undefined;
  selected: boolean;
  viewer: boolean;
}): React.JSX.Element {
  const content = (
    <>
      <span className="podium-rank" data-place={place} aria-label={`Place ${place.toString()}`}>
        {place}
      </span>
      <strong style={{ color }}>
        {name}
        {viewer && <small className="final-podium-you"> You</small>}
      </strong>
      <span className="podium-score">
        {score.toLocaleString()} <small>pts</small>
      </span>
    </>
  );
  if (!onSelect) return content;
  return (
    <button
      type="button"
      className="podium-row-button"
      aria-pressed={selected}
      aria-label={`Show ${name}’s shots`}
      onClick={onSelect}
    >
      {content}
    </button>
  );
}

export function ResultsPodium(props: PodiumProps): React.JSX.Element | null {
  const motion = usePodiumChange(props);
  const hasPodium = props.after.length > 0;
  const { onSettled } = props;
  useEffect(() => {
    if (!hasPodium) onSettled?.();
  }, [hasPodium, onSettled]);
  if (!hasPodium) return null;
  return (
    <div className="results-podium">
      <Suspense fallback={<div className="results-podium-loading" aria-hidden="true" />}>
        <PodiumScene
          key={motion.order}
          before={motion.before}
          after={motion.after}
          onSettled={onSettled}
          pillowFight={props.pillowFight}
        />
      </Suspense>
      {!props.hideRows && (
        <ol className="podium-rows" aria-label="Player standings">
          {props.after.map(({ id, name, place, score, color }) => (
            <li key={id} data-you={id === props.localId} data-selected={id === props.selectedId}>
              <PodiumRow
                place={place}
                name={name}
                score={score}
                color={color}
                onSelect={props.onSelect && (() => props.onSelect?.(id))}
                selected={id === props.selectedId}
                viewer={Boolean(props.onSelect && id === props.localId)}
              />
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
