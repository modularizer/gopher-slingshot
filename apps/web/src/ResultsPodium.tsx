/** Scoreboard text remains available even in reduced motion or without WebGL. */
import { lazy, Suspense, useEffect, useState } from "react";
import type { RobinHoodRaid } from "./robinHoodRaid";
import type { PodiumEntrant } from "./gopher/PodiumScene";
import { podiumAndViewer, podiumOrder } from "./podiumResults";
import "./gameResults.css";
import { allowFullList } from "./matchAudience";
import { ProfileScore, useScoreProfile } from "./playerProgress/profileScore";
import { StandingsDialog } from "./StandingsDialog";

const PodiumScene = lazy(() => import("./gopher/PodiumScene"));

interface PodiumProps {
  before: readonly PodiumEntrant[];
  after: readonly PodiumEntrant[];
  localId?: string | undefined;
  hideRows?: boolean;
  compactStandings?: boolean;
  /** When given, standings rows become buttons that pick a player. */
  onSelect?: ((id: string) => void) | undefined;
  selectedId?: string | undefined;
  onSettled?: (() => void) | undefined;
  robinHood?: RobinHoodRaid | undefined;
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
  id,
  place,
  name,
  score,
  color,
  onSelect,
  selected,
  viewer,
}: {
  id: string;
  place: number;
  name: string;
  score: number;
  color: string | undefined;
  onSelect: (() => void) | undefined;
  selected: boolean;
  viewer: boolean;
}): React.JSX.Element {
  const profile = useScoreProfile(id);
  const identity = (
    <>
      <span className="podium-rank" data-place={place} aria-label={`Place ${place.toString()}`}>
        {place}
      </span>
      <strong style={{ color }}>
        {name}
        {viewer && <small className="final-podium-you"> You</small>}
      </strong>
    </>
  );
  const points = `${score.toLocaleString()} points`;
  const scoreValue = (
    <ProfileScore id={id} name={name} label={points} className="podium-score">
      {score.toLocaleString()} <small>pts</small>
    </ProfileScore>
  );
  if (!onSelect)
    return (
      <>
        {identity}
        {scoreValue}
      </>
    );
  if (profile)
    return (
      <div className="podium-split-row">
        <button
          type="button"
          className="podium-row-button"
          aria-pressed={selected}
          aria-label={`Show ${name}’s shots, place ${String(place)}`}
          onClick={onSelect}
        >
          {identity}
        </button>
        {scoreValue}
      </div>
    );
  return (
    <button
      type="button"
      className="podium-row-button"
      aria-pressed={selected}
      aria-label={`Show ${name}’s shots, place ${place.toString()}, ${score.toLocaleString()} points`}
      onClick={onSelect}
    >
      {identity}
      {scoreValue}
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
          robinHood={props.robinHood}
        />
      </Suspense>
      {!props.hideRows && <PodiumStandings {...props} />}
    </div>
  );
}

function StandingsRows({
  entries,
  localId,
  selectedId,
  onSelect,
}: Pick<PodiumProps, "localId" | "selectedId" | "onSelect"> & {
  entries: readonly PodiumEntrant[];
}): React.JSX.Element {
  return (
    <ol className="podium-rows" aria-label="Player standings">
      {entries.map(({ id, name, place, score, color }) => (
        <li key={id} data-you={id === localId} data-selected={id === selectedId}>
          <PodiumRow
            id={id}
            name={name}
            place={place}
            score={score}
            color={color}
            selected={id === selectedId}
            viewer={Boolean(onSelect && id === localId)}
            onSelect={
              onSelect &&
              (() => {
                onSelect(id);
              })
            }
          />
        </li>
      ))}
    </ol>
  );
}

function PodiumStandings(props: PodiumProps): React.JSX.Element {
  const full = allowFullList(props.after.length);
  if (!props.compactStandings && full) return <StandingsRows {...props} entries={props.after} />;
  const visible = podiumAndViewer(props.after, props.localId);
  return (
    <div className="compact-podium-rows">
      <StandingsRows {...props} entries={visible} />
      {visible.length < props.after.length && full && (
        <StandingsDialog
          count={props.after.length}
          buttonClass="final-all-standings"
          dialogClass="final-standings-dialog"
          label={"All standings · " + props.after.length.toLocaleString()}
        >
          {(close) => (
            <StandingsRows
              {...props}
              entries={props.after}
              onSelect={
                props.onSelect &&
                ((id) => {
                  close();
                  props.onSelect?.(id);
                })
              }
            />
          )}
        </StandingsDialog>
      )}
      {!full && (
        <span className="standings-count-note">{props.after.length.toLocaleString()} players</span>
      )}
    </div>
  );
}
