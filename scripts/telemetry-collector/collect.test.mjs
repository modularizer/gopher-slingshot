/** Real Chromium with no internet traffic: exercise the dashboard-to-SQLite boundary. */
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as pause } from "node:timers/promises";
import { test } from "node:test";
import { dashboardAddress, runCollector } from "./collect.mjs";
import { openStore, storageKey } from "./store.mjs";

test("build the canonical deployment scope safely", () => {
  assert.deepEqual(dashboardAddress("https://example.test/gopher"), {
    base: "https://example.test/gopher/",
    dashboard: "https://example.test/gopher/telemetry",
  });
  for (const invalid of [
    "file:///tmp/gopher",
    "https://user:pass@example.test/",
    "http://example.test/",
    "https://example.test/?api-key=test",
    "https://example.test/#hash",
  ]) {
    assert.throws(() => dashboardAddress(invalid));
  }
});

test(
  "seeds the browser from SQLite and checkpoints live updates without storing private data",
  {
    skip: !process.env.CHROMIUM_BIN,
    timeout: 30_000,
  },
  async () => {
    const directory = await mkdtemp(join(tmpdir(), "gopher-browser-collector-"));
    const dbPath = join(directory, "collector.sqlite");
    const server = createServer((req, res) => {
      if (req.url !== "/game/telemetry") return res.writeHead(404).end();
      const html = `
      <!doctype html><main class="telemetry-page"><div class="telemetry-live" data-live="true"></div></main>
      <script>
        let key = ${JSON.stringify(storageKey)};
        if (localStorage.getItem("gopher-public-telemetry") !== "0")
          throw new Error("collector must opt its own browser out");
        let counts = JSON.parse(localStorage.getItem(key) || "{}");
        counts["round.fired"] = (counts["round.fired"] || 0) + 1;
        counts["private.room.xy"] = 9;
        counts["screen.lobby"] = 3;
        localStorage.setItem(key, JSON.stringify(counts));
      </script>`;
      res.writeHead(200, { "Content-Type": "text/html" }).end(html);
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const gameUrl = `http://127.0.0.1:${server.address().port}/game/`;
    try {
      for (const fired of [1, 2]) {
        const controller = new AbortController();
        const messages = [];
        const collected = runCollector({
          gameUrl,
          dbPath,
          chromiumBin: process.env.CHROMIUM_BIN,
          signal: controller.signal,
          interval: 60,
          log: (line) => messages.push(line),
        });
        try {
          const until = performance.now() + 8_000;
          while (
            !messages.some((line) => line.startsWith("Saved +")) &&
            performance.now() < until
          ) {
            await pause(25);
          }
        } finally {
          controller.abort();
          await collected;
        }
        assert.ok(messages.includes("RTCChat connected."));
        const persisted = openStore(dbPath, gameUrl);
        try {
          assert.deepEqual(persisted.read(), { "round.fired": fired, "screen.lobby": 3 });
          assert.equal(
            persisted
              .hours()
              .filter(({ event }) => event === "round.fired")
              .reduce((sum, { count }) => sum + count, 0),
            fired,
          );
        } finally {
          persisted.close();
        }
      }
    } finally {
      await new Promise((resolve) => server.close(resolve));
      await rm(directory, { recursive: true, force: true });
    }
  },
);
