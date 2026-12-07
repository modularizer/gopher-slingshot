/** Local, read-only views of the collector's saved anonymous counts. */
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { DatabaseSync } from "node:sqlite";
import { knownEvents } from "./store.mjs";

const HOUR = 3_600_000;
const DAY = HOUR * 24;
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
  const window = db.prepare(`
    SELECT event, SUM(count) AS count FROM telemetry_hourly
    WHERE source = ? AND hour_utc >= ? AND hour_utc <= ? GROUP BY event
  `);
  const chart = db.prepare(`
    SELECT hour_utc, SUM(count) AS count FROM telemetry_hourly
    WHERE source = ? AND hour_utc >= ? AND hour_utc <= ? GROUP BY hour_utc ORDER BY hour_utc
  `);
  const rows = (entries) =>
    Object.fromEntries(
      entries
        .filter(({ event }) => knownEvents.has(event))
        .map(({ event, count }) => [event, count]),
    );
  return {
    read(range, now) {
      const end = Math.floor(now / HOUR) * HOUR;
      const step = range === "24h" ? HOUR : DAY;
      const length = range === "24h" ? 24 : 7;
      const chartStart = Math.floor(end / step) * step - (length - 1) * step;
      const start = chartStart;
      const endKey = hourKey(end);
      const trend = Array.from({ length }, (_, index) => ({
        at: chartStart + index * step,
        count: 0,
      }));
      for (const { hour_utc, count } of chart.all(source, hourKey(chartStart), endKey)) {
        const index = Math.floor((Date.parse(hour_utc) - chartStart) / step);
        if (trend[index]) trend[index].count += count;
      }
      return {
        totals: rows(
          range === "all" ? all.all(source) : window.all(source, hourKey(start), endKey),
        ),
        trend,
      };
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

function trendBars(trend, hourly) {
  const max = Math.max(1, ...trend.map(({ count }) => count));
  return `<section><h2>Received ${hourly ? "by hour" : "by day"}</h2><div class="bars">${trend
    .map(({ at, count }) => {
      const atIso = new Date(at).toISOString();
      const label = hourly ? atIso.slice(11, 16) : atIso.slice(5, 10);
      const full = (hourly ? atIso.slice(0, 16).replace("T", " ") : atIso.slice(0, 10)) + " UTC";
      return `<div title="${full}: ${countText(count)} reports"><meter aria-label="${full}" max="${max}" value="${count}">${count}</meter><small>${label}</small></div>`;
    })
    .join(
      "",
    )}</div><p class="muted">UTC, based on when the collector saved each report.</p></section>`;
}

function renderData(report, range, state) {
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
    <div class="cards">${cards.map(([label, key]) => `<div><strong>${show(totals, key)}</strong><span>${label}</span></div>`).join("")}</div>
    ${trendBars(trend, range === "24h")}
    <div class="grid">
      ${table("Round progress", ["Round", "Reached", "Fired", "Scored", "Exit signals"], rounds)}
      ${table("Screen use", ["Screen", "Opened", "Exit signals"], screens)}
      ${group(totals, "Character rankings", "costume.")}
      ${group(totals, "Feature use", "feature.")}
      ${group(totals, "Errors", "error.")}
    </div></div>`;
}

function page(data, range) {
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Gopher Slingshot · Collector</title><link rel="stylesheet" href="/dashboard.css">
    <main><header><p class="eyebrow">GOPHER SLINGSHOT</p><h1>Telemetry collector</h1>
      <p>Saved gameplay counts from this collector, not the public live dashboard.</p>
      <nav aria-label="Date range">${windowOptions.map(([key, label]) => `<a href="/?range=${key}"${key === range ? ' aria-current="page"' : ""}>${label}</a>`).join("")}</nav>
    </header>${data}
    <footer>Reports are approximate, not unique players. Exit signals don’t prove players quit. Private feedback is not shown here.</footer></main>
    <script type="module" src="/dashboard.js"></script></html>`;
}

function localRequest(req) {
  return (
    /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/.test(req.headers.host ?? "") &&
    !["cross-site", "same-site"].includes(req.headers["sec-fetch-site"])
  );
}

export async function startDashboard({
  dbPath,
  source,
  status,
  host = "127.0.0.1",
  port = 7860,
  now = Date.now,
}) {
  const [css, js] = await Promise.all(
    ["dashboard.css", "dashboard.mjs"].map((name) => readFile(new URL(name, import.meta.url))),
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
    if (url.pathname === "/dashboard.css")
      return res.writeHead(200, { "Content-Type": "text/css" }).end(css);
    if (url.pathname === "/dashboard.js")
      return res.writeHead(200, { "Content-Type": "text/javascript" }).end(js);
    if (url.pathname !== "/" && url.pathname !== "/snapshot") return res.writeHead(404).end();
    const wanted = url.searchParams.get("range");
    const range = wanted === "24h" || wanted === "7d" ? wanted : "all";
    try {
      const data = renderData(report.read(range, now()), range, status());
      return res
        .writeHead(200, { "Content-Type": "text/html; charset=utf-8" })
        .end(url.pathname === "/" ? page(data, range) : data);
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
