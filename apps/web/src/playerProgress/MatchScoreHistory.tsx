/** Plot every comparable saved game and the current official score in chronological order. */
import type { MatchComparison } from "./matchComparison";

const points = new Intl.NumberFormat();
const shortDate = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" });
const left = 59;
const right = 318;
const upper = 10;
const floor = 96;

export function MatchScoreHistory({ comparison }: { comparison: MatchComparison }) {
  const { history, current } = comparison;
  const first = history[0];
  if (!first) return null;
  const games = history.map(({ key, at, score }) => ({ key, score, label: shortDate.format(at) }));
  games.push({ key: "", score: current, label: "This game" });
  const top = games.reduce((maximum, { score }) => Math.max(maximum, score), 1);
  const samples = games.map((game, index) => ({
    ...game,
    x: left + (right - left) * (index / history.length),
    y: floor - (floor - upper) * (game.score / top),
  }));
  const path = samples.map(({ x, y }) => `${x.toFixed(2)},${y.toFixed(2)}`).join(" ");
  return (
    <section className="match-progress-history" aria-label="Game scores, oldest to newest">
      <h3>Score history</h3>
      <svg
        className="match-progress-chart"
        viewBox="0 0 324 113"
        focusable="false"
        aria-hidden="true"
      >
        {[upper, (upper + floor) / 2, floor].map((y) => (
          <line key={y} x1={left} x2={right} y1={y} y2={y} />
        ))}
        <text x={left - 6} y={upper + 3} textAnchor="end">
          {points.format(top)}
        </text>
        <text x={left - 6} y={floor + 3} textAnchor="end">
          0
        </text>
        <text x={left} y={floor + 15}>
          {shortDate.format(first.at)}
        </text>
        <text x={right} y={floor + 15} textAnchor="end">
          This game
        </text>
        <polyline points={path} />
        {samples.map(({ key, x, y, score, label }) => (
          <circle key={key} cx={x} cy={y} r={key ? 1.6 : 3.5}>
            <title>
              {label}: {points.format(score)} points
            </title>
          </circle>
        ))}
      </svg>
      <ol className="match-progress-chart-values" aria-label="Every score in the graph">
        {games.map(({ key, score, label }) => (
          <li key={key}>
            {label}: {points.format(score)} points
          </li>
        ))}
      </ol>
    </section>
  );
}
