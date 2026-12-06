# Persistent telemetry collector

Run a receive-only copy of Gopher Slingshot’s existing telemetry dashboard in
headless Chromium. It uses the same RTCChat broker as the game. There’s no game
server, incoming port, browser profile to maintain, or new endpoint for players.
The collector does not play the game or emit any gameplay reports.

From the repo root, build and run it:

```sh
docker build -t gopher-telemetry scripts/telemetry-collector
docker run -d --init --name gopher-telemetry --restart unless-stopped \
  --shm-size=256m -v gopher-telemetry:/data gopher-telemetry
```

The default app is `https://modularizer.github.io/gopher-slingshot/`. To use
another published deployment, add `-e GAME_URL=https://example.com/gopher-slingshot/`
to `docker run`. Use the app base, not the telemetry path or a room URL. The
container runs as a non-root user. A named volume works out of the box; for a
bind mount, make its directory writable by UID 1000.

```sh
docker logs -f gopher-telemetry
docker exec gopher-telemetry node collect.mjs --report
docker exec gopher-telemetry sqlite3 -header -column /data/telemetry.sqlite \
  'SELECT hour_utc, event, count FROM telemetry_hourly ORDER BY hour_utc DESC, count DESC LIMIT 30;'
docker stop gopher-telemetry
docker start gopher-telemetry
```

`--report` prints cumulative counts for the configured deployment. The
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

The independent allowlist in `store.mjs` matches the shipped
[`telemetryEvents.ts`](../../apps/web/src/telemetry/telemetryEvents.ts). When
the game adds a counter, add the exact name to the collector, rebuild the
Docker image, and replace the container while keeping the named volume.

## Tests

With Node 24, run `npm ci && npm test` here. Set `CHROMIUM_BIN` to a local
Chromium executable to include the browser integration test; it runs against a
loopback mock dashboard and does not connect to the public broker.

To also test the real dashboard with a fake RTCChat feed, add
`GOPHER_DIST=/absolute/path/to/apps/web/dist` pointing to a local production
build made with base `/`. The fake receiver never opens a broker connection.
