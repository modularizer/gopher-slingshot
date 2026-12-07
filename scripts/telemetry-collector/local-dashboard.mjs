/** Local, read-only views of the collector's saved anonymous counts. */
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { DatabaseSync } from "node:sqlite";
import { dirname, join } from "node:path";
import { localTime, timeZone, viewWindow } from "./dashboard-time.mjs";
import {
  failureView,
  feedbackView,
  historyCards,
  historyView,
  liveCards,
  timingView,
} from "./history-dashboard.mjs";
import {
  readFailureDashboard,
  readHistoryDashboard,
  readReportAttachment,
  readTimingDashboard,
} from "./history-store.mjs";
import { knownEvents } from "./store.mjs";

const HOUR = 3_600_000;
const hourKey = (time) => new Date(time).toISOString().slice(0, 13) + ":00:00Z";
const countText = (count) => new Intl.NumberFormat("en-US").format(count);
const title = (slug) => slug.replaceAll("-", " ").replace(/^./, (letter) => letter.toUpperCase());
const show = (totals, key) => countText(totals[key] ?? 0);
const windowOptions = [
  ["24h", "Last 24 hours"],
  ["7d", "Last 7 days"],
  ["all", "All time"],
];

function openReport(dbPath, source) {
  const db = new DatabaseSync(dbPath, { readOnly: true });
  db.exec("PRAGMA busy_timeout = 1000");
  const all = db.prepare("SELECT event, count FROM telemetry_totals WHERE source = ?");
  const hours = db.prepare(`
    SELECT hour_utc, event, count FROM telemetry_hourly
    WHERE source = ? AND hour_utc >= ? AND hour_utc <= ?
  `);
  const quarters = db.prepare(`
    SELECT utc_ms, event, count FROM telemetry_quarters
    WHERE source = ? AND utc_ms >= ? AND utc_ms <= ?
  `);
  const rows = (entries) =>
    Object.fromEntries(
      entries
        .filter(({ event }) => knownEvents.has(event))
        .map(({ event, count }) => [event, count]),
    );
  return {
    read(range, now, zone) {
      const view = viewWindow(now, range, zone);
      const hourlyStart = Math.floor(view.start / HOUR) * HOUR;
      const report = {
        trend: view.intervals,
        totals: range === "all" ? rows(all.all(source)) : {},
      };
      function append(event, count, at) {
        if (!knownEvents.has(event) || count <= 0 || at < view.start) return;
        const bucket = report.trend[view.index(at)];
        if (!bucket) return;
        bucket.count += count;
        if (range !== "all") report.totals[event] = (report.totals[event] ?? 0) + count;
      }
      const recent = new Map();
      for (const { utc_ms, event, count } of quarters.all(source, hourlyStart, now)) {
        const key = hourKey(utc_ms) + event;
        recent.set(key, (recent.get(key) ?? 0) + count);
        append(event, count, utc_ms);
      }
      for (const { hour_utc, event, count } of hours.all(
        source,
        hourKey(hourlyStart),
        hourKey(now),
      )) {
        // Older collector builds saved only UTC hours. Preserve those counts without doubling the
        // part of each hour captured by the newer quarter-hour table.
        append(event, count - (recent.get(hour_utc + event) ?? 0), Date.parse(hour_utc));
      }
      return report;
    },
    close: () => db.close(),
  };
}

function table(heading, columns, rows) {
  return `<section><h2>${heading}</h2><table><thead><tr>${columns.map((col) => `<th scope="col">${col}</th>`).join("")}</tr></thead><tbody>${rows.map(([first, ...values]) => `<tr><th scope="row">${first}</th>${values.map((n) => `<td>${n}</td>`).join("")}</tr>`).join("")}</tbody></table></section>`;
}

function group(totals, heading, prefix) {
  const entries = [...knownEvents].filter((key) => key.startsWith(prefix));
  if (prefix === "costume.")
    entries.sort((a, b) => (totals[b] ?? 0) - (totals[a] ?? 0) || a.localeCompare(b));
  return table(
    heading,
    ["Event", "Reports"],
    entries.map((key) => [title(key.slice(prefix.length)), show(totals, key)]),
  );
}

function trendBars(trend, hourly, zone) {
  const max = Math.max(1, ...trend.map(({ count }) => count));
  return `<section><h2>Received ${hourly ? "by hour" : "by day"}</h2><div class="bars">${trend
    .map(({ at, count }) => {
      const label = localTime(
        at,
        zone,
        hourly ? { hour: "numeric" } : { month: "short", day: "numeric" },
      );
      const full =
        localTime(
          at,
          zone,
          hourly ? { dateStyle: "medium", timeStyle: "short" } : { dateStyle: "full" },
        ) +
        " " +
        zone;
      return `<div title="${full}: ${countText(count)} reports"><meter aria-label="${full}" max="${max}" value="${count}">${count}</meter><small>${label}</small></div>`;
    })
    .join(
      "",
    )}</div><p class="muted">Times use ${zone}, based on when the collector saved each report.</p></section>`;
}

function renderData(report, range, state, zone, privateStats, timings, failures) {
  const { totals, trend } = report;
  const cards = [
    ["Lobby visits", "screen.lobby"],
    ["Shots", "round.fired"],
    ["Games finished", "match.completed"],
    ["Play again", "match.restarted"],
  ];
  const rounds = Array.from({ length: 10 }, (_, index) => {
    const round = index + 1;
    return [
      round,
      ...["reached", "fired", "completed", "exit"].map((metric) =>
        show(totals, `round.${round}.${metric}`),
      ),
    ];
  });
  const screens = [...knownEvents]
    .filter((key) => key.startsWith("screen."))
    .map((key) => {
      const name = key.slice(7);
      return [title(name), show(totals, key), show(totals, "exit." + name)];
    });
  return `<div id="dashboard-data">
    <p class="status">${state === "connected" ? "Listening for reports" : "Waiting for a live connection"}</p>
    ${liveCards(privateStats.live)}
    ${historyCards(privateStats.stats)}
    ${failureView(failures, zone)}
    ${timingView(timings)}
    <section><h2>Public event counts</h2><p class="muted">Reports from the separate public RTCChat feed, not unique installs.</p>
    <div class="cards">${cards.map(([label, key]) => `<div><strong>${show(totals, key)}</strong><span>${label}</span></div>`).join("")}</div></section>
    ${trendBars(trend, range === "24h", zone)}
    <div class="grid">
      ${table("Round progress", ["Round", "Reached", "Fired", "Scored", "Exit signals"], rounds)}
      ${table("Screen use", ["Screen", "Opened", "Exit signals"], screens)}
      ${group(totals, "Character rankings", "costume.")}
      ${group(totals, "Feature use", "feature.")}
      ${group(totals, "Errors", "error.")}
    </div></div>`;
}

function page(data, range, view, zone) {
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Gopher Slingshot · Collector</title><link rel="icon" type="image/svg+xml" href="/favicon.svg"><link rel="stylesheet" href="/dashboard.css"><link rel="stylesheet" href="/dashboard-polish.css">
    <main><header><p class="eyebrow">GOPHER SLINGSHOT</p><h1>Telemetry collector</h1>
      <p>Saved gameplay counts from this collector, not the public live dashboard.</p>
      <nav aria-label="Collector views">${[
        ["overview", "Overview"],
        ["devices", "Devices & games"],
        ["feedback", "Feedback"],
      ]
        .map(
          ([id, label]) =>
            `<a href="/?view=${id}&amp;tz=${zone}"${view === id ? ' aria-current="page"' : ""}>${label}</a>`,
        )
        .join("")}</nav>
      ${view === "overview" ? `<nav aria-label="Date range">${windowOptions.map(([key, label]) => `<a href="/?range=${key}&amp;tz=${zone}"${key === range ? ' aria-current="page"' : ""}>${label}</a>`).join("")}</nav>` : ""}
    </header>${data}
    <footer>Public totals are event counts, not unique players. Private records stay on this collector. Exit signals don’t prove players quit.</footer></main>
    <script type="module" src="/dashboard.js"></script><script type="module" src="/dashboard-interaction.js"></script></html>`;
}

function localRequest(req) {
  return (
    /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/.test(req.headers.host ?? "") &&
    !["cross-site", "same-site"].includes(req.headers["sec-fetch-site"])
  );
}

export async function startDashboard({
  dbPath,
  feedbackDb = join(dirname(dbPath), "feedback.sqlite"),
  source,
  status,
  host = "127.0.0.1",
  port = 7860,
  now = Date.now,
}) {
  const assets = new Map(
    await Promise.all(
      [
        ["/favicon.svg", "favicon.svg", "image/svg+xml"],
        ["/dashboard.css", "dashboard.css", "text/css"],
        ["/dashboard.js", "dashboard.mjs", "text/javascript"],
        ["/dashboard-polish.css", "dashboard-polish.css", "text/css"],
        ["/dashboard-interaction.js", "dashboard-interaction.mjs", "text/javascript"],
      ].map(async ([route, file, contentType]) => [
        route,
        {
          contentType,
          body: await readFile(new URL(file, import.meta.url)),
        },
      ]),
    ),
  );
  const report = openReport(dbPath, source);
  const server = createServer((req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
    );
    if (!localRequest(req) || req.method !== "GET") return res.writeHead(403).end();
    let url;
    try {
      url = new URL(req.url, "http://localhost");
    } catch {
      return res.writeHead(400).end();
    }
    if (url.pathname === "/health") return res.writeHead(200).end("gopher-telemetry-dashboard");
    const asset = assets.get(url.pathname);
    if (asset) return res.writeHead(200, { "Content-Type": asset.contentType }).end(asset.body);
    if (url.pathname === "/attachment") {
      const jpeg = readReportAttachment(feedbackDb, url.searchParams.get("id"));
      return jpeg
        ? res
            .writeHead(200, {
              "Content-Type": "image/jpeg",
              "Content-Disposition": 'attachment; filename="report.jpg"',
            })
            .end(jpeg)
        : res.writeHead(404).end();
    }
    if (url.pathname !== "/" && url.pathname !== "/snapshot") return res.writeHead(404).end();
    const wanted = url.searchParams.get("range");
    const range = wanted === "24h" || wanted === "7d" ? wanted : "all";
    try {
      const zone = timeZone(url.searchParams.get("tz"));
      const viewId = url.searchParams.get("view");
      const view = viewId === "devices" || viewId === "feedback" ? viewId : "overview";
      const at = now();
      const scope = {
        zone,
        now: at,
        device: url.searchParams.get("device"),
        game: url.searchParams.get("game"),
        page: Math.max(1, Math.min(10_000, Math.trunc(Number(url.searchParams.get("page"))) || 1)),
      };
      const overview = view === "overview";
      const start = range === "all" ? at - 90 * 86_400_000 : viewWindow(at, range, zone).start;
      const data = overview
        ? renderData(
            report.read(range, at, zone),
            range,
            status(),
            zone,
            readHistoryDashboard(feedbackDb, at),
            readTimingDashboard(feedbackDb, start, at),
            readFailureDashboard(feedbackDb, start, at),
          )
        : `<div id="dashboard-data">${view === "devices" ? historyView(feedbackDb, scope) : feedbackView(feedbackDb, zone)}</div>`;
      return res
        .writeHead(200, { "Content-Type": "text/html; charset=utf-8" })
        .end(url.pathname === "/" ? page(data, range, view, zone) : data);
    } catch {
      return res.writeHead(503).end("Saved reports are temporarily unavailable.");
    }
  });
  try {
    await new Promise((resolve, reject) => {
      server.once("error", reject);
      server.listen(port, host, resolve);
    });
  } catch (error) {
    report.close();
    throw error;
  }
  return {
    port: server.address().port,
    async close() {
      await new Promise((resolve) => server.close(resolve));
      report.close();
    },
  };
}
