FROM node:24-bookworm-slim

RUN apt-get update \
    && apt-get install -y --no-install-recommends chromium sqlite3 util-linux \
    && rm -rf /var/lib/apt/lists/* \
    && install -d -o node -g node /data \
    && install -d -m 0700 -o node -g node /home/node/.config /home/node/.cache
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts
COPY comms-dashboard.mjs rating-archive.mjs collect.mjs store.mjs local-dashboard.mjs dashboard.css dashboard.mjs feedback.mjs feedback-wire.mjs feedback-store.mjs history-store.mjs history-dashboard.mjs dashboard-time.mjs dashboard-interaction.mjs dashboard-polish.css favicon.svg owner-envelope.mjs owner-relay.mjs release-tracker.mjs owner-query.mjs us-county-names.json ./

COPY --chmod=0755 owner-entry.sh /app/owner-entry.sh

ENV CHROMIUM_BIN=/usr/bin/chromium \
    DASHBOARD_HOST=0.0.0.0 \
    COLLECTOR_DB=/data/telemetry.sqlite \
    FEEDBACK_DB=/data/feedback.sqlite
VOLUME ["/data"]
USER node
CMD ["flock", "--no-fork", "--nonblock", "/data/.collector.lock", "node", "collect.mjs"]
