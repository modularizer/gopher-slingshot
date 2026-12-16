/** Compact avatar, rating and accuracy summary for the unified Goals tab. */
import { useId } from "react";
import { equippedOutfit } from "./rewards";
import { establishedShots, shotQuality, type playerProgress } from "./summarize";
import { TrailMedal } from "./TrailMedal";
import { TrailStage } from "./TrailStage";

type Progress = ReturnType<typeof playerProgress>;

const ranks = [
  { name: "Scout", at: 0 },
  { name: "Pathfinder", at: 500 },
  { name: "Wayfinder", at: 750 },
  { name: "Ace", at: 900 },
] as const;

function trailRank(progress: Progress): { name: string; next?: string } {
  const shots = progress.all.shots;
  if (shots < establishedShots)
    return { name: "Rookie", next: String(establishedShots - shots) + " to establish" };
  const score = progress.rating ?? 0;
  const current = [...ranks].reverse().find(({ at }) => score >= at) ?? ranks[0];
  const next = ranks.find(({ at }) => score < at);
  return next
    ? { name: current.name, next: String(next.at - score) + " pts to " + next.name }
    : { name: current.name };
}

export function GoalProgressCard({ progress }: { progress: Progress }) {
  const equipped = equippedOutfit();
  const rank = trailRank(progress);
  return (
    <div className="trail-hero goal-progress-card">
      <TrailStage outfit={equipped} portrait />
      <div className="trail-hero-copy">
        <TrailMedal icon="compass" className="trail-hero-medal" />
        <div className="trail-kicker">Skill rating</div>
        <b className="trail-score">{progress.rating ?? "—"}</b>
        <span className="trail-hero-title">{rank.name}</span>
        <span className="trail-shot-count">{progress.all.shots.toLocaleString()} shots</span>
        {rank.next && <span className="trail-rank-next">{rank.next}</span>}
      </div>
    </div>
  );
}

export function GoalAccuracyTrend({ progress }: { progress: Progress }) {
  const gradient = useId();
  const recent = progress.shots.slice(0, 32).reverse().map(shotQuality);
  if (recent.length < 3) return null;
  const points = recent.map((_, i) => {
    const batch = recent.slice(Math.max(0, i - 4), i + 1);
    return batch.reduce((n, score) => n + score, 0) / batch.length;
  });
  const low = Math.max(0, Math.min(...points) - 35);
  const high = Math.max(low + 160, Math.max(...points) + 35);
  const curve = points.map((n, i): [number, number] => [
    4 + (124 * i) / (points.length - 1),
    45 - (40 * (n - low)) / (high - low),
  ]);
  const line = curve.map(([x, y]) => x.toFixed(1) + "," + y.toFixed(1)).join(" ");
  const diff =
    progress.all.shots >= 40 && progress.recent !== null && progress.previous !== null
      ? Math.round(progress.recent - progress.previous)
      : null;
  return (
    <div className="trail-trend">
      <span>
        <b>
          {diff === null ? "Recent accuracy" : (diff > 0 ? "+" : "") + String(diff) + " points"}
        </b>
        <small>{diff === null ? "Your latest flight line" : "Last 20 shots vs. prior 20"}</small>
      </span>
      <svg
        role="img"
        aria-label="Rolling accuracy over recent shots"
        viewBox="0 0 135 54"
        width="134"
        height="54"
      >
        <defs>
          <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
            <stop stopColor="#77e6e6" stopOpacity=".44" />
            <stop offset="1" stopColor="#77e6e6" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d="M4 18h124M4 34h124M4 50h124" fill="none" stroke="#7094c7" opacity=".23" />
        <polygon points={"4,51 " + line + " 128,51"} fill={"url(#" + gradient + ")"} />
        <polyline
          points={line}
          fill="none"
          stroke="#9df8e4"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx={128} cy={curve.at(-1)?.[1] ?? 45} r={3.3} fill="#ffdf94" />
      </svg>
    </div>
  );
}
