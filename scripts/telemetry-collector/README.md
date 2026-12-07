# Persistent telemetry collector

Run a receive-only copy of Gopher Slingshot’s existing telemetry dashboard in
headless Chromium. It uses the same RTCChat broker as the game. There’s no game
server, public incoming port, browser profile to maintain, or new endpoint for players.
The collector does not play the game or emit any gameplay reports.

Start from the repo root with Docker running:

```sh
pnpm telemetry
```

That builds the image, starts or updates the collector, and keeps the existing
`gopher-telemetry` SQLite volume. Run it again to pick up changes; it won't create
a second collector. When it's ready, the command opens the local dashboard at
[127.0.0.1:7860](http://127.0.0.1:7860/) in your browser. On a headless machine
it prints the link instead. Use `pnpm telemetry --no-open` to skip opening the browser.

The local dashboard reads your saved SQLite counts, including those from earlier
runs, and refreshes while you watch. It has 24-hour, seven-day, and all-time views,
a recent activity chart, round progress, feature and screen use, errors, and
character rankings. Time buckets are UTC. It is bound to loopback on the Docker
host and never displays private feedback or screenshots.

The default app is `https://modularizer.github.io/gopher-slingshot/`. To use
another published deployment, prefix the start command with
`GAME_URL=https://example.com/gopher-slingshot/`. Use the app base, not the telemetry path or a room URL. The
container runs as a non-root user. A named volume works out of the box; for a
bind mount, make its directory writable by UID 1000.

```sh
docker logs -f gopher-telemetry
pnpm telemetry:report
docker exec gopher-telemetry sqlite3 -header -column /data/telemetry.sqlite \
  'SELECT hour_utc, event, count FROM telemetry_hourly ORDER BY hour_utc DESC, count DESC LIMIT 30;'
docker stop gopher-telemetry
docker start gopher-telemetry
```

`pnpm telemetry:report` prints cumulative counts for the configured deployment. The
`telemetry_totals` and `telemetry_hourly` SQLite tables hold one aggregate per
event (and UTC hour for the hourly table). UTC hours describe when the
**collector** recorded the count, not a player’s clock. No player IDs, room
codes, locations, or raw messages are stored. The container allows only one
collector per data volume. To back up while it’s running, use SQLite’s backup
command rather than copying only the main file:

```sh
docker exec gopher-telemetry sqlite3 /data/telemetry.sqlite ".backup '/tmp/gopher-backup.sqlite'"
docker cp gopher-telemetry:/tmp/gopher-backup.sqlite ./gopher-backup.sqlite
```

Restarting seeds the dashboard from the committed database and counts new reports
on top. The broker doesn’t keep history: no collector can recover missed packets
while it was offline, and abrupt shutdown can lose reports not yet checkpointed.
Public reports are unverified, so these counts show usage trends, not unique
players or guaranteed traffic totals.

The public live view at the game’s `/telemetry` URL does not read your SQLite history. The terminal report contains the same
event totals. Feature and character keys are counted only from the time the
updated browser and collector are both running; no historic events are inferred.

The independent allowlist in `store.mjs` is tested against the web vocabulary.
If you already have a collector, pull the latest code and rerun `pnpm telemetry`.
The existing database stays in place, with no migration or reset required.

## Tests

With Node 24, run `npm ci && npm test` here. Set `CHROMIUM_BIN` to a local
Chromium executable to include the browser integration test; it runs against a
loopback mock dashboard and does not connect to the public broker.

To also test the real dashboard with a fake RTCChat feed, add
`GOPHER_DIST=/absolute/path/to/apps/web/dist` pointing to a local production
build made with base `/`. The fake receiver never opens a broker connection.

## Optional private feedback

The feedback receiver is separate from RTCChat counts. It is off by default,
starts no HTTP server in collector mode, and needs no inbound port unless you
explicitly enable it. The game can play without it. An unavailable collector
should leave the report on the player's device and never show a saved receipt.

The same command can also start a separate feedback container published
**only on host loopback**:

```sh
FEEDBACK_ENABLED=1 FEEDBACK_ORIGINS=https://modularizer.github.io pnpm telemetry
curl -fsS -H 'Origin: https://modularizer.github.io' \
  http://127.0.0.1:7861/feedback/capabilities
```

For a Node run outside Docker, use the same environment variables and
`node feedback.mjs`. The default bind is `127.0.0.1:7861`, and the
default SQLite path is `./data/feedback.sqlite` (in Docker, `/data/feedback.sqlite`).
The runtime requires Node 24 and uses its built-in SQLite library; no npm
dependencies are needed for this mode.

For the **HTTPS GitHub Pages app**, use your own HTTPS reverse proxy to
forward only `/feedback/capabilities` and `/feedback/reports` to the
loopback listener. Use a different HTTPS origin from the app itself: the
receiver expects the browser’s cross-origin request to carry an Origin header.
In GitHub, under **Settings → Secrets and variables → Actions → Variables**,
set `VITE_FEEDBACK_URL` to the public HTTPS prefix, for example
`https://feedback.example.net/feedback`, and rerun **Deploy static site to
GitHub Pages**. For Vite development, a loopback HTTP receiver URL also works.
Without a configured, reachable, writable receiver, Settings hides the private
form; the separate public GitHub issue link remains. Do not publish the raw
receiver or mount its data directory in a web server. Keep access/body
logging disabled on these proxy routes, and apply a body cap such as **2,121,728
bytes** plus abuse/rate protection. CORS checks exact browser origins, not
identities: non-browser clients can spoof an Origin, and Pages repositories on
the same host share that origin. Use a dedicated origin if you need separation.
The receiver also rate-limits POSTs globally without tracking addresses.

Only explicitly submitted feedback goes into SQLite. It stores the receipt ID,
save time, selected category, text, optional allowlisted diagnostics, and
optional JPEG bytes with metadata stripped. The API doesn't store request
headers or full diagnostics dumps. It removes recognizable links, addresses,
coordinate pairs, and key patterns from report text as a backstop, not a guarantee.
Keep credentials and personal details out of voluntary report text and screenshots;
metadata removal does not
erase anything visible in screenshot pixels. Treat this volume and any exports
as private. Nothing publishes this data to RTCChat. The process does not log
report bodies or attach IPs to receipts.

Retrieve reports directly on the collector host; there is no public read API:

```sh
docker exec gopher-feedback sqlite3 -header -column /data/feedback.sqlite \
  'SELECT id, saved_at, category, summary FROM feedback_reports ORDER BY saved_at DESC LIMIT 25;'
docker exec gopher-feedback sqlite3 -json /data/feedback.sqlite \
  'SELECT id, saved_at, category, summary, description, diagnostics FROM feedback_reports;' \
  > feedback-private.json
```

To inspect an attachment, substitute its report UUID and keep it local:

```sh
docker exec gopher-feedback sqlite3 /data/feedback.sqlite \
  "SELECT writefile('/tmp/feedback.jpg', screenshot_jpeg) FROM feedback_reports WHERE id='REPORT_UUID' AND screenshot_jpeg IS NOT NULL;"
docker cp gopher-feedback:/tmp/feedback.jpg ./feedback-private.jpg
docker exec gopher-feedback rm -f /tmp/feedback.jpg
```

The receiver returns `{ "saved": true, "id": "…" }` only after the report
has committed to SQLite, or when the identical UUID and payload already
committed. Retrying the same UUID with different content returns a conflict.
Keep enough disk space for screenshots and set your own retention policy;
to stop receiving reports, stop the feedback container. The independent counts
collector keeps running.

To run the end-to-end feedback check with Node 24 from the repo root:

```sh
node scripts/smoke-feedback.mjs
```

It needs Playwright with Chromium installed (or `PLAYWRIGHT_MODULE` and
`CHROME_BIN` set to local paths). It uses two loopback ports and a temporary
SQLite file, with no connection to production.

## Private playtest history

The public RTCChat feed is unchanged. It contains anonymous counters only, so
you cannot turn past public counts into distinct devices or games. For a
private beta, run the companion feedback receiver with a random enrollment key:

```sh
export HISTORY_ENROLLMENT_KEY="$(openssl rand -hex 24)"
FEEDBACK_ENABLED=1 FEEDBACK_ORIGINS=https://modularizer.github.io pnpm telemetry
```

Use the existing HTTPS feedback proxy and `VITE_FEEDBACK_URL` deployment setup.
Additionally forward only **GET/OPTIONS /feedback/history/enroll** and
**POST/OPTIONS /feedback/history** to the receiver. Do not log request bodies,
Authorization headers, or client addresses on these proxy routes. Do not expose
the dashboard on port 7860, the SQLite files, or any read routes via the proxy.
Keep the enrollment key out of Git and share it only with the testers you want
to enroll. For an invite that makes setup faster, append
`#playtest=YOUR_ENROLLMENT_KEY` to the game home page link and send it privately.
The app clears the fragment from the visible URL; the user must press
**Share history**. They can also enter the key under **Online activity → Private
playtest history**. Turning off gameplay statistics pauses both public counts
and private history. **Stop private history** also forgets the key and install
ID on that browser.

The collector’s local **Devices & games** view shows each enrolled browser
install, its last reported screen, and its games and timeline. An install is a
random browser-storage ID, not a hardware identifier or verified person.
Browser, device class, OS and available major versions come from browser info,
not fingerprinting; some browsers hide or reduce version details. Tabs and
installed versions are shown separately when reported. Clearing storage or
using another browser can appear as a new install. A tester may appear in
multiple cohort rows after an upgrade or changing mode. Distinct group games
are matched via a keyed identifier, not by sending room codes, match seeds,
names, or URLs. No GPS or IP-based location is collected; only an optional
country the tester already chose to share. The local **Feedback** view shows
durably saved reports and can download their attachments.

The **Live now** cards count recently visible enrolled installs and their
distinct active games, not the public player estimate. Visible sessions pulse
every 30 seconds and expire after 90 seconds, so abrupt exits or dropped
connections can leave stale counts briefly. The overview counts install
visits, plays and completions once, plus observed distinct games. A collector
must be reachable to record an event at all. Detailed device history is
retained for 90 days (pruned when private history arrives); the deduplication
keys and coarse completion cohorts for all-time counts remain in local
SQLite. Data is shown in the dashboard browser’s time zone. New aggregates
preserve enough UTC precision for fractional-offset calendar days; earlier
UTC-hour-only totals near a local midnight are approximate.

Playtest timing records monotonic elapsed and foreground durations, rounded to
100 ms and capped at 30 minutes. The dashboard separates time to required setup
from time to full setup with an eligible camera. It also shows screen dwell,
permission request outcomes, average time, and the slowest observed attempt.
Background time is excluded from **Visible**, not **Elapsed**. A stalled camera
prompt records a pending sample after 15 seconds. A browser termination can
interrupt the final event before it is sent.
