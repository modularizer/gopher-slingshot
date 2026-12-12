/** Check the private collector's real SQLite ingestion and dashboard HTML for communication totals. */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { readCommsDashboard, commsCards } from "./comms-dashboard.mjs";
import { openFeedbackStore } from "./feedback-store.mjs";
import { readHistory } from "./history-store.mjs";
import { startDashboard } from "./local-dashboard.mjs";
import { openStore } from "./store.mjs";

test("shows only aggregate communication metadata in the private overview", async () => {
  const dir = await mkdtemp(join(tmpdir(), "gopher-comms-stats-"));
  const dbPath = join(dir, "totals.sqlite");
  const feedbackDb = join(dir, "feedback.sqlite");
  const source = "https://example.test/gopher/";
  const now = Date.now();
  openStore(dbPath, source).close();
  const feedback = openFeedbackStore(feedbackDb);
  let dashboard;
  try {
    const entries = [
      "comms.message-sent",
      "comms.message-sent",
      "comms.photo-sent",
      "comms.voice-joined",
      "comms.voice-group",
      "comms.voice-size.3",
      "duration.comms.voice",
    ];
    const batch = readHistory(
      {
        version: 1,
        device: randomUUID(),
        session: randomUUID(),
        profile: {
          browser: "Chromium",
          browserMajor: 131,
          os: "Linux",
          osMajor: 6,
          build: "abcdefa",
          country: "",
          form: "tab",
          deviceType: "desktop",
        },
        events: entries.map((key) => ({
          id: randomUUID(),
          key,
          text: "not for collector",
          photo: "data:super-private",
          ...(key.startsWith("duration.") ? { timing: { elapsedMs: 65_000, visibleMs: 0 } } : {}),
        })),
      },
      { privateTransport: true },
    );
    assert.ok(batch);
    assert.doesNotMatch(JSON.stringify(batch), /not for collector|super-private/);
    feedback.history.save(batch, now);
    const metrics = readCommsDashboard(feedbackDb, now - 1000, now + 1000);
    assert.equal(metrics.counts["comms.message-sent"], 2);
    assert.equal(metrics.counts["comms.photo-sent"], 1);
    assert.equal(metrics.duration.average, 65_000);
    const markup = commsCards(metrics);
    assert.match(markup, /1m 5s/);
    assert.match(markup, /3: <strong>1<\/strong>/);
    dashboard = await startDashboard({
      dbPath,
      feedbackDb,
      source,
      port: 0,
      now: () => now,
      status: () => "waiting",
    });
    const html = await (await fetch(`http://127.0.0.1:${dashboard.port}/?view=overview`)).text();
    assert.match(html, /Room chat &amp; voice/);
    assert.match(html, /<strong>2<\/strong><span>Messages sent/);
    assert.doesNotMatch(html, /not for collector|super-private/);
  } finally {
    await dashboard?.close();
    feedback.close();
    await rm(dir, { recursive: true, force: true });
  }
});
