/** Store allowlisted, private playtest history in SQLite; never store headers or free-form logs. */
import { timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { knownEvents } from "./store.mjs";
import { historyToken } from "./feedback-wire.mjs";
import { commsCodes, voiceDurationCode } from "./comms-dashboard.mjs";
export { historyToken } from "./feedback-wire.mjs";

export const historyRetentionDays = 90;
export const maxHistoryBytes = 12_288;

export const usCountyNames = JSON.parse(
  readFileSync(new URL("./us-county-names.json", import.meta.url), "utf8"),
);

const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const browsers = new Set([
  "Meta in-app",
  "Instagram",
  "Google app",
  "DuckDuckGo",
  "Samsung Internet",
  "Edge",
  "Firefox",
  "Chromium",
  "Safari",
  "Other",
]);
const systems = new Set(["Android", "iOS", "Windows", "macOS", "Linux", "Other"]);
const frameScenes = new Set(["home", "lobby", "aim", "replay", "results"]);
const timingCodes = new Set([
  voiceDurationCode,
  ...["model", "panorama", "image", "video", "audio", "script", "style", "font"].flatMap((kind) =>
    ["request", "download"].map((phase) => `duration.load.asset-${kind}.${phase}`),
  ),
  ...["home", "lobby", "aim", "replay", "results"].map((key) => `duration.load.scene-${key}.ready`),
  ...["first-content", "dom-ready", "window-load"].map((key) => `duration.load.page.${key}`),
  ...Array.from(knownEvents)
    .filter((key) => key.startsWith("screen."))
    .map((key) => `duration.${key}.left`),
  ...["ready", "manual", "all-ready", "left"].map((key) => `duration.setup.${key}`),
  ...["location", "motion", "motion-reading", "camera"].flatMap((key) =>
    [
      "granted",
      "denied",
      "timeout",
      "unsupported",
      "unavailable",
      "no-camera",
      "busy",
      "cancelled",
      "no-reading",
      "no-response",
      "https",
      "pending",
      "ready",
    ].map((outcome) => `duration.permission.${key}.${outcome}`),
  ),
]);
const diagnosticCodes = [
  "gpu-lost",
  "gpu-restored",
  "bundle-load",
  "script-load",
  "style-load",
  "image-load",
  "media-load",
  "other-resource",
  "runtime-network",
  "runtime-security",
  "runtime-storage",
  "runtime-type",
  "runtime-other",
].map((key) => `diagnostic.${key}`);
const eventCodes = new Set([
  ...commsCodes,
  ...knownEvents,
  ...timingCodes,
  ...diagnosticCodes,
  "game.started",
  "session.visible",
  "session.hidden",
  ...["granted", "denied", "prompt", "unknown"].map(
    (state) => "permission.location.state-" + state,
  ),
  ...["requested", "granted", "denied", "timeout", "unavailable", "unsupported"].map(
    (s) => "permission.location." + s,
  ),
  ...["denied", "timeout", "interrupted", "unavailable", "insecure"].map(
    (s) => "permission.motion." + s,
  ),
  ...["denied", "busy", "no-camera", "unavailable"].map((s) => "permission.camera." + s),
]);
const object = (o) => o !== null && typeof o === "object" && !Array.isArray(o);
const major = (v) => Number.isInteger(v) && v >= 0 && v <= 999;
const matches = (re, v) => typeof v === "string" && re.test(v);

export function authorizedHistory(header, secret) {
  if (!historyToken(secret) || typeof header !== "string" || !header.startsWith("Bearer "))
    return false;
  const candidate = header.slice(7);
  return (
    candidate.length === secret.length &&
    historyToken(candidate) !== undefined &&
    timingSafeEqual(Buffer.from(candidate), Buffer.from(secret))
  );
}
function profile(value, privateTransport) {
  if (!object(value)) return;
  const { browser, browserMajor, os, osMajor, build, country, form, deviceType, usArea } = value;
  if (!browsers.has(browser) || !systems.has(os) || !major(browserMajor) || !major(osMajor)) return;
  if (!matches(/^(?:[a-f0-9]{7,64})?$/, build) || !matches(/^(?:[A-Z]{2})?$/, country)) return;
  if (form !== "installed" && form !== "tab") return;
  if (!["mobile", "tablet", "desktop"].includes(deviceType)) return;
  const validArea =
    privateTransport &&
    country === "US" &&
    matches(/^(?:[0-9]{2}|[0-9]{5})$/, usArea) &&
    Object.hasOwn(usCountyNames, usArea);
  return {
    browser,
    browserMajor,
    os,
    osMajor,
    build,
    country,
    form,
    deviceType,
    ...(validArea ? { usArea } : {}),
  };
}
function cleanTiming(sample, key) {
  if (!object(sample)) return;
  const { elapsedMs, visibleMs } = sample;
  const bound = key === voiceDurationCode ? 21_600_000 : 1_800_000;
  const safe = (ms) => Number.isInteger(ms) && ms >= 0 && ms <= bound && ms % 100 === 0;
  if (safe(elapsedMs) && safe(visibleMs) && visibleMs <= elapsedMs) return { elapsedMs, visibleMs };
}
function cleanFrames(sample) {
  if (!object(sample)) return;
  const { scene, fps, slowPercent, heapMiB } = sample;
  const within = (value, low, high) => Number.isInteger(value) && value >= low && value <= high;
  if (!frameScenes.has(scene) || !within(fps, 0, 240) || !within(slowPercent, 0, 100)) return;
  if (heapMiB !== undefined && (!within(heapMiB, 16, 8192) || heapMiB % 16 !== 0)) return;
  return { scene, fps, slowPercent, ...(heapMiB === undefined ? {} : { heapMiB }) };
}
function readEvent(event, privateTransport) {
  if (!object(event) || !matches(uuid, event.id) || !eventCodes.has(event.key)) return;
  const { id, key, game, mode, lobby } = event;
  if (
    lobby !== undefined &&
    (!privateTransport || key !== "session.visible" || game !== undefined || !matches(uuid, lobby))
  )
    return;
  const timing = timingCodes.has(key) ? cleanTiming(event.timing, key) : undefined;
  if (timingCodes.has(key) && !timing) return;
  const frames =
    key === "session.visible" && privateTransport ? cleanFrames(event.frames) : undefined;
  if (game === undefined && mode === undefined)
    return { id, key, game: null, mode: null, timing, lobby, ...(frames ? { frames } : {}) };
  if (matches(uuid, game) && (mode === "solo" || mode === "group"))
    return { id, key, game, mode, timing, ...(frames ? { frames } : {}) };
}
export function readHistory(value, { privateTransport = false } = {}) {
  if (
    !object(value) ||
    value.version !== 1 ||
    !matches(uuid, value.device) ||
    !matches(uuid, value.session)
  )
    return;
  const deviceProfile = profile(value.profile, privateTransport);
  if (
    !deviceProfile ||
    !Array.isArray(value.events) ||
    value.events.length === 0 ||
    value.events.length > 32
  )
    return;
  const events = value.events.map((event) => readEvent(event, privateTransport));
  if (events.some((event) => !event)) return;
  return { device: value.device, session: value.session, profile: deviceProfile, events };
}

export function prepareHistory(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS private_history (
      entry TEXT PRIMARY KEY, device TEXT NOT NULL, session TEXT NOT NULL,
      received INTEGER NOT NULL, code TEXT NOT NULL, game TEXT, mode TEXT,
      profile TEXT NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS private_live_lobbies (
      entry TEXT PRIMARY KEY, lobby TEXT NOT NULL, received INTEGER NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS private_session_timings (
      entry TEXT PRIMARY KEY, elapsed_ms INTEGER NOT NULL, visible_ms INTEGER NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS private_frame_samples (
      entry TEXT PRIMARY KEY, scene TEXT NOT NULL, fps INTEGER NOT NULL, slow_percent INTEGER NOT NULL, heap_mib INTEGER
    ) STRICT;
    CREATE TABLE IF NOT EXISTS private_install_totals (
      device TEXT PRIMARY KEY, played INTEGER NOT NULL, finished INTEGER NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS private_channel_totals (
      device TEXT NOT NULL, browser TEXT NOT NULL, browser_major INTEGER NOT NULL,
      os TEXT NOT NULL, os_major INTEGER NOT NULL, form TEXT NOT NULL, device_type TEXT NOT NULL,
      played INTEGER NOT NULL, finished INTEGER NOT NULL,
      PRIMARY KEY (device, browser, browser_major, os, os_major, form, device_type)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS private_match_totals (
      game TEXT PRIMARY KEY
    ) STRICT;
    CREATE INDEX IF NOT EXISTS private_history_date ON private_history(received);
    CREATE INDEX IF NOT EXISTS private_history_device ON private_history(device, received);
  `);
  const insert = db.prepare(`
    INSERT INTO private_history(entry, device, session, received, code, game, mode, profile)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(entry) DO NOTHING
  `);
  const insertLiveLobby = db.prepare("INSERT INTO private_live_lobbies VALUES (?, ?, ?)");
  const expireLiveLobbies = db.prepare("DELETE FROM private_live_lobbies WHERE received < ?");
  const countInstall = db.prepare(`
    INSERT INTO private_install_totals(device, played, finished) VALUES (?, ?, ?)
    ON CONFLICT(device) DO UPDATE SET played = MAX(played, excluded.played), finished = MAX(finished, excluded.finished)
  `);
  const countChannel = db.prepare(`
    INSERT INTO private_channel_totals VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(device,browser,browser_major,os,os_major,form,device_type)
    DO UPDATE SET played = MAX(played, excluded.played), finished = MAX(finished, excluded.finished)
  `);
  const countMatch = db.prepare(
    "INSERT INTO private_match_totals(game) VALUES (?) ON CONFLICT(game) DO NOTHING",
  );
  const insertTiming = db.prepare(`
    INSERT INTO private_session_timings(entry, elapsed_ms, visible_ms) VALUES (?, ?, ?)
    ON CONFLICT(entry) DO NOTHING
  `);
  const insertFrames = db.prepare("INSERT INTO private_frame_samples VALUES (?, ?, ?, ?, ?)");
  const expireFrames = db.prepare(
    "DELETE FROM private_frame_samples WHERE entry IN (SELECT entry FROM private_history WHERE received < ?)",
  );
  const expireTimings = db.prepare(
    "DELETE FROM private_session_timings WHERE entry IN (SELECT entry FROM private_history WHERE received < ?)",
  );
  const expire = db.prepare("DELETE FROM private_history WHERE received < ?");
  const expireAt = (now) => now - historyRetentionDays * 86_400_000;
  let expiredOn = -1;
  return {
    save(history, now = Date.now()) {
      db.exec("BEGIN IMMEDIATE");
      try {
        const day = Math.floor(now / 86_400_000);
        if (day !== expiredOn) {
          const cutoff = expireAt(now);
          expireTimings.run(cutoff);
          expireFrames.run(cutoff);
          expire.run(cutoff);
        }
        expireLiveLobbies.run(now - 90_000);
        const played = history.events.some(({ game }) => game !== null);
        const finished = history.events.some(
          ({ game, key }) => game !== null && key === "match.completed",
        );
        countInstall.run(history.device, Number(played), Number(finished));
        const { browser, browserMajor, os, osMajor, form, deviceType } = history.profile;
        countChannel.run(
          history.device,
          browser,
          browserMajor,
          os,
          osMajor,
          form,
          deviceType,
          Number(played),
          Number(finished),
        );
        for (const event of history.events) {
          if (event.game && event.key === "game.started") countMatch.run(event.game);
          const inserted = insert.run(
            event.id,
            history.device,
            history.session,
            now,
            event.key,
            event.game,
            event.mode,
            JSON.stringify(history.profile),
          );
          if (inserted.changes === 1 && event.lobby)
            insertLiveLobby.run(event.id, event.lobby, now);
          if (inserted.changes === 1 && event.timing) {
            insertTiming.run(event.id, event.timing.elapsedMs, event.timing.visibleMs);
          }
          if (inserted.changes === 1 && event.frames) {
            const { scene, fps, slowPercent, heapMiB } = event.frames;
            insertFrames.run(event.id, scene, fps, slowPercent, heapMiB ?? null);
          }
        }
        db.exec("COMMIT");
        expiredOn = day;
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
  };
}

function readPrivate(dbPath, callback, fallback) {
  let db;
  try {
    db = new DatabaseSync(dbPath, { readOnly: true });
    db.exec("PRAGMA busy_timeout=750");
    return callback(db);
  } catch {
    return fallback;
  } finally {
    db?.close();
  }
}

export function readHistoryDashboard(dbPath, now, device, game, page = 1) {
  const since = now - historyRetentionDays * 86_400_000;
  return readPrivate(
    dbPath,
    (db) => {
      if (matches(uuid, game)) {
        const players = db
          .prepare(
            `
        WITH plays AS (
          SELECT device, MIN(received) AS first, MAX(received) AS last,
            MAX(rowid) AS latest, MAX(mode) AS mode, SUM(code = 'round.fired') AS shots,
            MAX(code = 'match.completed') AS complete
          FROM private_history WHERE game = ? AND received >= ? GROUP BY device
        )
        SELECT plays.*, current.profile FROM plays JOIN private_history AS current ON current.rowid = plays.latest
        ORDER BY first LIMIT 250
      `,
          )
          .all(game, since);
        const rounds = db
          .prepare(
            `
          SELECT device, session, code, COUNT(*) AS count FROM private_history
          WHERE game = ? AND received >= ? AND code GLOB 'round.[0-9]*.*'
          GROUP BY device, session, code
        `,
          )
          .all(game, since);
        return { players, rounds };
      }
      if (matches(uuid, device)) {
        const timeline = db
          .prepare(
            `
        SELECT entry, received, code, game, mode, session, profile FROM private_history
        WHERE device = ? AND received >= ? AND code NOT LIKE 'session.%' ORDER BY received DESC, rowid DESC LIMIT 101 OFFSET ?
      `,
          )
          .all(device, since, (page - 1) * 100);
        const hasTiming = db
          .prepare("SELECT name FROM sqlite_master WHERE name = 'private_session_timings'")
          .get();
        if (hasTiming) {
          const time = db.prepare(
            "SELECT elapsed_ms, visible_ms FROM private_session_timings WHERE entry = ?",
          );
          for (const event of timeline) {
            if (event.code.startsWith("duration.")) Object.assign(event, time.get(event.entry));
          }
        }
        const games = db
          .prepare(
            `
        SELECT game, MAX(received) AS latest, MAX(mode) AS mode,
               SUM(code = 'round.fired') AS shots, MAX(code = 'match.completed') AS complete,
               COUNT(*) AS events
        FROM private_history WHERE device = ? AND received >= ? AND game IS NOT NULL
        GROUP BY game ORDER BY latest DESC LIMIT 100
      `,
          )
          .all(device, since);
        const latest = db
          .prepare(
            `
          SELECT profile FROM private_history WHERE device = ? AND received >= ?
          ORDER BY received DESC, rowid DESC LIMIT 1
        `,
          )
          .get(device, since)?.profile;
        const locationProfile = db
          .prepare(
            `
          SELECT profile FROM private_history WHERE device = ? AND received >= ?
           AND COALESCE(json_extract(profile, '$.country'), '') != ''
          ORDER BY received DESC, rowid DESC LIMIT 1
        `,
          )
          .get(device, since)?.profile;
        return {
          timeline: timeline.slice(0, 100),
          games,
          latest,
          locationProfile,
          older: timeline.length > 100,
        };
      }
      const devices = db
        .prepare(
          `
      WITH totals AS (
        SELECT device, MAX(rowid) AS latest, MIN(received) AS first, MAX(received) AS last,
          COUNT(DISTINCT game) AS games, COUNT(DISTINCT session) AS sessions,
          SUM(code LIKE 'permission.%' AND code NOT IN ('permission.location.requested', 'permission.location.granted') AND code NOT LIKE 'permission.location.state-%'
            OR code LIKE 'error.%') AS errors
        FROM private_history WHERE received >= ? GROUP BY device
      )
      SELECT totals.*, profile,
        (SELECT profile FROM private_history
          WHERE device = totals.device AND received >= totals.first
            AND COALESCE(json_extract(profile, '$.country'), '') != ''
          ORDER BY received DESC, rowid DESC LIMIT 1) AS location_profile,
        (SELECT code FROM private_history
          WHERE device = totals.device AND (code LIKE 'screen.%' OR code LIKE 'exit.%')
          ORDER BY received DESC, rowid DESC LIMIT 1) AS current
      FROM totals JOIN private_history ON private_history.rowid = totals.latest
      ORDER BY totals.last DESC LIMIT 250
    `,
        )
        .all(since);
      const stats = db
        .prepare(
          `
      SELECT COUNT(*) AS visited, COALESCE(SUM(played), 0) AS played,
        COALESCE(SUM(finished), 0) AS finished, (SELECT COUNT(*) FROM private_match_totals) AS games
      FROM private_install_totals
    `,
        )
        .get();
      const cohorts = db
        .prepare(
          `
      SELECT browser, browser_major, os, os_major, form, device_type, COUNT(*) AS visited,
        SUM(played) AS played, SUM(finished) AS finished
      FROM private_channel_totals GROUP BY browser, browser_major, os, os_major, form, device_type
      ORDER BY visited DESC, browser, browser_major DESC, os, os_major DESC, form LIMIT 500
    `,
        )
        .all();
      const browsers = db
        .prepare(
          `
      SELECT browser, COUNT(*) AS visited, SUM(played) AS played, SUM(finished) AS finished
      FROM (
        SELECT browser, device, MAX(played) AS played, MAX(finished) AS finished
        FROM private_channel_totals GROUP BY browser, device
      )
      GROUP BY browser ORDER BY visited DESC, browser
    `,
        )
        .all();
      const live = currentSessions(db, now);
      const recentGames = db
        .prepare(
          `
        SELECT game, MIN(received) AS first, MAX(received) AS last,
          COUNT(DISTINCT device) AS players, MAX(mode = 'group') AS multiplayer,
          MAX(code = 'match.completed') AS complete
        FROM private_history
        WHERE received >= ? AND game IS NOT NULL AND code != 'session.hidden'
        GROUP BY game
        HAVING SUM(code = 'game.started' OR code = 'round.fired' OR code = 'match.completed') > 0
        ORDER BY last DESC, game
        LIMIT 25
      `,
        )
        .all(since);
      return { devices, stats, cohorts, browsers, live, recentGames };
    },
    {},
  );
}

function currentSessions(db, now) {
  const fresh = `
    WITH freshest AS (
      SELECT MAX(rowid) AS rowid FROM private_history
      WHERE received >= ? AND code IN ('session.visible', 'session.hidden')
      GROUP BY session
    ), active AS (
      SELECT activity.* FROM freshest JOIN private_history AS activity ON activity.rowid = freshest.rowid
      WHERE activity.code = 'session.visible'
    )
  `;
  const cutoff = now - 90_000;
  const counts = db
    .prepare(
      fresh +
        `
    SELECT COUNT(DISTINCT device) AS devices, COUNT(DISTINCT game) AS games FROM active
  `,
    )
    .get(cutoff);
  const groups = db
    .prepare(
      fresh +
        `
    SELECT game, MAX(mode) AS mode, COUNT(DISTINCT device) AS players FROM active
    WHERE game IS NOT NULL GROUP BY game ORDER BY players DESC, game LIMIT 100
  `,
    )
    .all(cutoff);
  const lobbyTable = db
    .prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'private_live_lobbies'")
    .get();
  const lobbies = lobbyTable
    ? db
        .prepare(
          fresh +
            `
    SELECT COUNT(DISTINCT lobby) AS lobbies FROM active JOIN private_live_lobbies USING (entry)
  `,
        )
        .get(cutoff).lobbies
    : 0;
  return { ...counts, lobbies, groups };
}

/** Earliest persisted visible session about to age out of the live window. */
export function nextLiveExpiry(dbPath, now) {
  return readPrivate(
    dbPath,
    (db) =>
      db
        .prepare(
          `
    WITH fresh AS (
      SELECT MAX(rowid) AS rowid FROM private_history
      WHERE received >= ? AND code IN ('session.visible', 'session.hidden')
      GROUP BY session
    )
    SELECT MIN(active.received) + 90001 AS expiry
    FROM fresh JOIN private_history AS active ON active.rowid = fresh.rowid
    WHERE active.code = 'session.visible'
  `,
        )
        .get(now - 90_000)?.expiry,
    undefined,
  );
}

export function readFeedbackDashboard(dbPath) {
  return readPrivate(
    dbPath,
    (db) =>
      db
        .prepare(
          `
    SELECT id, saved_at, category, summary, description, diagnostics, screenshot_jpeg IS NOT NULL AS screenshot
    FROM feedback_reports ORDER BY saved_at DESC LIMIT 100
  `,
        )
        .all(),
    [],
  );
}

export function readReportAttachment(dbPath, id) {
  if (typeof id !== "string" || !uuid.test(id)) return;
  return readPrivate(
    dbPath,
    (db) =>
      db.prepare("SELECT screenshot_jpeg AS jpeg FROM feedback_reports WHERE id = ?").get(id)?.jpeg,
    undefined,
  );
}

export function readTimingDashboard(dbPath, start, end) {
  return readPrivate(
    dbPath,
    (db) =>
      db
        .prepare(
          `
    SELECT h.code, COUNT(*) AS samples,
      ROUND(AVG(t.elapsed_ms)) AS elapsed, ROUND(AVG(t.visible_ms)) AS visible,
      MAX(t.elapsed_ms) AS slowest
    FROM private_session_timings t INNER JOIN private_history h ON t.entry = h.entry
    WHERE h.received BETWEEN ? AND ? AND h.code != ?
    GROUP BY h.code ORDER BY h.code
  `,
        )
        .all(start, end, voiceDurationCode),
    [],
  );
}

export function readFrameDashboard(dbPath, start, end) {
  return readPrivate(
    dbPath,
    (db) =>
      db
        .prepare(
          `
        SELECT f.scene,
          COALESCE(NULLIF(json_extract(h.profile, '$.build'), ''), 'Unknown') AS build,
          json_extract(h.profile, '$.browser') AS browser,
          COUNT(*) AS samples, ROUND(AVG(f.fps)) AS fps, MIN(f.fps) AS lowest,
          ROUND(AVG(f.slow_percent)) AS slow, ROUND(AVG(f.heap_mib)) AS heap,
          MAX(f.heap_mib) AS peak_heap, COUNT(f.heap_mib) AS heap_samples
        FROM private_frame_samples f INNER JOIN private_history h ON f.entry = h.entry
        WHERE h.received BETWEEN ? AND ?
        GROUP BY f.scene, build, browser
        ORDER BY f.scene, samples DESC, build, browser LIMIT 150
      `,
        )
        .all(start, end),
    [],
  );
}

export function readFailureDashboard(dbPath, start, end) {
  return readPrivate(
    dbPath,
    (db) =>
      db
        .prepare(
          `
    SELECT h.device, h.received, h.code, h.profile,
      (SELECT step.code FROM private_history step
       WHERE step.session = h.session AND step.code LIKE 'screen.%'
          AND step.rowid <= h.rowid ORDER BY step.rowid DESC LIMIT 1) AS screen
    FROM private_history h
    WHERE h.received BETWEEN ? AND ? AND
      (h.code LIKE 'permission.%.denied' OR h.code LIKE 'permission.%.timeout'
       OR h.code LIKE 'permission.%.unavailable' OR h.code LIKE 'permission.%.unsupported'
       OR h.code LIKE 'permission.%.insecure' OR h.code LIKE 'permission.%.interrupted'
       OR h.code LIKE 'permission.%.busy' OR h.code LIKE 'permission.%.no-camera'
       OR h.code LIKE 'diagnostic.%' OR h.code = 'error.startup')
    ORDER BY h.received DESC, h.rowid DESC LIMIT 100
  `,
        )
        .all(start, end),
    [],
  );
}

/** Count games once, not once per reporting player. */
export function readGameTrendRows(dbPath, start, end) {
  return readPrivate(
    dbPath,
    (db) =>
      db
        .prepare(
          `
    WITH games AS (
      SELECT game, MIN(CASE WHEN code = 'game.started' THEN received END) AS started,
        MIN(CASE WHEN code = 'match.completed' THEN received END) AS completed,
        MAX(mode = 'group') AS multiplayer
      FROM private_history
      WHERE game IS NOT NULL AND received <= ? AND code IN ('game.started', 'match.completed')
      GROUP BY game
    ), events AS (
      SELECT 'game.started' AS event, started AS at FROM games WHERE started >= ?
      UNION ALL SELECT 'match.completed', completed FROM games WHERE completed >= ?
      UNION ALL SELECT 'game.multiplayer', started FROM games WHERE started >= ? AND multiplayer
    )
    SELECT event, at, COUNT(*) AS count FROM events GROUP BY event, at
  `,
        )
        .all(end, start, start, start),
    [],
  );
}

/** Use the same allowlist for private dashboard rollups without exposing raw history. */
export function readPrivateEventRows(dbPath, start, end) {
  return readPrivate(
    dbPath,
    (db) =>
      db
        .prepare(
          `
    SELECT code AS event, received AS at, COUNT(*) AS count
    FROM private_history
    WHERE received BETWEEN ? AND ? AND (code NOT LIKE 'duration.%' OR code = 'duration.load.page.dom-ready')
      AND code NOT LIKE 'permission.%' AND code NOT LIKE 'diagnostic.%'
      AND code NOT LIKE 'session.%'
    GROUP BY code, received
  `,
        )
        .all(start, end)
        .filter(({ event }) => knownEvents.has(event) || event === "duration.load.page.dom-ready"),
    [],
  );
}
