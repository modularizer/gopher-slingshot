/** Verify the real local dashboard reads dated counts without exposing any other records. */
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { startDashboard } from "./local-dashboard.mjs";
import { openStore } from "./store.mjs";

test("shows persisted history and only selected-deployment aggregate data", async () => {
  const directory = await mkdtemp(join(tmpdir(), "gopher-local-dashboard-"));
  const dbPath = join(directory, "telemetry.sqlite");
  const now = Date.parse("2026-12-06T23:14:21Z");
  const source = "https://example.test/game/";
  const store = openStore(dbPath, source);
  const other = openStore(dbPath, "https://other.example/");
  let dashboard;
  try {
    store.checkpoint('{"round.fired":82}', now - 8 * 86_400_000);
    store.checkpoint(
      '{"round.fired":93,"round.1.reached":7,"costume.pilot":5,"costume.classic":1}',
      now,
    );
    other.checkpoint('{"round.fired":911}', now);
    dashboard = await startDashboard({
      dbPath,
      source,
      port: 0,
      now: () => now,
      status: () => "connected",
    });
    const address = `http://127.0.0.1:${dashboard.port}`;
    const triage = await (await fetch(address + "/?view=triage")).text();
    assert.match(triage, /<h1>Bug triage<\/h1>/);
    assert.match(triage, /<h2>Recent failures and recoveries<\/h2>/);
    const all = await fetch(address + "/?view=overview&range=all");
    assert.equal(all.status, 200);
    assert.equal(all.headers.get("cache-control"), "no-store");
    assert.match(all.headers.get("content-security-policy"), /frame-ancestors 'none'/);
    const html = await all.text();
    assert.match(html, /<strong>93<\/strong><span>Shots/);
    assert.match(html, /Collector listening/);
    assert.match(html, /<th scope="row">Pilot<\/th><td>5<\/td>/);
    assert.ok(html.indexOf(">Pilot<") < html.indexOf(">Classic<"));
    assert.doesNotMatch(html, /911|other\.example|example\.test/);

    const recent = await (await fetch(address + "/snapshot?range=24h")).text();
    assert.match(recent, /<strong>11<\/strong><span>Shots/);
    assert.doesNotMatch(recent, /<html/);
    assert.equal((await fetch(address + "/health")).status, 200);
    assert.equal((await fetch(address + "/feedback/reports")).status, 404);
    assert.equal((await fetch(address, { method: "POST" })).status, 403);
    assert.equal(
      (await fetch(address, { headers: { "Sec-Fetch-Site": "cross-site" } })).status,
      403,
    );
    const forbidden = await new Promise((resolve, reject) => {
      request(address, { headers: { Host: "external.example" } }, (res) => {
        res.resume();
        resolve(res.statusCode);
      })
        .on("error", reject)
        .end();
    });
    assert.equal(forbidden, 403);
  } finally {
    await dashboard?.close();
    store.close();
    other.close();
    await rm(directory, { recursive: true, force: true });
  }
});

test(
  "live socket rejects foreign origins and publishes only data invalidations",
  { timeout: 6000 },
  async () => {
    const { WebSocket } = await import("ws");
    const { once } = await import("node:events");
    const directory = await mkdtemp(join(tmpdir(), "gopher-live-dashboard-"));
    const dbPath = join(directory, "telemetry.sqlite");
    const source = "https://example.test/game/";
    const store = openStore(dbPath, source);
    let state = "waiting";
    const dashboard = await startDashboard({ dbPath, source, port: 0, status: () => state });
    const host = `127.0.0.1:${dashboard.port}`;
    const wsUrl = `ws://${host}/live`;
    let socket;
    try {
      for (const headers of [
        { Origin: "https://a.example" },
        { Origin: `http://${host}`, Host: "example.test" },
        { Origin: `http://localhost:${dashboard.port}` },
        {},
      ]) {
        const refused = new WebSocket(wsUrl, { headers });
        const [error] = await once(refused, "error");
        assert.match(error.message, /403/);
      }
      socket = new WebSocket(wsUrl, { origin: `http://${host}` });
      assert.equal(String((await once(socket, "message"))[0]), "refresh");
      const update = once(socket, "message");
      state = "connected";
      store.checkpoint('{"round.fired":123}', Date.now());
      dashboard.invalidate();
      dashboard.invalidate();
      assert.equal(String((await update)[0]), "refresh");
      const response = await fetch(
        `http://${host}/snapshot?view=overview&tz=America%2FLos_Angeles`,
      );
      const html = await response.text();
      assert.match(html, /123<\/strong><span>Shots/);
      assert.match(html, /Collector listening/);
      const closed = once(socket, "close");
      socket.send("not allowed");
      assert.equal((await closed)[0], 1008);
    } finally {
      socket?.terminate();
      await dashboard.close();
      store.close();
      await rm(directory, { recursive: true, force: true });
    }
  },
);
