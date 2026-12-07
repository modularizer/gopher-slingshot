/** Ensure the built public route does not reconnect the old anonymous gameplay feed. */
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { extname, join, resolve, sep } from "node:path";
import { setTimeout as pause } from "node:timers/promises";
import { test } from "node:test";
import { runCollector } from "./collect.mjs";
import { openStore } from "./store.mjs";

test(
  "production public collector route publishes and subscribes to no gameplay telemetry",
  {
    skip: !process.env.CHROMIUM_BIN || !process.env.GOPHER_DIST,
    timeout: 30_000,
  },
  async () => {
    const root = resolve(process.env.GOPHER_DIST);
    const fileRoot = root + sep;
    const directory = await mkdtemp(join(tmpdir(), "gopher-built-collector-"));
    const dbPath = join(directory, "collector.sqlite");
    let vendorLoads = 0;
    const server = createServer(async (req, res) => {
      const path = new URL(req.url, "http://127.0.0.1").pathname;
      if (path === "/vendor/rtchat.esm.min.js") vendorLoads++;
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
    const seed = openStore(dbPath, gameUrl);
    seed.checkpoint('{"round.fired":7}');
    seed.close();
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
        await pause(900);
      } finally {
        controller.abort();
        await collected;
      }
      assert.ok(messages.length > 0);
      assert.equal(vendorLoads, 0, "public route must not wire the old public gameplay transport");
      const persisted = openStore(dbPath, gameUrl);
      try {
        assert.deepEqual(persisted.read(), { "round.fired": 7 });
      } finally {
        persisted.close();
      }
    } finally {
      await new Promise((resolve) => server.close(resolve));
      await rm(directory, { recursive: true, force: true });
    }
  },
);
