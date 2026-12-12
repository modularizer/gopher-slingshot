/** Room communications aggregates. No chat payload or participant identifiers are requested. */
import { DatabaseSync } from "node:sqlite";

const names = ["message-sent", "photo-sent", "voice-invited", "voice-joined", "voice-group"];
const sizes = ["2", "3", "4-5", "6-10", "11+"];
export const commsCodes = [
  ...names.map((name) => "comms." + name),
  ...sizes.map((size) => "comms.voice-size." + size),
];
export const voiceDurationCode = "duration.comms.voice";

export function readCommsDashboard(dbPath, start, end) {
  let db;
  try {
    db = new DatabaseSync(dbPath, { readOnly: true });
    db.exec("PRAGMA busy_timeout = 1000");
    const rows = db
      .prepare(
        `
      SELECT code, COUNT(*) AS n FROM private_history
      WHERE received BETWEEN ? AND ? AND code IN (${commsCodes.map(() => "?").join(",")})
      GROUP BY code
    `,
      )
      .all(start, end, ...commsCodes);
    const duration = db
      .prepare(
        `
      SELECT COUNT(*) AS samples, ROUND(AVG(t.elapsed_ms)) AS average,
        MAX(t.elapsed_ms) AS longest
      FROM private_session_timings t INNER JOIN private_history h ON h.entry = t.entry
      WHERE h.received BETWEEN ? AND ? AND h.code = ?
    `,
      )
      .get(start, end, voiceDurationCode);
    return { counts: Object.fromEntries(rows.map(({ code, n }) => [code, n])), duration };
  } catch (error) {
    if (error.code === "ERR_SQLITE_ERROR") return { counts: {}, duration: {} };
    throw error;
  } finally {
    db?.close();
  }
}

function lengthText(ms) {
  if (!Number.isFinite(ms)) return "—";
  const seconds = Math.round(ms / 1000);
  if (seconds < 60) return seconds + "s";
  return Math.floor(seconds / 60) + "m " + (seconds % 60) + "s";
}

export function commsCards(comms) {
  const count = (name) => new Intl.NumberFormat("en-US").format(comms.counts["comms." + name] ?? 0);
  const cards = [
    ["Messages sent", count("message-sent")],
    ["Photos sent", count("photo-sent")],
    ["Voice invitations", count("voice-invited")],
    ["Voice joins", count("voice-joined")],
    ["Group voice visits", count("voice-group")],
    ["Average time with others", lengthText(comms.duration.average)],
    ["Longest time with others", lengthText(comms.duration.longest)],
  ];
  const peak = sizes.map(
    (size) => `<span>${size}: <strong>${count("voice-size." + size)}</strong></span>`,
  );
  return `<section><h2>Room chat &amp; voice</h2>
    <div class="cards">${cards.map(([label, value]) => `<div><strong>${value}</strong><span>${label}</span></div>`).join("")}</div>
    <p>Peak people per reported voice visit: ${peak.join(" · ")}</p>
    <p class="muted">Voice visits are counted per participating browser, not as unique calls. Messages include photo messages. No chat content is collected.</p>
  </section>`;
}
