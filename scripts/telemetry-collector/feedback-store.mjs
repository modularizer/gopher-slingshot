/** Keep UUID receipts and private reports in one durable, transactionally written SQLite file. */
import { createHash } from "node:crypto";
import { prepareHistory } from "./history-store.mjs";
import { DatabaseSync } from "node:sqlite";

export function openFeedbackStore(path) {
  const database = new DatabaseSync(path);
  try {
    database.exec(`
      PRAGMA busy_timeout = 1000;
      PRAGMA journal_mode = WAL;
      PRAGMA synchronous = FULL;
      CREATE TABLE IF NOT EXISTS feedback_reports (
        id TEXT PRIMARY KEY,
        saved_at TEXT NOT NULL,
        category TEXT NOT NULL,
        summary TEXT NOT NULL,
        description TEXT NOT NULL,
        diagnostics TEXT NOT NULL,
        screenshot_jpeg BLOB,
        payload_hash TEXT NOT NULL
      ) STRICT;
      CREATE TABLE IF NOT EXISTS feedback_health (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        tick INTEGER NOT NULL
      ) STRICT;
    `);
    const find = database.prepare("SELECT payload_hash FROM feedback_reports WHERE id = ?");
    const insert = database.prepare(`
      INSERT INTO feedback_reports
        (id, saved_at, category, summary, description, diagnostics, screenshot_jpeg, payload_hash)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO NOTHING
    `);
    const probe = database.prepare(`
      INSERT INTO feedback_health (id, tick) VALUES (1, 0)
      ON CONFLICT(id) DO UPDATE SET tick = (tick + 1) % 2
    `);
    return {
      history: prepareHistory(database),
      assertWritable() {
        probe.run();
      },
      save(report) {
        const { id, category, summary, description, diagnostics, screenshot } = report;
        const hash = createHash("sha256").update(
          JSON.stringify([category, summary, description, diagnostics]),
        );
        if (screenshot) hash.update(screenshot);
        const fingerprint = hash.digest("hex");
        const inserted = insert.run(
          id,
          new Date().toISOString(),
          category,
          summary,
          description,
          diagnostics,
          screenshot,
          fingerprint,
        );
        // An implicit SQLite transaction has committed with synchronous=FULL when run() returns.
        return inserted.changes === 1 || find.get(id)?.payload_hash === fingerprint;
      },
      close() {
        database.close();
      },
    };
  } catch (error) {
    database.close();
    throw error;
  }
}
