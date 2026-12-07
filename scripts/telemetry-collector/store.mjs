/** Persist only fixed telemetry counters and their hourly aggregate deltas. */
import { DatabaseSync } from "node:sqlite";

export const storageKey = "gopher.telemetry.collector.v1";
const maxValue = 1_000_000_000;
const knownScreens = [
  "home",
  "setup",
  "lobby",
  "aim",
  "replay",
  "standings",
  "results",
  "guide",
  "settings",
  "diagnostics",
  "controller",
  "calibration",
  "aim-globe",
  "faq",
];
const knownCostumes = [
  "classic",
  "pilot",
  "engineer",
  "scientist",
  "cowboy",
  "viking",
  "ninja",
  "astronaut",
  "wizard",
  "robot",
  "plumber",
  "ballerina",
  "football-player",
  "explorer",
  "chef",
  "artist",
  "gamer",
  "medic",
  "pirate",
  "athlete",
];
const roundActions = ["reached", "fired", "completed", "exit"];
export const knownEvents = new Set([
  ...knownScreens.flatMap((screen) => ["screen." + screen, "exit." + screen]),
  "room.joined",
  "round.fired",
  "round.completed",
  "match.completed",
  "match.restarted",
  ...Array.from({ length: 10 }, (_, index) =>
    roundActions.map((action) => `round.${index + 1}.${action}`),
  ).flat(),
  ...knownCostumes.map((costume) => "costume." + costume),
  "feature.video-started",
  "feature.video-finished",
  "feature.guide-started",
  "feature.guide-finished",
  "feature.update-check",
  "feature.recovery-diagnostics",
  "feature.diagnostics-refresh",
  "feature.network-sample",
  "feature.compass-calibrated",
  "error.startup",
  "error.network",
  "error.graphics",
  "error.runtime",
  "error.other",
]);

export function cleanTotals(snapshot) {
  if (typeof snapshot !== "string" || snapshot.length > 4096) return {};
  let raw;
  try {
    raw = JSON.parse(snapshot);
  } catch {
    return {};
  }
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) return {};
  return Object.fromEntries(
    Object.entries(raw).filter(
      ([key, count]) =>
        knownEvents.has(key) && Number.isSafeInteger(count) && count >= 0 && count <= maxValue,
    ),
  );
}

export function openStore(path, source) {
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA busy_timeout = 5000;
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS telemetry_totals (
      source TEXT NOT NULL,
      event TEXT NOT NULL,
      count INTEGER NOT NULL CHECK (count >= 0),
      PRIMARY KEY (source, event)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS telemetry_quarters (
      source TEXT NOT NULL, utc_ms INTEGER NOT NULL, event TEXT NOT NULL,
      count INTEGER NOT NULL CHECK (count >= 0),
      PRIMARY KEY (source, utc_ms, event)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS telemetry_hourly (
      source TEXT NOT NULL,
      hour_utc TEXT NOT NULL,
      event TEXT NOT NULL,
      count INTEGER NOT NULL CHECK (count >= 0),
      PRIMARY KEY (source, hour_utc, event)
    ) STRICT;
  `);
  const all = db.prepare(
    "SELECT event, count FROM telemetry_totals WHERE source = ? ORDER BY event",
  );
  const total = db.prepare(`
    INSERT INTO telemetry_totals(source, event, count) VALUES (?, ?, ?)
    ON CONFLICT(source,event) DO UPDATE SET count = excluded.count
  `);
  const bucket = db.prepare(`
    INSERT INTO telemetry_hourly(source, hour_utc, event, count) VALUES (?, ?, ?, ?)
    ON CONFLICT(source,hour_utc,event) DO UPDATE SET count = count + excluded.count
  `);
  const quarter = db.prepare(`
    INSERT INTO telemetry_quarters(source, utc_ms, event, count) VALUES (?, ?, ?, ?)
    ON CONFLICT(source,utc_ms,event) DO UPDATE SET count = count + excluded.count
  `);
  const trim = db.prepare("DELETE FROM telemetry_quarters WHERE source = ? AND utc_ms < ?");
  let prunedDay = -1;
  const read = () => Object.fromEntries(all.all(source).map(({ event, count }) => [event, count]));
  return {
    read,
    checkpoint(snapshot, now = Date.now()) {
      const safe = cleanTotals(snapshot);
      if (!Object.keys(safe).length) return 0;
      const hour = new Date(now).toISOString().slice(0, 13) + ":00:00Z";
      db.exec("BEGIN IMMEDIATE");
      try {
        const previous = read();
        const today = Math.floor(now / 86_400_000);
        if (prunedDay !== today) trim.run(source, now - 10 * 86_400_000);
        const start = Math.floor(now / 900_000) * 900_000;
        let added = 0;
        for (const [event, count] of Object.entries(safe)) {
          const delta = count - (previous[event] ?? 0);
          if (delta <= 0) continue;
          bucket.run(source, hour, event, delta);
          quarter.run(source, start, event, delta);
          total.run(source, event, count);
          added += delta;
        }
        db.exec("COMMIT");
        prunedDay = today;
        return added;
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
    hours() {
      return db
        .prepare(
          `
        SELECT hour_utc, event, count FROM telemetry_hourly WHERE source = ? ORDER BY hour_utc, event
      `,
        )
        .all(source);
    },
    close() {
      db.close();
    },
  };
}
