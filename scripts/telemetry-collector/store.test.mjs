/** Redact malformed data and make persisted totals restart-safe without raw packets. */
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { cleanTotals, openStore } from "./store.mjs";

test("allow only valid fixed counter names and bounded positive integers", () => {
  assert.deepEqual(
    cleanTotals(
      JSON.stringify({
        "screen.home": 4,
        "round.fired": 0,
        "exit.controller": -1,
        "screen.lobby": 1.5,
        "screen.aim": 1_000_000_001,
        "error.network": "1",
        "error.runtime": 3,
        "error.other": { raw: "stripped" },
        "round.fired.player-private": 9,
        "not.a.counter": 26,
      }),
    ),
    { "screen.home": 4, "round.fired": 0, "error.runtime": 3 },
  );
  for (const bogus of ["", null, "[]", "[1,2]", "no", "{unclosed:", " ".repeat(4100)]) {
    assert.deepEqual(cleanTotals(bogus), {});
  }
});

test("checkpoint deltas once, persist across restart, and separate deployments", async () => {
  const directory = await mkdtemp(join(tmpdir(), "gopher-store-test-"));
  const path = join(directory, "collector.sqlite");
  const firstHour = Date.parse("2026-12-06T12:05:20Z");
  const secondHour = firstHour + 3_600_000;
  const first = openStore(path, "example-one");
  try {
    assert.equal(first.checkpoint('{"round.fired":4}', firstHour), 4);
    assert.equal(first.checkpoint('{"round.fired":4}', firstHour), 0);
    assert.equal(first.checkpoint('{"round.fired":3}', firstHour), 0);
    first.close();
    const reopened = openStore(path, "example-one");
    try {
      assert.deepEqual(reopened.read(), { "round.fired": 4 });
      assert.equal(reopened.checkpoint('{"round.fired":6,"error.startup":1}', secondHour), 3);
      assert.deepEqual(reopened.read(), { "error.startup": 1, "round.fired": 6 });
      assert.deepEqual(
        reopened.hours().map((row) => [row.hour_utc, row.event, row.count]),
        [
          ["2026-12-06T12:00:00Z", "round.fired", 4],
          ["2026-12-06T13:00:00Z", "error.startup", 1],
          ["2026-12-06T13:00:00Z", "round.fired", 2],
        ],
      );
      const separate = openStore(path, "example-two");
      try {
        assert.deepEqual(separate.read(), {});
      } finally {
        separate.close();
      }
    } finally {
      reopened.close();
    }
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
