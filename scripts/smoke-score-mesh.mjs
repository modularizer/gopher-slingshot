/** Optional Chromium integration test; real WebRTC, local signaling and TURN, no live service. */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createServer as httpServer } from "node:http";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = new URL("../apps/web/", import.meta.url);
const web = createRequire(new URL("package.json", root));
const dependencies = createRequire(resolve(process.env.MESH_TEST_DEPS ?? ".", "package.json"));
const aedes = dependencies("aedes");
const { createWebSocketStream, WebSocketServer } = dependencies("ws");
const Turn = dependencies("node-turn");
const mqttScript = resolve(dirname(dependencies.resolve("mqtt/package.json")), "dist/mqtt.min.js");
const { chromium } = dependencies("playwright");
const { createServer } = await import(pathToFileURL(web.resolve("vite")).href);
async function measureBatch(sender, receiver, from, to, repeated) {
  await receiver.evaluate((peer) => {
    const link = window.connection.transport.links.get(peer);
    window.batch = { bytes: 0, events: 0 };
    link.channel.addEventListener(
      "message",
      ({ data }) => {
        if (typeof data !== "string" || !data.startsWith("@")) return;
        window.batch.bytes += data.length;
        window.batch.events++;
      },
      { signal: (window.batchAbort = new AbortController()).signal },
    );
  }, from);
  const sent = await sender.evaluate(
    async ({ peer, repeated }) => {
      const link = window.connection.transport.links.get(peer);
      const get = async () =>
        [...(await link.rtc.getStats()).values()].find(({ type }) => type === "transport");
      const before = await get();
      const record = "@" + "x".repeat(49);
      if (repeated) for (let n = 0; n < 100; n++) link.channel.send(record);
      else link.channel.send(record.repeat(100));
      await new Promise((done) => setTimeout(done, 350));
      const after = await get();
      return {
        bytes: after.bytesSent - before.bytesSent,
        packets: after.packetsSent - before.packetsSent,
      };
    },
    { peer: to, repeated },
  );
  await receiver.waitForFunction(() => window.batch.bytes === 5000);
  const callbacks = await receiver.evaluate(() => {
    window.batchAbort.abort();
    return window.batch.events;
  });
  return { ...sent, callbacks };
}

async function recordOverhead(pages) {
  await Promise.all(pages.map((p) => p.evaluate(() => clearInterval(window.connection.pulse))));
  await new Promise((done) => setTimeout(done, 600));
  const source = pages[0];
  const peers = await source.evaluate(() =>
    [...window.connection.transport.links].filter(([, link]) => link.open).map(([id]) => id),
  );
  const target = pages.find((p) => peers.includes(new URL(p.url()).searchParams.get("id")));
  assert.ok(target);
  const from = new URL(source.url()).searchParams.get("id");
  const to = new URL(target.url()).searchParams.get("id");
  const many = await measureBatch(source, target, from, to, true);
  const one = await measureBatch(source, target, from, to, false);
  assert.equal(many.callbacks, 100);
  assert.equal(one.callbacks, 1);
  console.log(JSON.stringify({ payload: 5000, many, one }));
}

const broker = aedes();
const listener = httpServer();
const sockets = new WebSocketServer({ server: listener });
sockets.on("connection", (socket) => broker.handle(createWebSocketStream(socket)));
await new Promise((resolve) => listener.listen(0, "127.0.0.1", resolve));
process.env.VITE_MQTT_BROKER = "ws://127.0.0.1:" + listener.address().port;
const turn = new Turn({
  listeningIps: ["127.0.0.1"],
  relayIps: ["127.0.0.1"],
  listeningPort: 39996,
  authMech: "long-term",
  credentials: { gopher: "local-test" },
  minPort: 20000,
  maxPort: 20100,
});
turn.start();
process.env.VITE_ICE_SERVERS =
  '[{"urls":"turn:127.0.0.1:39996","username":"gopher","credential":"local-test"}]';
const counts = {};
broker.on("publish", (packet, client) => {
  if (!client || !packet.topic.includes("mesh1")) return;
  const { kind } = JSON.parse(packet.payload);
  counts[kind] = (counts[kind] ?? 0) + 1;
});
const fixture = await readFile(new URL("./score-mesh-fixture.html", import.meta.url), "utf8");
const app = await createServer({
  root: fileURLToPath(root),
  configFile: false,
  server: { host: "127.0.0.1", port: 0, strictPort: true, watch: null },
  plugins: [
    {
      name: "score-mesh-test-fixture",
      configureServer(vite) {
        vite.middlewares.use("/mesh-fixture.html", (_req, res) => {
          res.setHeader("Content-Type", "text/html");
          res.end(fixture);
        });
      },
    },
  ],
});
await app.listen();
const appAddress = app.httpServer?.address();
assert.ok(appAddress && typeof appAddress !== "string");
const testUrl = "http://127.0.0.1:" + appAddress.port + "/mesh-fixture.html?id=";
console.log("Local mesh test is ready");
const playerCount = process.env.MESH_OVERHEAD === "only" ? 2 : 10;
const browser = await chromium.launch({
  executablePath: process.env.CHROME_BIN,
  headless: true,
  args: [
    "--no-sandbox",
    "--allow-loopback-in-peer-connection",
    "--disable-features=WebRtcHideLocalIpsWithMdns",
    "--disable-dev-shm-usage",
    "--renderer-process-limit=4",
    "--disable-background-timer-throttling",
    "--disable-renderer-backgrounding",
  ],
});
console.log("browser up");
try {
  const pages = await Promise.all(
    Array.from({ length: playerCount }, async (_, index) => {
      const p = await browser.newPage();
      p.on("pageerror", (e) => console.error("page error", index, e.message));
      await p.route("https://unpkg.com/mqtt/dist/mqtt.min.js", (route) =>
        route.fulfill({
          path: mqttScript,
          contentType: "application/javascript",
        }),
      );
      p.on("requestfailed", (r) => console.error(index, r.url(), r.failure()));
      p.on("console", (m) => {
        if (m.type() === "error") console.error(index, m.text());
      });
      await p.addInitScript(() => {
        const Real = window.RTCPeerConnection;
        window.pcs = [];
        window.RTCPeerConnection = class extends Real {
          constructor(options) {
            super(options);
            window.pcs.push(this);
          }
        };
        const send = RTCDataChannel.prototype.send;
        RTCDataChannel.prototype.send = function (data) {
          if (window.dropEager && typeof data === "string" && data.includes('"kind":"shot"'))
            return;
          return send.call(this, data);
        };
      });
      const id = createHash("sha256").update(String(index)).digest("hex").slice(0, 12);
      await p.goto(testUrl + id);
      return p;
    }),
  );
  console.log("pages loaded");
  await Promise.all(
    pages.map((p) =>
      p.waitForFunction((n) => window.room?.players.length === n, playerCount, { timeout: 55_000 }),
    ),
  );
  console.log("rosters converged");
  await new Promise((r) => setTimeout(r, 4000));
  const numbers = await Promise.all(
    pages.map((p) =>
      p.evaluate(() => window.pcs.filter((pc) => pc.connectionState === "connected").length),
    ),
  );
  assert.ok(
    numbers.every((n) => n >= 1 && n <= 6),
    JSON.stringify(numbers),
  );
  console.log("degrees", numbers);
  if (playerCount === 2) await recordOverhead(pages);
  else await testRound(pages, numbers);
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await browser.close();
  await app.close();
  for (const client of sockets.clients) client.terminate();
  broker.close();
  turn.stop();
  listener.close();
}

async function testRound(pages, numbers) {
  await pages[0].evaluate(() => window.connection.start(false, 43));
  await Promise.all(pages.map((p) => p.waitForFunction(() => window.room?.phase === "aim")));
  await Promise.all(
    pages.map((p) =>
      p.waitForFunction(() => Date.now() > (window.room?.aimClock?.opensAt ?? Infinity) + 300),
    ),
  );
  await pages[0].evaluate(() => {
    window.dropEager = true;
  });
  const ok = await Promise.all(pages.map((p, i) => p.evaluate((n) => window.fire(n), 80 + i * 7)));
  assert.ok(ok.every(Boolean), JSON.stringify(ok));
  await Promise.all(
    pages
      .slice(1)
      .map((p) =>
        p.waitForFunction(() => window.room?.players.filter((p) => p.submitted).length === 9),
      ),
  );
  await pages[0].evaluate(() => {
    window.dropEager = false;
  });
  await Promise.all(
    pages.map((p) =>
      p.waitForFunction(
        () => window.room?.phase === "reveal" && window.room?.results.length === 10,
      ),
    ),
  );
  const snapshots = await Promise.all(
    pages.map((p) =>
      p.evaluate(() =>
        JSON.stringify(window.room.results.map((s) => [s.playerId, s.score]).sort()),
      ),
    ),
  );
  assert.equal(new Set(snapshots).size, 1);
  await pages[2].evaluate(() => window.connection.close());
  await pages[8].evaluate(() => window.connection.close());
  await pages[3].evaluate(() => window.connection.rename("Relay survived"));
  await Promise.all(
    pages
      .filter((_, i) => i !== 2 && i !== 8)
      .map((p) =>
        p.waitForFunction(() => window.room?.players.some((p) => p.name === "Relay survived")),
      ),
  );
  assert.deepEqual(
    Object.keys(counts).filter((k) => !["here", "hello", "bye", "sdp", "ice"].includes(k)),
    [],
  );
  console.log(
    JSON.stringify({
      browsers: pages.length,
      degrees: numbers,
      allScores: 10,
      convergedSnapshots: snapshots.length,
      lateShotRecovered: true,
      disconnects: 2,
      brokerSignals: counts,
    }),
  );
  if (process.env.MESH_OVERHEAD === "1")
    await recordOverhead(pages.filter((_, i) => i !== 2 && i !== 8));
}
