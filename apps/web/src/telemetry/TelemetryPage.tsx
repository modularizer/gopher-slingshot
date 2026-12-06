/** Show anonymous, live game totals without retaining individual reports. */
import { useEffect, useRef, useState } from "react";
import {
  costumeCounters,
  roundCounter,
  roundNumbers,
  telemetryGroups,
  type TelemetryKey,
} from "./telemetryEvents";
import { listenTelemetry } from "./telemetryTransport";
import { addTelemetryCount, emptyTelemetryTotals, type TelemetryTotals } from "./telemetryTotals";
import { saveCollectorTotals, savedCollectorTotals } from "./telemetryLocal";
import "./telemetryPage.css";

type Entry = { key: TelemetryKey; label: string };
const entries = telemetryGroups.flatMap((group) => group.entries);
const screens = entries
  .filter(({ key }) => key.startsWith("screen."))
  .map((entry) => ({
    ...entry,
    exit: entries.find(({ key }) => key === "exit." + entry.key.slice("screen.".length))?.key,
  }));
const categories = telemetryGroups
  .filter(({ title }) => title !== "Round progress" && title !== "Character choices")
  .map(({ title, entries }) => ({
    title,
    entries: entries.filter(({ key }) => !key.startsWith("screen.") && !key.startsWith("exit.")),
  }))
  .filter(({ entries }) => entries.length > 0);

function useCollector() {
  const [totals, setTotals] = useState(savedCollectorTotals);
  const [connected, setConnected] = useState(false);
  const latest = useRef(totals);
  useEffect(() => {
    let controller: AbortController | undefined;
    let dirty = false;
    function wire(): void {
      setConnected(false);
      controller = new AbortController();
      const signal = controller.signal;
      listenTelemetry(
        signal,
        (key) => {
          if (signal.aborted) return;
          latest.current = addTelemetryCount(latest.current, key);
          dirty = true;
        },
        (online) => {
          if (!signal.aborted) setConnected(online);
        },
      );
    }
    function sync(): void {
      if (!dirty) return;
      dirty = false;
      saveCollectorTotals(latest.current);
      setTotals(latest.current);
    }
    function stop(): void {
      controller?.abort();
      if (dirty) saveCollectorTotals(latest.current);
    }
    function resume(event: PageTransitionEvent): void {
      if (event.persisted) wire();
    }
    wire();
    const tick = window.setInterval(sync, 700);
    window.addEventListener("pagehide", stop);
    window.addEventListener("pageshow", resume);
    return () => {
      window.clearInterval(tick);
      window.removeEventListener("pagehide", stop);
      window.removeEventListener("pageshow", resume);
      stop();
    };
  }, []);
  function reset(): void {
    if (!window.confirm("Clear only this browser’s telemetry totals?")) return;
    latest.current = emptyTelemetryTotals();
    saveCollectorTotals(latest.current);
    setTotals(latest.current);
  }
  return { totals, connected, reset };
}

function PageSteps({ totals }: { totals: TelemetryTotals }): React.JSX.Element {
  return (
    <section className="telemetry-panel" aria-labelledby="telemetry-steps">
      <h2 id="telemetry-steps">Page steps</h2>
      <table className="telemetry-steps">
        <thead>
          <tr>
            <th scope="col">Screen</th>
            <th scope="col">Opened</th>
            <th scope="col">Exit signal</th>
          </tr>
        </thead>
        <tbody>
          {screens.map(({ key, label, exit }) => (
            <tr key={key}>
              <th scope="row">{label}</th>
              <td>{(totals[key] ?? 0).toLocaleString()}</td>
              <td>{exit ? (totals[exit] ?? 0).toLocaleString() : "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function CounterPanel({
  title,
  entries,
  totals,
}: {
  title: string;
  entries: readonly Entry[];
  totals: TelemetryTotals;
}): React.JSX.Element {
  return (
    <section className="telemetry-panel" aria-label={title}>
      <h2>{title}</h2>
      <dl className="telemetry-counts">
        {entries.map(({ key, label }) => (
          <div key={key}>
            <dt>{label}</dt>
            <dd>{(totals[key] ?? 0).toLocaleString()}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function RoundProgress({ totals }: { totals: TelemetryTotals }): React.JSX.Element {
  const actions = [
    ["reached", "Reached"],
    ["fired", "Fired"],
    ["completed", "Scored"],
    ["exit", "Exited*"],
  ] as const;
  const number = (round: number, action: (typeof actions)[number][0]): number => {
    const key = roundCounter(round, action);
    return key ? (totals[key] ?? 0) : 0;
  };
  const last = Math.max(
    5,
    ...roundNumbers.filter((round) => actions.some(([action]) => number(round, action) > 0)),
  );
  return (
    <section className="telemetry-panel" aria-labelledby="telemetry-rounds">
      <h2 id="telemetry-rounds">Round progress</h2>
      <table className="telemetry-steps">
        <thead>
          <tr>
            <th scope="col">Round</th>
            {actions.map(([action, label]) => (
              <th key={action} scope="col">
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {roundNumbers
            .filter((round) => round <= last)
            .map((round) => (
              <tr key={round}>
                <th scope="row">{round}</th>
                {actions.map(([action]) => (
                  <td key={action}>{number(round, action).toLocaleString()}</td>
                ))}
              </tr>
            ))}
        </tbody>
      </table>
      <p className="telemetry-caption">*Exit signals are incomplete and may include reloads.</p>
    </section>
  );
}

function CharacterChoices({ totals }: { totals: TelemetryTotals }): React.JSX.Element {
  const ranked = costumeCounters
    .filter(({ key }) => (totals[key] ?? 0) > 0)
    .sort((a, b) => (totals[b.key] ?? 0) - (totals[a.key] ?? 0) || a.label.localeCompare(b.label));
  if (!ranked.length)
    return (
      <section className="telemetry-panel">
        <h2>Character choices</h2>
        <p className="telemetry-caption">No matches with recorded character choices yet.</p>
      </section>
    );
  return <CounterPanel title="Character choices" entries={ranked} totals={totals} />;
}

export function TelemetryPage(): React.JSX.Element {
  const { totals, connected, reset } = useCollector();
  const hasTotals = Object.values(totals).some((count) => count > 0);
  return (
    <main className="telemetry-page">
      <header className="telemetry-intro">
        <a className="telemetry-back" href={import.meta.env.BASE_URL}>
          <span aria-hidden="true">←</span> Back to game
        </a>
        <div className="telemetry-heading">
          <h1>Telemetry</h1>
          <span className="telemetry-live" data-live={connected} role="status">
            {connected ? "Listening live" : "Not connected"}
          </span>
        </div>
        <p>
          Live reports from players with gameplay counts enabled. This collector only receives
          events while its tab is open and connected. Totals are saved in this browser; there’s no
          server history or replay.
        </p>
      </header>
      <div className="telemetry-grid">
        <div className="telemetry-side">
          <RoundProgress totals={totals} />
          <PageSteps totals={totals} />
        </div>
        <div className="telemetry-side">
          <CharacterChoices totals={totals} />
          {categories.map(({ title, entries }) => (
            <CounterPanel key={title} title={title} entries={entries} totals={totals} />
          ))}
        </div>
      </div>
      <footer className="telemetry-notes">
        <p>
          <strong>Counts are approximate, not unique people.</strong> Reports come through a public,
          unverified channel and carry no stable ID. Closing a tab can miss its exit signal;
          ordinary navigation can also send one. Round counts mix different match lengths; fewer
          players reaching a later round does not necessarily mean people quit.
        </p>
        <button type="button" className="secondary" onClick={reset} disabled={!hasTotals}>
          Clear local totals
        </button>
      </footer>
    </main>
  );
}
