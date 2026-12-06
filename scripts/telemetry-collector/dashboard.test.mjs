/** Use an optional real production build with a fake in-process RTCChat MQTT adapter. */
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { extname, join, resolve, sep } from "node:path";
import { setTimeout as pause } from "node:timers/promises";
import { test } from "node:test";
import { runCollector } from "./collect.mjs";
import { openStore } from "./store.mjs";

const fakeRtcChat = `
  export const RTCConfig = { getDefaults() { return { mqtt: { broker: "ws://127.0.0.1" } }; } };
  export class MQTTLoader {
    async load() {
      return { connect(endpoint) {
        const handlers = {};
        setTimeout(() => handlers.connect(), 0);
        return {
          on(name, handle) { handlers[name] = handle; },
          subscribe(topic, ready) {
            ready();
            const bytes = new TextEncoder();
            handlers.message(topic, bytes.encode("round.fired"));
            handlers.message(topic, bytes.encode("error.runtime"));
            handlers.message(topic, bytes.encode("round.5.reached"));
            handlers.message(topic, bytes.encode("round.5.completed"));
            handlers.message(topic, bytes.encode("feature.update-check"));
            handlers.message(topic, bytes.encode("costume.pilot"));
            handlers.message(topic, bytes.encode("costume.pilot"));
            handlers.message(topic, bytes.encode("round.fired"), { retain: true });
            handlers.message(topic, bytes.encode("error.runtime PLAYER ROOM"));
            handlers.message(topic + ".wrong", bytes.encode("room.joined"));
          },
          publish() { void fetch("/unexpected-publish"); },
          end() {},
        };
      } };
    }
  }
`;

test(
  "real production dashboard rejects non-counter packets and feeds SQLite",
  {
    skip: !process.env.CHROMIUM_BIN || !process.env.GOPHER_DIST,
    timeout: 30_000,
  },
  async () => {
    const root = resolve(process.env.GOPHER_DIST);
    const fileRoot = root + sep;
    const directory = await mkdtemp(join(tmpdir(), "gopher-built-collector-"));
    const dbPath = join(directory, "collector.sqlite");
    let publishes = 0;
    const server = createServer(async (req, res) => {
      const path = new URL(req.url, "http://127.0.0.1").pathname;
      if (path === "/unexpected-publish") publishes++;
      if (path === "/vendor/rtchat.esm.min.js") {
        return res.writeHead(200, { "Content-Type": "text/javascript" }).end(fakeRtcChat);
      }
      const file = resolve(root, path === "/telemetry" ? "./index.html" : "." + path);
      if (!file.startsWith(fileRoot)) return res.writeHead(404).end();
      const headers = { ".js": "text/javascript", ".css": "text/css", ".html": "text/html" };
      try {
        const data = await readFile(file);
        res
          .writeHead(200, { "Content-Type": headers[extname(file)] || "application/octet-stream" })
          .end(data);
      } catch {
        res.writeHead(404).end();
      }
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const gameUrl = `http://127.0.0.1:${server.address().port}/`;
    const controller = new AbortController();
    const messages = [];
    try {
      const collected = runCollector({
        gameUrl,
        dbPath,
        chromiumBin: process.env.CHROMIUM_BIN,
        signal: controller.signal,
        interval: 70,
        log: (line) => messages.push(line),
      });
      try {
        const until = performance.now() + 8_000;
        while (!messages.includes("Saved +7 reports.") && performance.now() < until)
          await pause(50);
      } finally {
        controller.abort();
        await collected;
      }
      assert.ok(messages.includes("RTCChat connected."));
      assert.equal(publishes, 0, "collector must never publish to RTCChat");
      const persisted = openStore(dbPath, gameUrl);
      try {
        assert.deepEqual(persisted.read(), {
          "error.runtime": 1,
          "round.fired": 1,
          "round.5.reached": 1,
          "round.5.completed": 1,
          "feature.update-check": 1,
          "costume.pilot": 2,
        });
      } finally {
        persisted.close();
      }
    } finally {
      await new Promise((resolve) => server.close(resolve));
      await rm(directory, { recursive: true, force: true });
    }
  },
);
