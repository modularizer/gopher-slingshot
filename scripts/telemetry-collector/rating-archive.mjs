/** Local archive of rating summaries observed by an ordinary, optional browser peer. */
import { existsSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

const step = 300_000;
const day = 288;
const retention = 180 * day;
const maxBatch = 256;
const largest = 300_000;

function integer(value, lo, hi) {
  return Number.isSafeInteger(value) && value >= lo && value <= hi;
}

function scoreDetails(raw) {
  if (!raw || !integer(raw.best, 0, 1000)) return null;
  const { best, meanMissMeters, meanBearingErrorDeg, meanRangeErrorMeters } = raw;
  if (meanMissMeters !== null && !integer(meanMissMeters, 0, 21_000_000)) return null;
  if (meanBearingErrorDeg !== null && !integer(meanBearingErrorDeg, 0, 180)) return null;
  if (meanRangeErrorMeters !== null && !integer(meanRangeErrorMeters, 0, 1_000_000_000))
    return null;
  return { best, meanMissMeters, meanBearingErrorDeg, meanRangeErrorMeters };
}

function decode(row, now) {
  const current = Math.floor(now / step);
  const rating = row?.rating;
  if (!integer(row?.period, current - 28 * day, current + 1) || rating?.v !== 1) return;
  if (typeof rating.profile !== "string" || !/^[a-f0-9]{32}$/.test(rating.profile)) return;
  if (!integer(rating.shots, 1, 100_000) || (rating.shots !== 1 && rating.shots % 5 !== 0)) return;
  if (!integer(rating.rating, 0, 1000)) return;
  return {
    period: row.period,
    profile: rating.profile,
    shots: rating.shots,
    rating: rating.rating,
    version: rating.v,
    details: scoreDetails(row.details),
  };
}

export function openRatingArchive(path, source) {
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA busy_timeout = 1000;
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS mesh_rating_history (
      source TEXT NOT NULL, profile TEXT NOT NULL, version INTEGER NOT NULL,
      day INTEGER NOT NULL, period INTEGER NOT NULL, shots INTEGER NOT NULL, rating INTEGER NOT NULL, details TEXT,
      PRIMARY KEY(source, profile, version, day)
    ) STRICT;
    CREATE INDEX IF NOT EXISTS mesh_rating_history_by_period ON mesh_rating_history(source, period DESC);
  `);
  if (
    !db
      .prepare("PRAGMA table_info(mesh_rating_history)")
      .all()
      .some(({ name }) => name === "details")
  )
    db.exec("ALTER TABLE mesh_rating_history ADD COLUMN details TEXT");
  const save = db.prepare(`
    INSERT INTO mesh_rating_history(source, profile, version, day, period, shots, rating, details) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(source, profile, version, day) DO UPDATE SET
      period = excluded.period, shots = excluded.shots, rating = excluded.rating, details = excluded.details
    WHERE excluded.period > period OR (excluded.period = period AND (
      excluded.shots > shots OR (excluded.shots = shots AND (
        excluded.rating > rating OR (excluded.rating = rating AND details IS NULL AND excluded.details IS NOT NULL)
      ))
    ))
  `);
  const expire = db.prepare("DELETE FROM mesh_rating_history WHERE source = ? AND period < ?");
  const trim = db.prepare(`DELETE FROM mesh_rating_history
    WHERE rowid IN (SELECT rowid FROM mesh_rating_history WHERE source = ?
      ORDER BY period DESC, rowid DESC LIMIT -1 OFFSET ?)`);
  let lastCleanup = 0;
  return {
    record(rows, now = Date.now()) {
      if (!Array.isArray(rows) || rows.length === 0 || rows.length > maxBatch) return 0;
      const cleaned = rows.map((row) => decode(row, now)).filter(Boolean);
      if (!cleaned.length) return 0;
      db.exec("BEGIN");
      try {
        let count = 0;
        for (const { period, profile, version, shots, rating, details } of cleaned)
          count += Number(
            save.run(
              source,
              profile,
              version,
              Math.floor(period / day),
              period,
              shots,
              rating,
              details === null ? null : JSON.stringify(details),
            ).changes,
          );
        if (now - lastCleanup >= step) {
          expire.run(source, Math.floor(now / step) - retention);
          trim.run(source, largest);
          lastCleanup = now;
        }
        db.exec("COMMIT");
        return count;
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
    close() {
      db.close();
    },
  };
}

export function readRatingArchive(path, source) {
  const empty = { profiles: 0, snapshots: 0, latest: [] };
  if (!existsSync(path)) return empty;
  const db = new DatabaseSync(path, { readOnly: true });
  db.exec("PRAGMA busy_timeout = 1000");
  try {
    if (!db.prepare("SELECT name FROM sqlite_schema WHERE name = 'mesh_rating_history'").get())
      return empty;
    const totals = db
      .prepare(
        "SELECT COUNT(DISTINCT profile) AS profiles, COUNT(*) AS snapshots FROM mesh_rating_history WHERE source = ?",
      )
      .get(source);
    const haveDetails = db
      .prepare("PRAGMA table_info(mesh_rating_history)")
      .all()
      .some(({ name }) => name === "details");
    const latest = db
      .prepare(
        `
      SELECT profile, version, period, shots, rating, ${haveDetails ? "details" : "NULL AS details"} FROM mesh_rating_history AS a
      WHERE source = ? AND NOT EXISTS (
        SELECT 1 FROM mesh_rating_history AS newer
        WHERE newer.source = a.source AND newer.profile = a.profile
          AND (newer.period > a.period OR (newer.period = a.period AND newer.version > a.version))
      )
      ORDER BY period DESC, profile LIMIT 100
    `,
      )
      .all(source);
    return {
      ...totals,
      latest: latest.map(({ period, details, ...row }) => ({
        ...row,
        at: period * step,
        ...(details && { details: JSON.parse(details) }),
      })),
    };
  } finally {
    db.close();
  }
}
