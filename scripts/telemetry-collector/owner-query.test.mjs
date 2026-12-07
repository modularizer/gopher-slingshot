/** Exercise the owner query CLI using a real SQLite store and no private production data. */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { openFeedbackStore } from "./feedback-store.mjs";

const entry = fileURLToPath(new URL("owner-query.mjs", import.meta.url));

test("CLI reads normalized records from SQLite and rejects arbitrary commands", async () => {
  const temp = await mkdtemp(join(tmpdir(), "gopher-owner-query-"));
  const db = join(temp, "feedback.sqlite");
  try {
    const store = openFeedbackStore(db);
    try {
      store.history.save({
        device: randomUUID(),
        session: randomUUID(),
        profile: {
          browser: "Safari",
          browserMajor: 18,
          os: "iOS",
          osMajor: 18,
          form: "installed",
          deviceType: "mobile",
          country: "",
          build: "123abc7",
        },
        events: [
          { id: randomUUID(), key: "permission.location.denied", game: null, mode: null },
          {
            id: randomUUID(),
            key: "duration.permission.location.denied",
            game: null,
            mode: null,
            timing: { elapsedMs: 300, visibleMs: 100 },
          },
          { id: randomUUID(), key: "game.started", game: randomUUID(), mode: "solo" },
        ],
      });
      store.save({
        id: randomUUID(),
        category: "bug",
        summary: "must never leave the feedback view",
        description: "raw details",
        diagnostics: "{}",
        screenshot: null,
      });
    } finally {
      store.close();
    }
    const before = await readFile(db);
    const invoke = (...args) =>
      spawnSync(process.execPath, [entry, ...args], {
        encoding: "utf8",
        env: { ...process.env, FEEDBACK_DB: db },
      });
    const rows = (...args) => {
      const result = invoke(...args);
      assert.equal(result.status, 0, result.stderr);
      assert.doesNotMatch(result.stdout, /never leave|raw details|screenshot_jpeg/);
      return JSON.parse(result.stdout).rows;
    };
    assert.equal(rows("overview")[0].installs_ever_seen, 1);
    const [device] = rows("devices", "--match", "Safari");
    assert.equal(device.browser, "Safari");
    assert.equal(rows("timeline", "--device", device.device, "--limit", "1").length, 1);
    assert.equal(rows("games")[0].observed_installs, 1);
    assert.equal(rows("failures", "--match", "location")[0].affected_installs, 1);
    assert.equal(rows("timings", "--match", "123abc7")[0].slowest_ms, 300);
    assert.equal(rows("cohorts")[0].started, 1);
    assert.equal(rows("feedback-meta")[0].reports, 1);
    assert.equal(rows("failures", "--match", "' OR 1=1--").length, 0);
    assert.equal(invoke("SELECT * FROM feedback_reports").status, 1);
    assert.equal(invoke("timeline").status, 1);
    assert.equal(invoke("devices", "--limit", "101").status, 1);
    assert.deepEqual(await readFile(db), before);
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});
