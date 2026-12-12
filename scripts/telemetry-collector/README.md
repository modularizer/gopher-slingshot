# Persistent telemetry collector

Gopher's private playtest receiver is itself an RTChat peer in headless Chromium.
MQTT is used for WebRTC discovery and signaling only. Game builds no longer
publish their gameplay statistics to the public RTCChat channel. Online counts
are a separate feature, and existing aggregate history is still readable.
The receiver opens no public port and has no hosted HTTPS ingestion API.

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
runs, and refreshes while you watch. It opens to Bug triage and has separate
Live now, Overview, Devices & games, Performance, and Feedback views. Use the
time filters and search by failure, browser, build, or install. Dates use the
viewing browser's time zone. The dashboard, including saved feedback and
screenshots, is bound to loopback on the Docker host.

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

## Configure encrypted playtest collection

On the **collector owner's computer**, sync the existing main branch, then run:

```sh
pnpm telemetry:key
```

This generates the key pair there. The private key is
`~/.config/gopher-slingshot/collector.pem` (directory 0700, file 0600). The
command commits **only** the public PEM to main and does a normal, non-force
push; it stops on a different branch, divergent updates, or conflicting key.
It does not overwrite a key. Unrelated staged changes are not included. After
GitHub Pages builds the pinned release, share the public fingerprint if you
want testers to verify the key in Settings.

```sh
pnpm telemetry
```

Docker mounts the private file read-only, makes a protected tmpfs copy inside
the container, and drops privileges before starting the Node collector.
Without the private key it starts a read-only local dashboard and receives no
new encrypted submissions. For a non-default private path set
`COLLECTOR_PRIVATE_KEY_FILE` before invoking `pnpm telemetry`. An existing,
Git-ignored `.collector.pem` in the checkout root is also recognized by
both commands; neither creates or stages a private PEM in the checkout.
Any old enrollment `.env` is ignored and left untouched.

Production gameplay statistics are on by default when the deployment has a
pinned collector key. No tester invitation is required. Turn off **Gameplay
statistics** in Online activity to stop all automatic collection for that
browser. Historical records already saved to the operator’s collector are not
deleted by a local preference change. Explicit feedback reports and screenshots
are still sent only when a person submits one. The older invite workflow is
retained for compatibility with legacy development builds only.

Each submitted report, screenshot and gameplay telemetry batch is encrypted
in the game for the checked-in owner key (RSA-OAEP-SHA-256 + AES-256-GCM), then
sent through a direct RTChat WebRTC data channel. The owner’s Node process
authenticates and decrypts it. Incoming browser messages contain ciphertext
only. A matching encrypted acknowledgment is created only after successful
validation and storage. Feedback forms appear only after the owner proves
availability; no matching recipient, timeout, failed storage, or wrong key
means no receipt. Data channels can be unavailable behind restrictive NATs; in
that case drafts stay on the page and private history is best effort. There
is no unencrypted retry path in a published game.

As with the game itself, this trusts the published web code and the collector
host. Encryption protects content in transit, not ordinary local SQLite
storage, a compromised publisher/browser, or connection metadata such as time,
packet size, and network routing. Keep the data volume and private key private.
The collector operator reads reports on the loopback dashboard. Private
history and screenshots are never available on the public game site.

The collector’s local **Devices & games** view shows each reporting browser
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

The **Live now** cards count recently visible reporting installs and their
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

The **Timing** dashboard also groups private foreground 3D performance samples
by scene, build, and browser. It shows browser frame cadence, the share of gaps
of 50 ms or longer, and coarse JavaScript heap estimates where supported. A missing
heap estimate is not zero and does not indicate normal total memory use. These
short windows are sampled in the running app and are not a crash log or GPU
profiler. Samples follow the same reporting switch and encrypted transport.

Playtest timing records monotonic elapsed and foreground durations, rounded to
100 ms and capped at 30 minutes. The dashboard separates time to required setup
from time to full setup with an eligible camera. It also shows screen dwell,
permission request outcomes, average time, and the slowest observed attempt.
Background time is excluded from **Visible**, not **Elapsed**. A stalled camera
prompt records a pending sample after 15 seconds. A browser termination can
interrupt the final event before it is sent.

To test the native RTC path locally, install `aedes`, `ws`, and `mqtt` in a
throwaway directory. With Playwright Chromium installed, set `OWNER_RTC_DEPS`
to that directory and run `node scripts/smoke-owner-rtc.mjs`. It uses an
ephemeral test key and broker, never the owner key or a public broker.

The loopback dashboard updates automatically after the collector saves reports,
diagnostics, or private history. The WebSocket carries only a refresh signal;
private data stays on the local collector and the dashboard reads it over its
existing same-origin HTTP connection. If live updates disconnect, the dashboard
keeps the last good view, retries the connection, and refreshes periodically.

**Live now** separates unique connected reporting installs, waiting lobbies,
and active games, with a distinct reporting-install count for each active game.
Tabs for the same install do not inflate the counts. Counts are based on visible
heartbeats within 90 seconds, not lifetime visits or the public online count.
Private room codes and links are never sent: current lobby grouping uses an
encrypted, deployment-scoped grouping ID scoped to that lobby generation, and is not shown in reports
or archived in game histories.

### Approximate install location

When a player uses the device-location feature for gameplay and statistics are
enabled, the app can report a U.S. county or county-equivalent. It reads the
same bundled boundary file for everyone. Before the lookup, the app moves
the measured GPS point at least 20 miles using a secret offset saved only on
that browser. This offset is independent of the multiplayer display location
and is reused rather than redrawn. The app keeps the first resolved area for
that browser install, so repeat fixes and trips cannot produce new location
samples. Only that Census county or state code is included inside the encrypted
owner report. Neither point, the offset, nor coordinate-bearing lookup requests
are sent. If the browser cannot safely save the area across tabs, or if the
displaced lookup is ambiguous beyond one state, the app leaves out the area. The existing fallback is a country the
player chose manually, if any. It never asks for location solely for telemetry.
The dashboard labels this as an approximate location, not live position. The
app does not use IP geolocation for this field, but the network services used
to connect may still see IP addresses. Older reports are not rewritten by
this change.

The bundled data comes from the U.S. Census Bureau's
[2025 1:500,000 County Cartographic Boundary Files](https://www2.census.gov/geo/tiger/GENZ2025/shp/cb_2025_us_county_500k.zip),
a U.S. federal public-domain dataset. Boundary geometry is simplified for web
use and is not suitable for official boundary determinations. To regenerate:
`python scripts/build-county-lookup.py cb_2025_us_county_500k.zip` with GDAL's
`ogr2ogr` installed.

### Ratings archive

On a game build with the ratings grid, the collector browser joins as an ordinary
peer. Open **Ratings** in the local dashboard for observed ratings, approximate
shot counts, best accuracy and coarse mean miss/aim/range errors. The archive does
not contain individual shots, names or coordinates. Each profile and rating version
gets at most one snapshot per UTC day. On startup, the collector can re-offer recent
summaries from its database, but the game and cross-room ratings never depend on it.
This also works without the private feedback key.
