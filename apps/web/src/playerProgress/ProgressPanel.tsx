/** A field journal from the local shot history. Peer samples never affect personal scores. */
import { FreePointsPrank } from "./FreePointsPrank";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { placeById } from "../places/catalog";
import { paintTriviaGlobe } from "../triviaGlobeProjection";
import type { MeasuredShot } from "./measure";
import { peerCategoryComparisons, peerRatingsChanged } from "./peerRatings";
import { loadProgress } from "./progressSource";
import { shotQuality, type playerProgress } from "./summarize";
import "./progressPanel.css";
type Progress = ReturnType<typeof playerProgress>;
const sections = [
  ["game", "Game"],
  ["distance", "Range"],
  ["type", "Shot type"],
  ["hemisphere", "Hemisphere"],
  ["continent", "Continent"],
] as const;
type Section = (typeof sections)[number][0];
const number = new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 });
const decimal = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });
function distance(meters: number | null): string {
  if (meters === null) return "—";
  return meters < 160.9344
    ? number.format(meters / 0.9144) + " yd"
    : decimal.format(meters / 1609.344) + " mi";
}
function ShotGlobe({ shot }: { shot: MeasuredShot }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (canvas.current)
      paintTriviaGlobe(canvas.current, {
        latitudeDeg: shot.latitudeDeg,
        longitudeDeg: shot.longitudeDeg,
      });
  }, [shot]);
  return (
    <div className="shotbook-globe" aria-hidden="true">
      <i />
      <canvas width={144} height={144} ref={canvas} />
      <span />
    </div>
  );
}
function ShotFeature({ shot }: { shot: MeasuredShot }) {
  const target = placeById(shot.targetId)?.name ?? "Custom target";
  return (
    <article className="shotbook-feature" aria-label="Best shot">
      <ShotGlobe shot={shot} />
      <div className="shotbook-feature-copy">
        <small>
          <span aria-hidden="true">★</span> Best shot
        </small>
        <h2>{target}</h2>
        <div className="shotbook-accuracy">
          <strong>{Math.round(shotQuality(shot))}</strong>
          <span>/ 1000 accuracy</span>
        </div>
        <p>
          {shot.mode === "tunnel" ? "Dig" : "Launch"} · {distance(shot.missMeters)} miss
        </p>
      </div>
    </article>
  );
}
function ShotStats({ progress }: { progress: Progress }) {
  return (
    <div className="shotbook-numbers">
      <span>
        <b>{number.format(progress.all.shots)}</b> shots · {number.format(progress.all.landed)}{" "}
        landed
      </span>
      <span>
        <b>{distance(progress.all.averageMissMeters)}</b> avg miss
      </span>
    </div>
  );
}
function AccuracyTrend({ trend }: { trend?: number | undefined }) {
  if (trend === undefined) return null;
  return (
    <span
      data-down={trend < 0 || undefined}
      title="Average accuracy: last 20 shots vs. previous 20"
    >
      {trend > 0 ? "+" : ""}
      {trend} pts
    </span>
  );
}
function recentTrend(progress: Progress): number | undefined {
  return progress.all.shots >= 40 && progress.recent !== null && progress.previous !== null
    ? Math.round(progress.recent - progress.previous)
    : undefined;
}
function ShotTimeline({
  shots,
  trend,
}: {
  shots: readonly MeasuredShot[];
  trend: number | undefined;
}) {
  const id = useId();
  const recent = shots.slice(0, 24).reverse();
  const width = 330;
  const step = width / Math.max(1, recent.length);
  const points = recent.map(
    (shot, i) => [step * (i + 0.5), 61 - shotQuality(shot) * 0.054] as const,
  );
  const line = points
    .map(([x, y], i) => (i ? "L" : "M") + x.toFixed(1) + " " + y.toFixed(1))
    .join(" ");
  const trail =
    line &&
    line + ` L${(points.at(-1)?.[0] ?? 0).toFixed(1)} 65 L${(points[0]?.[0] ?? 0).toFixed(1)} 65 Z`;
  return (
    <section className="shotbook-timeline" aria-label="Recent shot accuracy">
      <header>
        <div className="shotbook-timeline-title">
          <b>Last {recent.length} shots</b>
          <AccuracyTrend trend={trend} />
        </div>
      </header>
      <svg viewBox="0 0 330 65" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id={id} x2="0" y2="1">
            <stop stopColor="#8decad" stopOpacity=".39" />
            <stop offset="1" stopColor="#8decad" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path className="shotbook-gridline" d="M0 7H330 M0 25H330 M0 43H330 M0 61H330" />
        {line && (
          <>
            <path d={trail} fill={`url(#${id})`} />
            <path className="shotbook-line" d={line} />
          </>
        )}
        {points.map(([x, y]) => (
          <circle key={x} cx={x} cy={y} r={2.3} />
        ))}
      </svg>
    </section>
  );
}

type Score = { rating: number | null; shots: number };
type PeerReadout = { average: number | null; percentile: number | null; sampleSize: number };
function sampleText(count: number): string {
  return count ? `${number.format(count)} sampled players` : "No comparable players sampled";
}
const ordinalRule = new Intl.PluralRules("en", { type: "ordinal" });
const suffixes: Partial<Record<Intl.LDMLPluralRule, string>> = { one: "st", two: "nd", few: "rd" };
function ordinal(value: number): string {
  return number.format(value) + (suffixes[ordinalRule.select(value)] ?? "th");
}
const unavailablePeer = { average: null, percentile: null, sampleSize: 0 } satisfies PeerReadout;
function PeerCells({ peer = unavailablePeer }: { peer?: PeerReadout | undefined }) {
  const { average, percentile, sampleSize } = peer;
  const sample = sampleText(sampleSize);
  return (
    <>
      <span
        role="cell"
        title={sample}
        aria-label={
          average === null
            ? "Not enough peer data"
            : `Peer average ${number.format(average)}; ${sample}`
        }
      >
        {average === null ? "—" : number.format(average)}
      </span>
      <span
        role="cell"
        title={sample}
        aria-label={
          percentile === null
            ? "Percentile unavailable"
            : `About the ${ordinal(percentile)} percentile; ${sample}`
        }
      >
        {percentile === null ? "—" : "≈" + ordinal(percentile)}
      </span>
    </>
  );
}
function RatingMeter({ rating, average }: { rating: number; average: number | null }) {
  return (
    <span className="shotbook-rating-track" aria-hidden="true">
      <i style={{ width: `${(rating / 10).toFixed(1)}%` }} />
      {average !== null && <b style={{ left: `${(average / 10).toFixed(1)}%` }} />}
    </span>
  );
}
function RatingRow({
  label,
  score,
  peer,
  overall = false,
}: {
  label: string;
  score: Score;
  peer?: PeerReadout | undefined;
  overall?: boolean;
}) {
  const rating = score.rating === null ? null : Math.round(score.rating);
  return (
    <div role="row" className="shotbook-rating-row" data-overall={overall || undefined}>
      <div role="rowheader" className="shotbook-rating-label" title={label}>
        <strong>{label}</strong>
        {rating !== null && <RatingMeter rating={rating} average={peer?.average ?? null} />}
      </div>
      <b role="cell" className="rating-you" title={`${number.format(score.shots)} of your shots`}>
        {rating ?? "—"}
      </b>
      <PeerCells peer={peer} />
    </div>
  );
}
function toScores(groups: Progress[Section]): Record<string, Score> {
  return Object.fromEntries(
    Object.entries(groups)
      .sort(([, a], [, b]) => (b.averageQuality ?? 0) - (a.averageQuality ?? 0))
      .map(([label, entry]) => [label, { rating: entry.averageQuality, shots: entry.shots }]),
  );
}

function useComparisons(progress: Progress, section: Section) {
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const refresh = () => {
      setRevision((value) => value + 1);
    };
    window.addEventListener(peerRatingsChanged, refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener(peerRatingsChanged, refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);
  return useMemo(() => {
    const overall = { rating: progress.rating, shots: progress.all.shots };
    const scores = toScores(progress[section]);
    return {
      overall,
      scores,
      overallPeers: peerCategoryComparisons("overall", { Overall: overall }).Overall,
      peers: peerCategoryComparisons(section, scores),
      revision,
    };
  }, [progress, section, revision]);
}

function Breakdown({ progress, solo }: { progress: Progress; solo: boolean }) {
  const [section, setSection] = useState<Section>("game");
  const { overall, scores, overallPeers, peers } = useComparisons(progress, section);
  return (
    <section className="shotbook-breakdown" aria-label="Compare ratings">
      <div className="progress-tabs" role="group" aria-label="Break down by">
        {sections.map(([id, label]) => (
          <button
            key={id}
            type="button"
            className="secondary"
            aria-pressed={section === id}
            onClick={() => {
              setSection(id);
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="shotbook-rating-table" role="table" aria-label="Skill and peer ratings">
        <div role="row" className="shotbook-rating-row shotbook-rating-head">
          <span role="columnheader">Rating</span>
          <span role="columnheader">You</span>
          <span role="columnheader">Peer avg</span>
          <span role="columnheader">Percentile</span>
        </div>
        <RatingRow label="Overall" score={overall} peer={overallPeers} overall />
        <div className="progress-groups" role="rowgroup" key={section} tabIndex={0}>
          {Object.entries(scores).map(([label, score]) => (
            <RatingRow key={label} label={label} score={score} peer={peers[label]} />
          ))}
        </div>
      </div>
      <footer className="shotbook-rating-footer">
        <p className="shotbook-sample">
          {solo
            ? "Peer estimates from saved data. — Not enough data."
            : "Estimates from sampled players. — Not enough data."}
        </p>
        <FreePointsPrank />
      </footer>
    </section>
  );
}
export function ProgressPanel({ solo }: { solo: boolean }) {
  const [progress, setProgress] = useState<Progress>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    void loadProgress()
      .then((value) => {
        if (alive) setProgress(value);
      })
      .catch(() => {
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, []);
  if (failed || !progress)
    return (
      <p role="status">
        {failed ? "Shot history couldn’t be read on this device." : "Reading shot history…"}
      </p>
    );
  if (progress.all.shots === 0)
    return (
      <article className="shotbook-empty">
        <span aria-hidden="true">◎</span>
        <h2>Your Shotbook</h2>
        <p>Your best shot and recent accuracy will show up here after you play.</p>
      </article>
    );
  return (
    <div className="player-progress">
      {progress.all.bestShot && <ShotFeature shot={progress.all.bestShot} />}
      <ShotStats progress={progress} />
      <ShotTimeline shots={progress.shots} trend={recentTrend(progress)} />
      <Breakdown progress={progress} solo={solo} />
    </div>
  );
}
