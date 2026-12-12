/** Local, read-only views of the collector's saved anonymous counts. */
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { WebSocket, WebSocketServer } from "ws";
import { DatabaseSync } from "node:sqlite";
import { dirname, join } from "node:path";
import { localTime, timeZone, viewWindow } from "./dashboard-time.mjs";
import {
  failureView,
  feedbackView,
  frameView,
  historyCards,
  historyView,
  liveCards,
  timingView,
} from "./history-dashboard.mjs";
import {
  nextLiveExpiry,
  readFailureDashboard,
  readFrameDashboard,
  readGameTrendRows,
  readHistoryDashboard,
  readPrivateEventRows,
  readReportAttachment,
  readTimingDashboard,
} from "./history-store.mjs";
import { commsCards, readCommsDashboard } from "./comms-dashboard.mjs";
import { readRatingArchive } from "./rating-archive.mjs";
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
        addTrendEvent(bucket, event, count);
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

function readPlaytestReport(feedbackDb, range, now, zone) {
  const view = viewWindow(now, range, zone);
  const start = range === "all" ? now - 90 * 86_400_000 : view.start;
  const totals = Object.create(null);
  let available = false;
  for (const { event, at, count } of readPrivateEventRows(feedbackDb, start, now)) {
    available = true;
    totals[event] = (totals[event] ?? 0) + count;
    const bucket = view.intervals[view.index(at)];
    if (bucket && event !== "match.completed") addTrendEvent(bucket, event, count);
  }
  for (const { event, at, count } of readGameTrendRows(feedbackDb, start, now)) {
    const bucket = view.intervals[view.index(at)];
    if (bucket) addTrendEvent(bucket, event, count);
  }
  return available || view.intervals.some(({ events }) => events)
    ? { totals, trend: view.intervals, current: true }
    : undefined;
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

function addTrendEvent(bucket, event, count) {
  bucket.events ??= Object.create(null);
  bucket.events[event] = (bucket.events[event] ?? 0) + count;
}

const trendSeries = [
  ["Page loads", "#51d6eb", ["duration.load.page.dom-ready"]],
  ["Tutorial starts", "#c8a6ff", ["feature.video-started", "feature.guide-started"]],
  ["Lobby visits", "#ffd479", ["screen.lobby"]],
  ["Games started", "#87d49b", ["game.started"]],
  ["Games finished", "#ff91a6", ["match.completed"]],
  ["Multiplayer starts", "#72aaff", ["game.multiplayer"]],
];
function trendChart(trend, hourly, zone, current) {
  const archive = [
    ["Landing views", "#51d6eb", ["screen.home"]],
    ...trendSeries.slice(1).filter((_, i) => ![2, 4].includes(i)),
  ];
  const series = (current ? trendSeries : archive).map(([label, color, keys]) => ({
    label,
    color,
    values: trend.map(({ events }) => keys.reduce((sum, key) => sum + (events?.[key] ?? 0), 0)),
  }));
  const peak = Math.max(1, ...series.flatMap(({ values }) => values));
  const step = Math.max(1, Math.ceil(peak / 4));
  const x = (index) => 54 + (index * 680) / Math.max(1, trend.length - 1);
  const y = (count) => 180 - (count * 158) / (4 * step);
  const labels = trend.map(({ at }) =>
    localTime(
      at,
      zone,
      hourly ? { hour: "numeric", hourCycle: "h23" } : { month: "short", day: "numeric" },
    ),
  );
  const grid = Array.from({ length: 5 }, (_, tick) => {
    const count = tick * step;
    return `<line x1="54" x2="734" y1="${y(count)}" y2="${y(count)}"/><text x="47" y="${y(count) + 4}" text-anchor="end">${countText(count)}</text>`;
  }).join("");
  const lines = series
    .map(
      ({ label, color, values }, index) =>
        `<g stroke="${color}"><title>${label}</title><polyline fill="none" stroke-width="2.5" ${index >= 3 ? 'stroke-dasharray="6 3"' : ""} points="${values.map((n, i) => [x(i), y(n)].join(",")).join(" ")}"/>${values.map((n, i) => (n ? `<circle cx="${x(i)}" cy="${y(n)}" r="3" fill="${color}"><title>${labels[i]}: ${label} ${countText(n)}</title></circle>` : "")).join("")}</g>`,
    )
    .join("");
  const ticks = labels
    .map((label, i) =>
      !hourly || i % 4 === 0
        ? `<text x="${x(i)}" y="208" text-anchor="middle">${label}</text>`
        : "",
    )
    .join("");
  const legend = series
    .map(
      ({ label, color, values }) =>
        `<span><svg width="16" height="8" aria-hidden="true"><path d="M0 4h16" stroke="${color}" stroke-width="3"/></svg> ${label} <strong>${countText(values.reduce((a, b) => a + b, 0))}</strong></span>`,
    )
    .join("");
  return `<section class="usage-chart"><h2>${hourly ? "Usage · last 24 hours" : "Usage · last 7 days"}</h2>
    <div class="usage-legend">${legend}</div>
    <svg class="usage-plot" viewBox="0 0 768 220" role="img" aria-labelledby="usage-title"><title id="usage-title">Recorded activity on a shared count scale</title><g class="usage-grid">${grid}${ticks}</g>${lines}</svg>
    ${peak === 1 && !series.some(({ values }) => values.some(Boolean)) ? '<p class="muted">No activity reported in this period.</p>' : ""}

  </section>`;
}

function renderData(report, range, zone, privateStats, failures) {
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
  return `<div class="overview-top">
      ${trendChart(trend, range === "24h", zone, report.current)}
      <div class="overview-aside">${liveCards(privateStats.live, zone, true)}
        ${failureView(failures.slice(0, 4), zone, true)}
        <a href="/?view=triage&amp;tz=${zone}">All failures →</a>
      </div>
    </div>${historyCards(privateStats.stats)}
    <section><h2>${report.current ? "Playtest activity" : "Legacy public counts"}</h2><p class="muted">
      ${report.current ? 'Private reports in this date range. <a href="/?view=overview&amp;source=archive">Open legacy archive</a>.' : 'Historical anonymous counts, not unique installs. <a href="/?view=overview">Back to playtest overview</a>.'}
    </p>
    <div class="cards">${cards.map(([label, key]) => `<div><strong>${show(totals, key)}</strong><span>${label}</span></div>`).join("")}</div></section>
    <details><summary>Detailed counts</summary><div class="grid">
      ${table("Round progress", ["Round", "Reached", "Fired", "Scored", "Exit signals"], rounds)}
      ${table("Screen use", ["Screen", "Opened", "Exit signals"], screens)}
      ${group(totals, "Character rankings", "costume.")}
      ${group(totals, "Feature use", "feature.")}
      ${group(totals, "Errors", "error.")}
    </div></details>`;
}

const views = [
  ["overview", "Overview", ""],
  ["live", "Live now", ""],
  ["triage", "Bug triage", ""],
  ["devices", "Devices & games", "Find a browser install, then open its games and event history."],
  ["timing", "Performance", "Separate slow downloads, screen loads, and permission waits."],
  ["feedback", "Feedback", "Read reports and open saved screenshots."],
  [
    "ratings",
    "Ratings",
    "Rating summaries this peer has saved. This is not a complete leaderboard.",
  ],
];

function page(data, range, view, zone, archive) {
  const [, title, description] = views.find(([id]) => id === view);
  const dated = ["triage", "overview", "timing"].includes(view);
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${title} · Gopher Slingshot</title><link rel="icon" type="image/svg+xml" href="/favicon.svg"><link rel="stylesheet" href="/dashboard.css"><link rel="stylesheet" href="/dashboard-polish.css">
    <main><header>
      <p class="eyebrow">GOPHER SLINGSHOT · TELEMETRY</p>
      <nav aria-label="Collector views">${views
        .map(
          ([id, label]) =>
            `<a href="/?view=${id}&amp;tz=${zone}"${view === id ? ' aria-current="page"' : ""}>${label}</a>`,
        )
        .join("")}</nav>
      <h1>${title}</h1>${description ? `<p>${description}</p>` : ""}
      ${dated ? `<nav aria-label="Date range">${windowOptions.map(([key, label]) => `<a href="/?view=${view}&amp;range=${key}&amp;tz=${zone}${archive ? "&amp;source=archive" : ""}"${key === range ? ' aria-current="page"' : ""}>${label}</a>`).join("")}</nav>` : ""}
    </header>${data}
    <footer><span id="dashboard-live-status" role="status">Connecting live updates…</span> · Private records stay on this collector. Dates use ${zone}.</footer></main>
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
  releaseStatus = () => undefined,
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
    if (!localRequest(req) || req.method !== "GET") return res.writeHead(403).end();
    res.setHeader(
      "Content-Security-Policy",
      `default-src 'self'; connect-src 'self' ws://${req.headers.host}; frame-ancestors 'none'; base-uri 'none'; form-action 'none'`,
    );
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
    try {
      const zone = timeZone(url.searchParams.get("tz"));
      const wanted = url.searchParams.get("range");
      const viewId = url.searchParams.get("view");
      const view = views.some(([id]) => id === viewId) ? viewId : "overview";
      const range = ["24h", "7d", "all"].includes(wanted)
        ? wanted
        : view === "overview"
          ? url.searchParams.get("source") === "archive"
            ? "all"
            : "7d"
          : "24h";
      const at = now();
      const scope = {
        zone,
        now: at,
        device: url.searchParams.get("device"),
        game: url.searchParams.get("game"),
        release: releaseStatus(),
        page: Math.max(1, Math.min(10_000, Math.trunc(Number(url.searchParams.get("page"))) || 1)),
      };
      const start = range === "all" ? at - 90 * 86_400_000 : viewWindow(at, range, zone).start;
      let content;
      switch (view) {
        case "overview":
          content =
            renderData(
              (url.searchParams.get("source") !== "archive"
                ? readPlaytestReport(feedbackDb, range, at, zone)
                : undefined) ?? report.read(range, at, zone),
              range,
              zone,
              readHistoryDashboard(feedbackDb, at),
              readFailureDashboard(feedbackDb, start, at),
            ) + commsCards(readCommsDashboard(feedbackDb, start, at));
          break;
        case "devices":
          content = historyView(feedbackDb, scope);
          break;
        case "ratings": {
          const saved = readRatingArchive(dbPath, source);
          content =
            `<section><h2>${countText(saved.profiles)} profiles · ${countText(saved.snapshots)} daily snapshots</h2></section>` +
            table(
              "Most recently heard",
              [
                "Profile",
                "Rating",
                "Shots (approx.)",
                "Best",
                "Avg miss",
                "Avg aim error",
                "Avg range error",
                "Published",
              ],
              saved.latest.map((row) => [
                row.profile.slice(0, 8),
                countText(row.rating),
                countText(row.shots),
                row.details ? countText(row.details.best) : "—",
                row.details?.meanMissMeters == null
                  ? "—"
                  : countText(Math.round(row.details.meanMissMeters / 1000)) + " km",
                row.details?.meanBearingErrorDeg == null
                  ? "—"
                  : countText(row.details.meanBearingErrorDeg) + "°",
                row.details?.meanRangeErrorMeters == null
                  ? "—"
                  : countText(Math.round(row.details.meanRangeErrorMeters / 1000)) + " km",
                localTime(row.at, zone, { dateStyle: "short", timeStyle: "short" }),
              ]),
            );
          break;
        }
        case "feedback":
          content = feedbackView(feedbackDb, zone);
          break;
        case "timing":
          content =
            timingView(readTimingDashboard(feedbackDb, start, at)) +
            frameView(readFrameDashboard(feedbackDb, start, at));
          break;
        case "live":
          content = liveCards(readHistoryDashboard(feedbackDb, at).live, zone);
          break;
        default:
          content = failureView(readFailureDashboard(feedbackDb, start, at), zone);
      }
      const state = status();
      const statusLabel =
        {
          connected: "Collector listening for gameplay reports",
          unconfigured: "No private collector key configured",
          "ratings-only": "Rating peer running · private reports not configured",
          "pin-mismatch": "Collector key does not match the deployed game",
          "browser-unavailable": "Collector Chromium could not start · retrying",
          "bridge-missing": "Deployed game has no usable collector bridge",
          "signaling-unreachable": "Collector could not reach RTCChat signaling · retrying",
        }[state] ?? "Waiting for a collector transport connection";
      const data = `<div id="dashboard-data"><p class="status" data-connected="${state === "connected"}">${statusLabel}</p>${content}</div>`;
      return res
        .writeHead(200, { "Content-Type": "text/html; charset=utf-8" })
        .end(
          url.pathname === "/"
            ? page(data, range, view, zone, url.searchParams.get("source") === "archive")
            : data,
        );
    } catch {
      return res.writeHead(503).end("Saved reports are temporarily unavailable.");
    }
  });
  // No records cross the socket: send only an invalidation and let the dashboard fetch its view.
  const sockets = new WebSocketServer({ noServer: true, maxPayload: 64, perMessageDeflate: false });
  function send(client, message) {
    if (client.readyState === WebSocket.OPEN && client.bufferedAmount < 1024)
      client.send(message, (error) => {
        if (error) client.terminate();
      });
  }
  let active = true;
  let pending;
  let expiry;
  function scheduleExpiry() {
    clearTimeout(expiry);
    if (!sockets.clients.size) return;
    const at = now();
    const expires = nextLiveExpiry(feedbackDb, at);
    if (expires !== undefined && expires !== null) {
      expiry = setTimeout(invalidate, Math.max(1, expires - at));
      expiry.unref();
    }
  }
  function invalidate() {
    if (!active || pending || !sockets.clients.size) return;
    pending = setTimeout(() => {
      pending = undefined;
      for (const client of sockets.clients) send(client, "refresh");
      scheduleExpiry();
    }, 25);
    pending.unref();
  }
  server.on("upgrade", (req, socket, head) => {
    if (
      req.url !== "/live" ||
      !localRequest(req) ||
      req.headers.origin !== `http://${req.headers.host}` ||
      sockets.clients.size >= 16
    ) {
      socket.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
      return;
    }
    sockets.handleUpgrade(req, socket, head, (client) => {
      client.on("error", () => client.terminate());
      client.on("message", () => client.close(1008, "Read-only"));
      client.on("close", () => {
        if (!sockets.clients.size) clearTimeout(expiry);
      });
      send(client, "refresh");
      scheduleExpiry();
    });
  });
  const heartbeat = setInterval(() => {
    for (const client of sockets.clients) send(client, "ping");
  }, 20_000);
  heartbeat.unref();
  try {
    await new Promise((resolve, reject) => {
      server.once("error", reject);
      server.listen(port, host, resolve);
    });
  } catch (error) {
    clearInterval(heartbeat);
    sockets.close();
    report.close();
    throw error;
  }
  return {
    port: server.address().port,
    invalidate,
    async close() {
      active = false;
      clearTimeout(pending);
      clearTimeout(expiry);
      clearInterval(heartbeat);
      for (const client of sockets.clients) client.terminate();
      sockets.close();
      await new Promise((resolve) => server.close(resolve));
      report.close();
    },
  };
}
