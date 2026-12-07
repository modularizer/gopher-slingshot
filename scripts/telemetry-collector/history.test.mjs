/** Exercise actual private ingestion and dashboard HTTP routes against disposable SQLite storage. */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { openFeedbackStore } from "./feedback-store.mjs";
import { feedbackServer } from "./feedback.mjs";
import { readHistory, readHistoryDashboard } from "./history-store.mjs";
import { startDashboard } from "./local-dashboard.mjs";
import { openStore } from "./store.mjs";
import { viewWindow } from "./dashboard-time.mjs";

const origin = "https://example.test";
const source = origin + "/game/";
const key = "a".repeat(43);

test("enrollment is authenticated and the private dashboard separates installs, games, browsers, and feedback", async () => {
  const scratch = await mkdtemp(join(tmpdir(), "gopher-private-history-"));
  const feedbackDb = join(scratch, "feedback.sqlite");
  const dbPath = join(scratch, "telemetry.sqlite");
  const feedback = openFeedbackStore(feedbackDb);
  openStore(dbPath, source).close();
  const receiver = feedbackServer({
    store: () => feedback,
    origins: new Set([origin]),
    enrollment: key,
  });
  const dashboard = await startDashboard({
    dbPath,
    feedbackDb,
    source,
    port: 0,
    status: () => "waiting",
  });
  await new Promise((resolve) => receiver.listen(0, "127.0.0.1", resolve));
  const root = `http://127.0.0.1:${receiver.address().port}/feedback`;
  const web = `http://127.0.0.1:${dashboard.port}`;
  function request(route, value, auth, sender = origin) {
    return fetch(root + route, {
      method: value ? "POST" : "GET",
      headers: {
        Origin: sender,
        "Content-Type": "application/json",
        ...(auth ? { Authorization: "Bearer " + auth } : {}),
      },
      body: value && JSON.stringify(value),
    });
  }
  const device = randomUUID();
  const game = randomUUID();
  const waiting = randomUUID();
  const now = () => Date.now();
  const batch = (id, browser, ...entries) => ({
    version: 1,
    device: id,
    session: randomUUID(),
    profile: {
      os: "iOS",
      osMajor: 18,
      deviceType: "mobile",
      browser,
      browserMajor: 18,
      form: browser === "Safari" ? "installed" : "tab",
      build: "abcdef1234567",
      country: "US",
    },
    events: entries.map(([key, game]) => ({
      id: randomUUID(),
      key,
      ...(game ? { mode: "group", game } : {}),
    })),
  });
  try {
    assert.equal((await request("/history/enroll", null, key)).status, 204);
    assert.equal((await request("/history/enroll", null, "incorrect")).status, 401);
    assert.equal(
      (await request("/history/enroll", null, key, "https://other.example")).status,
      403,
    );
    assert.equal(
      (
        await fetch(root + "/history", {
          method: "OPTIONS",
          headers: {
            Origin: origin,
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "authorization,content-type",
          },
        })
      ).status,
      204,
    );
    const completed = batch(
      device,
      "Safari",
      ["screen.home"],
      ["permission.location.timeout"],
      ["session.visible", game],
      ["game.started", game],
      ["match.completed", game],
    );
    completed.profile.userAgent = "private secret UA";
    completed.events[1].coords = "44.06,-121.31";
    assert.equal((await request("/history", completed)).status, 401);
    assert.equal((await request("/history", completed, key)).status, 202);
    assert.equal((await request("/history", completed, key)).status, 202);
    assert.equal(
      (
        await request(
          "/history",
          batch(randomUUID(), "Firefox", ["game.started", game], ["session.visible", game]),
          key,
        )
      ).status,
      202,
    );
    assert.equal(
      (await request("/history", batch(waiting, "Safari", ["screen.home"]), key)).status,
      202,
    );
    assert.equal(
      (await request("/history", batch(randomUUID(), "Safari", ["location:44.06"]), key)).status,
      400,
    );
    const { stats, browsers, live } = readHistoryDashboard(feedbackDb, now());
    assert.equal(live.devices, 2);
    assert.equal(live.games, 1);
    assert.equal(live.lobbies, 0);
    assert.deepEqual(
      live.groups.map((row) => ({ ...row })),
      [{ game, mode: "group", players: 2 }],
    );
    const lobby = randomUUID();
    const pulse = batch(waiting, "Safari", ["session.visible"]);
    pulse.events[0].lobby = lobby;
    assert.equal(
      readHistory(pulse),
      undefined,
      "lobby attribution is not allowed on legacy plaintext",
    );
    feedback.history.save(readHistory(pulse, { privateTransport: true }), now());
    const secondTab = {
      ...pulse,
      session: randomUUID(),
      events: [{ ...pulse.events[0], id: randomUUID() }],
    };
    feedback.history.save(readHistory(secondTab, { privateTransport: true }), now());
    const withLobby = readHistoryDashboard(feedbackDb, now()).live;
    assert.equal(withLobby.devices, 3);
    assert.equal(withLobby.lobbies, 1);
    assert.equal(withLobby.games, 1);
    const livePage = await (await fetch(web + "/?view=live")).text();
    assert.match(livePage, /1<\/strong><span>Waiting lobbies/);
    assert.match(livePage, /Group<\/td><td>2/);
    assert(!livePage.includes(lobby), "private lobby grouping ID is not rendered");
    assert.deepEqual(
      { ...readHistoryDashboard(feedbackDb, now() + 91_000).live },
      { devices: 0, games: 0, lobbies: 0, groups: [] },
    );
    assert.deepEqual({ ...stats }, { visited: 3, played: 2, finished: 1, games: 1 });
    assert.deepEqual(
      browsers.map((row) => ({ ...row })),
      [
        { browser: "Safari", visited: 2, played: 1, finished: 1 },
        { browser: "Firefox", visited: 1, played: 1, finished: 0 },
      ],
    );
    const overview = await (await fetch(web + "/?view=overview")).text();
    assert.match(overview, /rel="icon"[^>]+href="\/favicon.svg"/);
    const favicon = await fetch(web + "/favicon.svg");
    assert.equal(favicon.headers.get("content-type"), "image/svg+xml");
    assert.match(await favicon.text(), /<title[^>]+>Gopher Slingshot<\/title>/);
    assert.match(overview, /<strong>3<\/strong><span>Installs ever seen/);
    const located = batch(device, "Safari", ["session.visible", game]);
    Object.assign(located.profile, {
      country: "US",
      usArea: "41017",
      coords: [44.058, -121.315],
      ip: "192.0.2.1",
    });
    assert.equal(readHistory(located)?.profile.usArea, undefined, "legacy plaintext drops area");
    const privateLocated = readHistory(located, { privateTransport: true });
    assert.equal(privateLocated.profile.usArea, "41017");
    assert.equal(privateLocated.profile.coords, undefined);
    assert.equal(privateLocated.profile.ip, undefined);
    feedback.history.save(privateLocated, now());
    const bogus = batch(device, "Safari", ["screen.home"]);
    Object.assign(bogus.profile, { country: "US", usArea: "99999" });
    assert.equal(readHistory(bogus, { privateTransport: true }).profile.usArea, undefined);
    const afterReload = batch(device, "Safari", ["session.visible", game]);
    afterReload.profile.country = "";
    feedback.history.save(readHistory(afterReload, { privateTransport: true }), now());
    const details = await (await fetch(web + "/?view=devices&device=" + device)).text();
    assert.match(details, /Last reported approximate location: Deschutes County, Oregon/);
    assert.doesNotMatch(details, /44\.058|-121\.315|192\.0\.2\.1/);
    const devices = await (await fetch(web + "/?view=devices&tz=America%2FLos_Angeles")).text();
    assert.match(devices, /Completion by browser/);
    assert.match(devices, /Installed PWA/);
    assert.match(devices, /Firefox/);
    const withTiming = batch(
      device,
      "Safari",
      ["duration.permission.location.timeout"],
      ["diagnostic.gpu-lost"],
    );
    withTiming.events[0].timing = { elapsedMs: 17000, visibleMs: 4200 };
    assert.equal((await request("/history", withTiming, key)).status, 202);
    const invalidTiming = batch(device, "Safari", ["duration.permission.location.granted"]);
    invalidTiming.events[0].timing = { elapsedMs: 510, visibleMs: 800 };
    assert.equal((await request("/history", invalidTiming, key)).status, 400);
    const triage = await (await fetch(web)).text();
    assert.match(triage, /3D graphics context lost/);
    assert.match(overview, /Playtest activity/);
    const timingOverview = await (await fetch(web + "/?view=timing")).text();
    assert.match(timingOverview, /Permission requests and failures/);
    assert.match(timingOverview, /<td>17 s<\/td><td>4.2 s<\/td>/);
    const history = await (await fetch(web + `/?view=devices&device=${device}`)).text();
    assert.match(history, /Games played/);
    assert.match(history, /permission · location · timeout/);
    assert.match(history, /diagnostic · gpu lost/);
    assert.match(history, /<td>17 s<\/td><td>4.2 s<\/td>/);
    assert.doesNotMatch(history, /private secret UA|44\.06/);
    const gamePage = await (await fetch(web + `/?view=devices&game=${game}`)).text();
    assert.match(gamePage, /Safari/);
    assert.match(gamePage, /Firefox/);
    assert.equal(
      (await fetch(web + "/?view=devices", { headers: { "Sec-Fetch-Site": "cross-site" } })).status,
      403,
    );
    const reportId = randomUUID();
    feedback.save({
      id: reportId,
      category: "bug",
      summary: "<script>alert(1)</script>",
      description: "Did not load",
      diagnostics: "{}",
      screenshot: null,
    });
    const dashboardFeedback = await (await fetch(web + "/?view=feedback")).text();
    assert.match(dashboardFeedback, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
    assert.doesNotMatch(dashboardFeedback, /<script>alert/);
    assert.equal((await request("/history", null, key)).status, 405);
  } finally {
    await new Promise((resolve) => receiver.close(resolve));
    await dashboard.close();
    feedback.close();
    await rm(scratch, { recursive: true, force: true });
  }
});

test("daily windows use local midnight across DST and in fractional-offset zones", () => {
  const spring = viewWindow(Date.parse("2026-03-10T10:00:00Z"), "7d", "America/Los_Angeles");
  const intervals = spring.intervals.map(({ at }) => new Date(at).toISOString());
  assert.ok(intervals.includes("2026-03-08T08:00:00.000Z"));
  assert.ok(intervals.includes("2026-03-09T07:00:00.000Z"));
  const nepal = viewWindow(Date.parse("2026-12-06T22:00:00Z"), "7d", "Asia/Kathmandu");
  assert.equal(new Date(nepal.intervals.at(-1).at).toISOString(), "2026-12-06T18:15:00.000Z");
  assert.equal(nepal.index(Date.parse("2026-12-06T18:14:59Z")), 5);
  assert.equal(nepal.index(Date.parse("2026-12-06T18:15:00Z")), 6);
});

test("the dashboard assigns public receipts near midnight to viewer-local calendar days", async () => {
  const scratch = await mkdtemp(join(tmpdir(), "gopher-viewer-timezone-"));
  const dbPath = join(scratch, "telemetry.sqlite");
  const aggregate = openStore(dbPath, source);
  const instant = Date.parse("2026-12-07T20:00:00Z");
  let dashboard;
  try {
    aggregate.checkpoint('{"round.fired":5}', Date.parse("2026-12-07T07:59:00Z"));
    aggregate.checkpoint('{"round.fired":12}', Date.parse("2026-12-07T08:01:00Z"));
    dashboard = await startDashboard({
      dbPath,
      source,
      port: 0,
      now: () => instant,
      status: () => "waiting",
    });
    const addr = `http://127.0.0.1:${dashboard.port}/?range=7d`;
    const pacific = await (await fetch(addr + "&tz=America%2FLos_Angeles")).text();
    const utc = await (await fetch(addr + "&tz=UTC")).text();
    assert.match(pacific, /December 6, 2026 America\/Los_Angeles: 5 reports/);
    assert.match(pacific, /December 7, 2026 America\/Los_Angeles: 7 reports/);
    assert.match(utc, /December 7, 2026 UTC: 12 reports/);
  } finally {
    await dashboard?.close();
    aggregate.close();
    await rm(scratch, { recursive: true, force: true });
  }
});
