/** A local-only diagnostics page in Settings, with a reviewable copy report. */
import { useEffect, useRef, useState } from "react";
import { countCachedAssets, summarizeAssetTimings } from "./diagnosticAssets";
import { readBrowserNetwork, readPermissions } from "./diagnosticBrowser";
import { measureSample } from "./diagnosticDownload";
import { recentDiagnosticErrors } from "./diagnosticErrors";
import type { OrientationReading } from "../controls";
import { watchDiagnosticSensors } from "./diagnosticSensors";
import { notePlay } from "../telemetry/playSignals";
import "./diagnostics.css";

interface Row {
  label: string;
  value: string | undefined;
}

interface Section {
  title: string;
  rows: Row[];
  hint?: string;
}

const unavailable = "Not reported by browser";

function buildRevision(): string {
  const value = document.querySelector<HTMLMetaElement>(
    'meta[name="gopher-build-revision"]',
  )?.content;
  return value && /^[a-f\d]{7,64}$/i.test(value) ? value : "Unavailable";
}

function resourceRows(
  kind: string,
  metrics: ReturnType<typeof summarizeAssetTimings>["model"],
  cached: number | undefined,
) {
  const duration =
    metrics.timingMs === undefined ? "not available" : `${metrics.timingMs.toString()} ms`;
  return [
    {
      label: `${kind} timing observations`,
      value: `${metrics.observed.toString()} (${metrics.cacheLike.toString()} likely cache hits)`,
    },
    { label: `${kind} last resource duration`, value: duration },
    { label: `${kind} entries in game cache`, value: cached?.toString() },
  ];
}

function useDeviceDiagnostics() {
  const [permissions, setPermissions] = useState<Row[]>([]);
  const [sensors, setSensors] = useState<Row[]>([]);
  const [aim, setAim] = useState<OrientationReading>();
  const [revision, revise] = useState(0);
  const [cache, setCache] = useState<Awaited<ReturnType<typeof countCachedAssets>>>();
  const baseAddress = new URL(import.meta.env.BASE_URL, location.origin).href;
  useEffect(() => {
    const live = watchDiagnosticSensors(window);
    const refresh = (): void => {
      notePlay("feature.diagnostics-refresh");
      setSensors(live.read());
      setAim(live.aim());
    };
    refresh();
    const interval = window.setInterval(refresh, 1000);
    return () => {
      window.clearInterval(interval);
      live.close();
    };
  }, []);
  useEffect(() => {
    let active = true;
    const finish = async (): Promise<void> => {
      const [known, cached] = await Promise.all([
        readPermissions(navigator),
        countCachedAssets(new URL(baseAddress)),
      ]);
      if (!active) return;
      setPermissions(known);
      setCache(cached);
    };
    void finish();
    return () => {
      active = false;
    };
  }, [revision, baseAddress]);
  const assets = summarizeAssetTimings(
    performance.getEntriesByType("resource") as PerformanceResourceTiming[],
    new URL(baseAddress),
  );
  const refresh = (): void => {
    revise((number) => number + 1);
  };
  return { permissions, sensors, aim, cache, assets, refresh };
}

function sectionsFor(device: ReturnType<typeof useDeviceDiagnostics>, sample: string): Section[] {
  const errors = recentDiagnosticErrors();
  return [
    { title: "Game", rows: [{ label: "Code version", value: buildRevision() }] },
    {
      title: "Permissions and sensors",
      hint: "Move your device to see if usable motion samples arrive. No permission is requested here.",
      rows: [...device.permissions, ...device.sensors],
    },
    {
      title: "Game assets",
      hint: "Timing counts reflect resource requests visible in this tab, not models or panoramas decoded in memory. The browser may hide timing details for provider images.",
      rows: [
        ...resourceRows("Model", device.assets.model, device.cache?.model),
        ...resourceRows("Panorama", device.assets.pano, device.cache?.pano),
      ],
    },
    {
      title: "Network",
      hint: "Browser estimates aren’t speed tests. The optional download measures one small transfer to this game’s host.",
      rows: [...readBrowserNetwork(navigator), { label: "Download sample", value: sample }],
    },
    {
      title: "Recent errors",
      rows: [{ label: "In this tab", value: errors.length ? errors.join(" · ") : "None recorded" }],
    },
  ];
}

function OnscreenAim({ aim }: { aim: OrientationReading | undefined }): React.JSX.Element {
  return (
    <dl>
      <div>
        <dt>Live aiming heading</dt>
        <dd>{aim ? `${aim.heading.toString()}°` : "No usable reading"}</dd>
      </div>
      <div>
        <dt>Live aiming tilt</dt>
        <dd>{aim ? `${aim.elevation.toString()}°` : "No usable reading"}</dd>
      </div>
    </dl>
  );
}

function reportText(sections: Section[]): string {
  return (
    "Gopher Slingshot diagnostics\n" +
    sections
      .map(
        ({ title, rows }) =>
          `\n${title}\n` +
          rows.map(({ label, value }) => `${label}: ${value ?? unavailable}`).join("\n"),
      )
      .join("\n")
  );
}

function useDownloadSample() {
  const pending = useRef<AbortController | null>(null);
  const [sample, setSample] = useState("Not tested");
  useEffect(() => () => pending.current?.abort(), []);
  async function run(): Promise<void> {
    if (pending.current) return;
    notePlay("feature.network-sample");
    const controller = new AbortController();
    pending.current = controller;
    setSample("Measuring sample…");
    const timeout = window.setTimeout(() => {
      controller.abort();
    }, 8000);
    try {
      setSample(
        await measureSample(new URL(import.meta.env.BASE_URL, location.origin), controller.signal),
      );
    } catch {
      setSample("Sample unavailable");
    } finally {
      window.clearTimeout(timeout);
      pending.current = null;
    }
  }
  return { sample, run, testing: pending.current !== null };
}

export function DiagnosticsPanel(): React.JSX.Element {
  const device = useDeviceDiagnostics();
  const [copyStatus, setCopyStatus] = useState("");
  const { sample, run, testing } = useDownloadSample();
  const sections = sectionsFor(device, sample);
  const report = reportText(sections);
  async function copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(report);
      setCopyStatus("Report copied.");
    } catch {
      setCopyStatus("Couldn’t copy automatically. Open Report text to copy it manually.");
    }
  }
  return (
    <article className="game-diagnostics">
      <p>
        The report stays here unless you share it. It excludes locations, room codes, credentials
        and raw URLs.
      </p>
      {sections.map(({ title, rows, hint }) => (
        <section key={title}>
          <h4>{title}</h4>
          {hint && <p>{hint}</p>}
          <dl>
            {rows.map(({ label, value }) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value ?? unavailable}</dd>
              </div>
            ))}
          </dl>
          {title === "Permissions and sensors" && <OnscreenAim aim={device.aim} />}
          {title === "Network" && (
            <button
              type="button"
              className="secondary"
              disabled={testing}
              onClick={() => void run()}
            >
              Sample download (256 KiB)
            </button>
          )}
        </section>
      ))}
      <div className="game-diagnostics-actions">
        <button type="button" className="secondary" onClick={device.refresh}>
          Refresh
        </button>
        <button type="button" onClick={() => void copy()}>
          Copy report
        </button>
      </div>
      <small role="status">{copyStatus}</small>
      <details>
        <summary>Report text</summary>
        <textarea aria-label="Diagnostic report" readOnly value={report} />
      </details>
    </article>
  );
}
