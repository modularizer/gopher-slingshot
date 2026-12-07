/** Read-only, bounded query recipes for the local Gopher collector. */
import { DatabaseSync } from "node:sqlite";

const day = 86_400_000;
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const failure = `(
  code LIKE 'error.%' OR
  code IN ('diagnostic.gpu-lost', 'diagnostic.bundle-load', 'diagnostic.script-load',
    'diagnostic.style-load', 'diagnostic.image-load', 'diagnostic.media-load',
    'diagnostic.other-resource') OR code LIKE 'diagnostic.runtime-%' OR
  (code LIKE 'permission.%' AND
   (code LIKE '%.denied' OR code LIKE '%.timeout' OR code LIKE '%.unavailable' OR
    code LIKE '%.unsupported' OR code LIKE '%.insecure' OR code LIKE '%.interrupted' OR
    code LIKE '%.busy' OR code LIKE '%.no-camera' OR code LIKE '%.no-reading'))
)`;
const profile = `json_extract(profile, '$.build') AS build,
  json_extract(profile, '$.browser') AS browser, json_extract(profile, '$.browserMajor') AS browser_major,
  json_extract(profile, '$.os') AS os, json_extract(profile, '$.osMajor') AS os_major,
  json_extract(profile, '$.form') AS form, json_extract(profile, '$.deviceType') AS device_type`;

const usage = `Usage: owner-query.mjs <overview|devices|games|timeline|failures|timings|cohorts|feedback-meta>
[--days 1..90] [--limit 1..100] [--device UUID | --game UUID] [--match text]

Defaults: last 7 days, at most 25 rows (UTC). overview's distinct install/game
totals are all-time. --match finds a literal substring in code, build, browser
or OS. timeline requires exactly one ID. cohorts and feedback-meta use no
install, game, or match filters. No SQL, database paths, or attachments accepted.`;

function integer(value, max) {
  if (!/^\d+$/.test(value) || Number(value) < 1 || Number(value) > max)
    throw new Error(`Expected an integer between 1 and ${max}.`);
  return Number(value);
}

function parse(args) {
  const [view, ...flags] = args;
  const names = [
    "overview",
    "devices",
    "games",
    "timeline",
    "failures",
    "timings",
    "cohorts",
    "feedback-meta",
  ];
  if (!names.includes(view) || flags.length % 2) throw new Error(usage);
  const options = { view, days: 7, limit: 25, device: null, game: null, match: "" };
  const seen = new Set();
  for (let i = 0; i < flags.length; i += 2) {
    const name = flags[i].slice(2);
    const value = flags[i + 1];
    if (
      !["days", "limit", "device", "game", "match"].includes(name) ||
      flags[i] !== "--" + name ||
      seen.has(name) ||
      !value ||
      value.startsWith("--")
    )
      throw new Error(usage);
    seen.add(name);
    if (name === "days" || name === "limit")
      options[name] = integer(value, name === "days" ? 90 : 100);
    else if (name === "match") {
      if (value.length > 80) throw new Error("Use a match string of at most 80 characters.");
      options.match = value;
    } else {
      if (!uuid.test(value))
        throw new Error("Use a full install or game UUID from a query result.");
      options[name] = value.toLowerCase();
    }
  }
  if ((options.device && options.game) || (view === "timeline" && !options.device && !options.game))
    throw new Error("A timeline needs exactly one of --device or --game.");
  if (
    ["overview", "cohorts", "feedback-meta"].includes(view) &&
    (options.device || options.game || options.match)
  )
    throw new Error("This view does not accept device, game, or match filters.");
  return options;
}

const sql = {
  devices: `
    WITH recent AS (
      SELECT *, ROW_NUMBER() OVER(PARTITION BY device ORDER BY received DESC, rowid DESC) AS rank
      FROM private_history h WHERE #window
    ), stats AS (
      SELECT device, MAX(received) AS last_seen_ms, COUNT(DISTINCT session) AS sessions,
        COUNT(DISTINCT game) AS games, SUM(${failure}) AS failures
      FROM recent GROUP BY device
    )
    SELECT device, last_seen_ms, sessions, games, failures, ${profile}
    FROM stats JOIN recent USING(device) WHERE recent.rank = 1
    ORDER BY last_seen_ms DESC LIMIT $limit`,
  games: `
    SELECT game, MAX(mode) AS mode, COUNT(DISTINCT device) AS observed_installs,
      MIN(received) AS first_seen_ms, MAX(received) AS last_seen_ms,
      COUNT(DISTINCT CASE WHEN code = 'match.completed' THEN device END) AS reported_finished,
      SUM(code = 'round.fired') AS reported_shots
    FROM private_history h WHERE #window AND game IS NOT NULL
    GROUP BY game ORDER BY last_seen_ms DESC LIMIT $limit`,
  timeline: `
    SELECT received AS received_ms, device, session, code, game, mode,
      ${profile}, elapsed_ms, visible_ms
    FROM private_history h LEFT JOIN private_session_timings t USING(entry)
    WHERE #window AND code NOT LIKE 'session.%'
    ORDER BY received DESC, h.rowid DESC LIMIT $limit`,
  failures: `
    SELECT code, ${profile}, COUNT(*) AS reports, COUNT(DISTINCT device) AS affected_installs,
      MAX(received) AS last_seen_ms
    FROM private_history h WHERE #window AND ${failure}
    GROUP BY code, build, browser, browser_major, os, os_major, form, device_type
    ORDER BY reports DESC, last_seen_ms DESC LIMIT $limit`,
  timings: `
    SELECT code, ${profile}, COUNT(*) AS samples, COUNT(DISTINCT device) AS installs,
      ROUND(AVG(elapsed_ms)) AS average_ms, ROUND(AVG(visible_ms)) AS average_visible_ms,
      MAX(elapsed_ms) AS slowest_ms
    FROM private_history h JOIN private_session_timings t USING(entry)
    WHERE #window
    GROUP BY code, build, browser, browser_major, os, os_major, form, device_type
    ORDER BY slowest_ms DESC, samples DESC LIMIT $limit`,
  cohorts: `
    WITH event_profiles AS (
      SELECT device, code, ${profile} FROM private_history WHERE received >= $since
    ), install_outcomes AS (
      SELECT device, build, browser, browser_major, os, os_major, form, device_type,
        MAX(code = 'game.started') AS started, MAX(code = 'match.completed') AS finished
      FROM event_profiles GROUP BY device, build, browser, browser_major, os, os_major, form, device_type
    )
    SELECT browser, browser_major, os, os_major, form, device_type, build,
      COUNT(*) AS installs, SUM(started) AS started, SUM(finished) AS finished
    FROM install_outcomes GROUP BY browser, browser_major, os, os_major, form, device_type, build
    ORDER BY installs DESC, browser LIMIT $limit`,
  "feedback-meta": `
    SELECT category, COUNT(*) AS reports, MAX(saved_at) AS latest_utc
    FROM feedback_reports WHERE saved_at >= $after
    GROUP BY category ORDER BY reports DESC LIMIT $limit`,
};

const where = `h.received >= $since AND ($device IS NULL OR h.device = $device) AND
  ($game IS NULL OR h.game = $game) AND
  ($match = '' OR INSTR(LOWER(h.code), $match) > 0 OR
   INSTR(LOWER(COALESCE(json_extract(h.profile, '$.build'), '')), $match) > 0 OR
   INSTR(LOWER(COALESCE(json_extract(h.profile, '$.browser'), '')), $match) > 0 OR
   INSTR(LOWER(COALESCE(json_extract(h.profile, '$.os'), '')), $match) > 0)`;

function overview(db, since) {
  return db
    .prepare(
      `
    SELECT (SELECT COUNT(*) FROM private_install_totals) AS installs_ever_seen,
      (SELECT COALESCE(SUM(played),0) FROM private_install_totals) AS installs_ever_played,
      (SELECT COALESCE(SUM(finished),0) FROM private_install_totals) AS installs_ever_finished,
      (SELECT COUNT(*) FROM private_match_totals) AS games_ever_started,
      COUNT(DISTINCT device) AS installs_reporting_in_window,
      COALESCE(SUM(${failure}),0) AS failure_reports_in_window
    FROM private_history WHERE received >= ?
  `,
    )
    .all(since);
}

function query(db, options, since) {
  const { view, limit, device, game, match } = options;
  if (view === "overview") return overview(db, since);
  const statement = db.prepare(sql[view].replaceAll("#window", where));
  if (view === "cohorts") return statement.all({ since, limit });
  if (view === "feedback-meta")
    return statement.all({ after: new Date(since).toISOString(), limit });
  return statement.all({ since, limit, device, game, match: match.toLowerCase() });
}

function run(args) {
  if (!args.length || args.includes("--help")) return console.log(usage);
  const options = parse(args);
  const since = Date.now() - options.days * day;
  const db = new DatabaseSync(process.env.FEEDBACK_DB || "/data/feedback.sqlite", {
    readOnly: true,
  });
  try {
    db.exec("PRAGMA query_only=ON; PRAGMA trusted_schema=OFF; PRAGMA busy_timeout=750;");
    const rows = query(db, options, since);
    console.log(
      JSON.stringify(
        { view: options.view, since_utc: new Date(since).toISOString(), rows },
        null,
        2,
      ),
    );
  } finally {
    db.close();
  }
}

try {
  run(process.argv.slice(2));
} catch (error) {
  const message = String(error.message || error);
  console.error(
    /no such table|unable to open database file/.test(message)
      ? "Private telemetry storage is not ready. Start the current collector and check that an enrolled install has reported."
      : message,
  );
  process.exitCode = 1;
}
