/** Read-only results recap, with shot details reconstructed independently of shared scores. */
import { useMemo, useState } from "react";
import { recapReport, type RecapReport, type RecapRow } from "./recapReport";
import type { Recap } from "./recapLink";
import { shotKindSummary } from "./shotKindSummary";
import "./recap.css";

const points = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

function distance(meters: number | null): string {
  if (meters === null) return "—";
  return meters >= 1000 ? `${(meters / 1000).toFixed(1)} km` : `${Math.round(meters).toString()} m`;
}

function dayLabel(date: string): string {
  return new Date(date + "T00:00:00Z").toLocaleDateString(undefined, {
    dateStyle: "long",
    timeZone: "UTC",
  });
}

function placeLabel(place: RecapRow["target"]): string {
  return place ? `${place.name}${place.locale ? `, ${place.locale}` : ""}` : "Unknown place";
}

function Row({ row }: { row: RecapRow }): React.JSX.Element {
  const { outcome } = row;
  return (
    <tr>
      <th scope="row">{row.round}</th>
      <td>
        {placeLabel(row.target)}
        <small className="muted"> from {row.origin?.name ?? "unknown"}</small>
      </td>
      <td>{row.launcherName ?? "No shot"}</td>
      <td>{outcome ? outcome.status : "Turn passed"}</td>
      <td>{outcome ? distance(outcome.missMeters) : "—"}</td>
      <td className="recap-score">
        {points.format(row.score)}
        {!!outcome?.longRouteBonus && (
          <small className="muted"> +{points.format(outcome.longRouteBonus)} long-way bonus</small>
        )}
      </td>
    </tr>
  );
}

function Heading({ recap, report }: { recap: Recap; report: RecapReport }): React.JSX.Element {
  if (recap.daily && report.daily === "verified") {
    return (
      <>
        <p className="match-results-kicker">Daily challenge {recap.daily.number}</p>
        <h1>{dayLabel(recap.daily.date)}</h1>
      </>
    );
  }
  return (
    <>
      <p className="match-results-kicker">Shared game</p>
      <h1>{recap.shots.length} rounds</h1>
    </>
  );
}

function Notices({ recap, report }: { recap: Recap; report: RecapReport }): React.JSX.Element {
  return (
    <>
      {recap.daily && report.daily === "mismatch" && (
        <p role="status" className="recap-notice">
          This link says it is a daily challenge, but its rounds are not that day’s course, so it is
          shown as an ordinary game.
        </p>
      )}
      {report.placesChanged && (
        <p role="status" className="recap-notice">
          Some places have moved since this link was made.{" "}
          {report.scoreSource === "shared"
            ? "The shot details may differ from the original."
            : "The recomputed scores may differ from the original."}
        </p>
      )}
    </>
  );
}

/** Where "Play this daily" goes, and the one-line summary to paste: only a verified daily has either. */
function shareText(recap: Recap, report: RecapReport): { course?: string; summary: string } {
  const total = points.format(report.total);
  const kinds = shotKindSummary(recap.shots);
  if (!recap.daily || report.daily !== "verified") {
    return {
      summary: `Gopher Slingshot: ${total} points over ${recap.shots.length.toString()} rounds (${kinds})`,
    };
  }
  const { date, number } = recap.daily;
  return {
    course: `${import.meta.env.BASE_URL}daily-${number.toString()}?date=${date}`,
    summary: `Gopher Slingshot daily ${number.toString()}, ${dayLabel(date)}: ${total} points (${kinds})`,
  };
}

function Actions({ recap, report }: { recap: Recap; report: RecapReport }): React.JSX.Element {
  const [copied, setCopied] = useState("");
  const { course, summary } = shareText(recap, report);
  async function copy(what: string, text: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(what);
    } catch {
      setCopied("failed");
    }
  }
  return (
    <div className="match-results-actions">
      {course && (
        <a className="link-button" href={course}>
          Play this daily
        </a>
      )}
      <a className="link-button secondary" href={import.meta.env.BASE_URL}>
        Play your own game
      </a>
      <button
        type="button"
        className="secondary"
        onClick={() => void copy("link", window.location.href)}
      >
        Copy link
      </button>
      <button
        type="button"
        className="secondary"
        onClick={() => void copy("summary", `${summary}\n${window.location.href}`)}
      >
        Copy summary
      </button>
      <span role="status" className="muted">
        {copied === "failed"
          ? "Copy this page’s address from the address bar."
          : copied && "Copied."}
      </span>
    </div>
  );
}

export default function RecapPage({ recap }: { recap: Recap }): React.JSX.Element {
  const report = useMemo(() => recapReport(recap), [recap]);
  return (
    <main>
      <section className="panel recap" aria-label="Results recap">
        <Heading recap={recap} report={report} />
        <p className="recap-total">
          <strong>{recap.name}</strong> scored <strong>{points.format(report.total)}</strong>
          {report.scoreSource === "recomputed" && report.rawTotal !== report.total && (
            <small className="muted">
              {" "}
              ({points.format(report.rawTotal)} without {recap.tolerance.toString()}° aim help)
            </small>
          )}
        </p>
        <p className="shot-kind-summary muted">{shotKindSummary(recap.shots)}</p>
        <Notices recap={recap} report={report} />
        <div className="recap-scroll">
          <table className="recap-table">
            <caption className="muted">
              {report.scoreSource === "shared"
                ? "Scores are from the shared link and aren’t independently verified."
                : "Scores are recomputed here from each round’s launcher and aim."}
            </caption>
            <thead>
              <tr>
                <th scope="col">Round</th>
                <th scope="col">Target</th>
                <th scope="col">Launcher</th>
                <th scope="col">Result</th>
                <th scope="col">Missed by</th>
                <th scope="col">Score</th>
              </tr>
            </thead>
            <tbody>
              {report.rows.map((row) => (
                <Row key={row.round} row={row} />
              ))}
            </tbody>
          </table>
        </div>
        <Actions recap={recap} report={report} />
      </section>
    </main>
  );
}
