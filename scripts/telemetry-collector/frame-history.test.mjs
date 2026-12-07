/** Exercise validation and date/build summaries on a disposable collector database. */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { frameView } from "./history-dashboard.mjs";
import { prepareHistory, readFrameDashboard, readHistory } from "./history-store.mjs";

function batch(build, browser, frames, scene = "aim") {
  return {
    version: 1,
    device: randomUUID(),
    session: randomUUID(),
    profile: {
      os: "iOS",
      osMajor: 18,
      browser,
      browserMajor: 18,
      form: "tab",
      deviceType: "mobile",
      build,
      country: "",
    },
    events: [{ id: randomUUID(), key: "session.visible", frames: { scene, ...frames } }],
  };
}
const safe = { privateTransport: true };

test("frame samples require encrypted ingestion and validated measurements", () => {
  const valid = batch("abcdef123", "Safari", { fps: 30, slowPercent: 4 });
  assert.equal(readHistory(valid)?.events[0].frames, undefined);
  assert.deepEqual(readHistory(valid, safe)?.events[0].frames, {
    scene: "aim",
    fps: 30,
    slowPercent: 4,
  });
  for (const bad of [
    { fps: 241, slowPercent: 1 },
    { fps: -1, slowPercent: 1 },
    { fps: 60, slowPercent: 101 },
    { fps: 60, slowPercent: 0, heapMiB: 33 },
    { fps: 60, slowPercent: 0, heapMiB: -16 },
  ])
    assert.equal(readHistory(batch("abcdef123", "Safari", bad), safe)?.events[0].frames, undefined);
});

test("collector stores FPS separately, groups by build, and represents absent heap as not reported", async () => {
  const scratch = await mkdtemp(join(tmpdir(), "gopher-frames-"));
  const path = join(scratch, "frames.sqlite");
  const db = new DatabaseSync(path);
  const history = prepareHistory(db);
  const now = 1_800_000_000_000;
  function save(build, browser, frames, when = now) {
    const incoming = readHistory(batch(build, browser, frames), safe);
    assert.ok(incoming);
    history.save(incoming, when);
    history.save(incoming, when); // Duplicates of an event are not new samples.
  }
  try {
    save("abcdef123", "Safari", { fps: 30, slowPercent: 20 });
    save("abcdef123", "Safari", { fps: 60, slowPercent: 0 });
    save("123abc456", "Chromium", { fps: 53, slowPercent: 5, heapMiB: 96 });
    save("abcdef123", "Safari", { fps: 60, slowPercent: 0 }, now + 30000);
    const rows = readFrameDashboard(path, now - 1, now + 1);
    assert.equal(rows.length, 2);
    assert.deepEqual(
      { ...rows[0] },
      {
        scene: "aim",
        build: "abcdef123",
        browser: "Safari",
        samples: 2,
        fps: 45,
        lowest: 30,
        slow: 10,
        heap: null,
        peak_heap: null,
        heap_samples: 0,
      },
    );
    assert.equal(rows[1].heap, 96);
    const page = frameView(rows);
    assert.match(page, /abcdef123/);
    assert.match(page, /Not reported/);
    assert.match(page, /96 \/ 96 MiB/);
  } finally {
    db.close();
    await rm(scratch, { recursive: true, force: true });
  }
});
