/** Run actual ScoreRound instances over the vendored RTChat WebRTC stack; local services only. */
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createServer as httpServer } from "node:http";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { setTimeout as delay } from "node:timers/promises";

const { fourWayNeighbors } = await import("../packages/rtchat-secure-mesh/src/layout.ts");
const root = new URL("../", import.meta.url);
const web = createRequire(new URL("apps/web/package.json", root));
const dependencies = createRequire(resolve(process.env.MESH_TEST_DEPS ?? ".", "package.json"));
const aedes = dependencies("aedes");
const { createWebSocketStream, WebSocketServer } = dependencies("ws");
const Turn = dependencies("node-turn");
const { chromium } = dependencies("playwright");
const { createServer } = await import(pathToFileURL(web.resolve("vite")).href);
const number = Number(process.env.MESH_PLAYERS ?? 200);
const maxPerPage = Number(process.env.MESH_NODES_PER_PAGE ?? 20);
assert.ok(Number.isInteger(number) && number >= 5 && number <= 1000);
assert.ok(Number.isInteger(maxPerPage) && maxPerPage >= 1 && maxPerPage <= 100);
const broker = aedes();
const listener = httpServer();
const sockets = new WebSocketServer({ server: listener });
sockets.on("connection", (socket) => broker.handle(createWebSocketStream(socket)));
await new Promise((resolveListen) => listener.listen(0, "127.0.0.1", resolveListen));
const brokerUrl = "ws://127.0.0.1:" + listener.address().port;
const topic = "stress-" + Date.now();
let brokerPackets = 0;
let brokerScorePackets = 0;
broker.on("publish", (packet, client) => {
  if (!client || !packet.topic.includes(topic)) return;
  brokerPackets++;
  if (packet.payload.toString().includes("rtchat-secure-mesh/1:")) brokerScorePackets++;
});
const turnPort = Number(process.env.MESH_TURN_PORT ?? 39883);
const relay =
  process.env.MESH_EXTERNAL_TURN === "1"
    ? undefined
    : new Turn({
        listeningIps: ["127.0.0.1"],
        relayIps: ["127.0.0.1"],
        listeningPort: turnPort,
        authMech: "long-term",
        credentials: { gopher: "stress" },
        minPort: 21000,
        maxPort: 31000,
      });
relay?.start();

const fixture = await readFile(new URL("score-room-stress-fixture.html", import.meta.url), "utf8");
const mqtt = await readFile(
  resolve(dirname(dependencies.resolve("mqtt/package.json")), "dist/mqtt.min.js"),
);
const vendor = await readFile(new URL("apps/web/public/vendor/rtchat.esm.min.js", root));
const app = await createServer({
  root: fileURLToPath(root),
  configFile: false,
  optimizeDeps: { noDiscovery: true },
  server: { host: "127.0.0.1", port: 0, watch: null },
  plugins: [
    {
      name: "local-stress-fixture",
      configureServer(vite) {
        vite.middlewares.use("/score-stress", (_req, res) => {
          res.setHeader("Content-Type", "text/html");
          res.end(fixture);
        });
        vite.middlewares.use("/local-rtchat.mjs", (_req, res) => {
          res.setHeader("Content-Type", "application/javascript");
          res.end(vendor);
        });
        vite.middlewares.use("/local-mqtt.js", (_req, res) => {
          res.setHeader("Content-Type", "application/javascript");
          res.end(mqtt);
        });
      },
    },
  ],
});
await app.listen();
const browser = await chromium.launch({
  executablePath: process.env.CHROME_BIN,
  headless: true,
  args: [
    "--no-sandbox",
    "--disable-dev-shm-usage",
    "--allow-loopback-in-peer-connection",
    "--disable-background-timer-throttling",
    "--disable-renderer-backgrounding",
    "--autoplay-policy=no-user-gesture-required",
  ],
});
console.log("Starting " + number + " RTChat peers");
const seats = Array.from({ length: number }, (_, i) => i.toString().padStart(4, "0"));
const keys = await Promise.all(
  seats.map(async () => {
    const pair = await webcrypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, [
      "sign",
      "verify",
    ]);
    return {
      private: await webcrypto.subtle.exportKey("jwk", pair.privateKey),
      spki: Buffer.from(await webcrypto.subtle.exportKey("spki", pair.publicKey)).toString("hex"),
    };
  }),
);
const pages = [];
async function collect() {
  return (await Promise.all(pages.map((p) => p.evaluate(() => window.stats())))).flat();
}
async function call(fn, arg) {
  return Promise.all(pages.map((p) => p.evaluate(fn, arg)));
}
function summarize(stats) {
  return {
    nodes: stats.length,
    links: stats.reduce((sum, s) => sum + s.connected, 0) / 2,
    minDegree: Math.min(...stats.map((s) => s.connected)),
    maxPeerConnections: Math.max(...stats.map((s) => s.rawConnections)),
    minScores: Math.min(...stats.map((s) => s.scores)),
    minReceipts: Math.min(...stats.map((s) => s.synced)),
    maxReceipts: Math.max(...stats.map((s) => s.synced)),
    complete: stats.filter((s) => s.scores === number).length,
    allReceipts: stats.filter((s) => s.synced === number).length,
  };
}
try {
  for (let start = 0; start < number; start += maxPerPage) {
    const page = await browser.newPage();
    page.on("pageerror", (error) => console.error("Chromium page error:", error.message));
    page.on("crash", () => console.error("Chromium page crashed"));
    await page.goto("http://127.0.0.1:" + app.httpServer.address().port + "/score-stress");
    await page.waitForFunction(() => typeof window.startNodes === "function");
    const mine = Array.from({ length: Math.min(maxPerPage, number - start) }, (_, i) => start + i);
    await page.evaluate((config) => window.startNodes(config), {
      seats,
      keys,
      mine,
      broker: brokerUrl,
      turn: "turn:127.0.0.1:" + turnPort,
      directed: process.env.MESH_DIRECTED_SIGNALING === "1",
      maxAgeMs: Number(process.env.MESH_MAX_QUEUE_AGE ?? 3000),
      topic,
    });
    pages.push(page);
    console.log("MQTT ready: " + (start + mine.length));
  }
  const edges = seats.flatMap((seat, i) =>
    fourWayNeighbors(number, i)
      .connections.filter((j) => j > i)
      .map((j) => [seat, seats[j]]),
  );
  const waveSize = Number(process.env.MESH_DIAL_WAVE ?? 36);
  for (let offset = 0; offset < edges.length; offset += waveSize) {
    const wave = edges.slice(offset, offset + waveSize);
    await call((pairs) => window.permit(pairs), wave);
    await call((ids) => window.dial(ids), [...new Set(wave.flat())]);
    await delay(550);
    if (offset === 0 || offset % (waveSize * 4) === 0)
      console.log(
        "Opened link batch",
        Math.min(offset + waveSize, edges.length),
        "/",
        edges.length,
        JSON.stringify(summarize(await collect())),
      );
  }
  for (let i = 0; i < 6; i++) {
    await call(() => window.dial());
    await delay(2500);
    const state = summarize(await collect());
    console.log("Link check", JSON.stringify(state));
    if (state.minDegree >= Math.min(3, number - 1) && state.links === edges.length) break;
  }
  const initial = summarize(await collect());
  assert.equal(initial.nodes, number);
  assert.ok(initial.minDegree >= 2);
  assert.ok(initial.maxPeerConnections <= 8);
  let concurrentRound;
  if (process.env.MESH_STRESS_VOICE === "1") {
    const connected = new Map((await collect()).map((node) => [node.id, new Set(node.neighbors)]));
    const voiceEdges = edges.filter(
      ([a, b]) => connected.get(a)?.has(b) && connected.get(b)?.has(a),
    );
    const fanout = Number(process.env.MESH_AUDIO_FANOUT ?? 3);
    const cutoff = Number(process.env.MESH_AUDIO_DIRECT_CUTOFF ?? 9);
    const directFanout = Number(process.env.MESH_AUDIO_DIRECT_FANOUT ?? 8);
    await call((config) => window.startVoice(config), {
      edges: voiceEdges,
      fanout,
      maxSpeakers: 3,
      cutoff,
      directFanout,
    });
    const statuses = async () => (await call(() => window.voiceStats())).flat();
    const waitFor = async (condition, message) => {
      for (let i = 0; i < 60; i++) {
        const state = await statuses();
        if (condition(state)) return state;
        await delay(200);
      }
      const state = await statuses();
      console.log("Voice status", JSON.stringify(state.slice(0, 8)));
      assert.fail(message);
    };
    const requested = [1, 2, 3, 4];
    await call((req) => window.speak(req), { indexes: requested, enabled: true });
    const floor = await waitFor(
      (state) =>
        state.filter((row) => row.maySpeak).length === 3 &&
        state.every(
          (row) => row.speakers.length === 3 && row.speakers.join() === state[0].speakers.join(),
        ),
      "All peers see only three open mics",
    );
    const active = floor.filter((row) => row.maySpeak).map((row) => Number(row.id));
    const waiting = requested.find((i) => !active.includes(i));
    assert.ok(waiting);
    await call((ids) => window.startAudio(ids), requested);
    let peakPcm = 0;
    async function recordWindow() {
      const start = Date.now();
      for (let i = 0; i < 24; i++) {
        const samples = await call(() => window.sampleAudio());
        peakPcm = Math.max(peakPcm, ...samples);
        await delay(100);
      }
      return { seconds: (Date.now() - start) / 1000, counts: await counts() };
    }
    async function counts() {
      return (await statuses()).flatMap((row) =>
        active.filter((i) => i !== Number(row.id)).map((i) => row.frames[seats[i]] ?? 0),
      );
    }
    function fps(values, seconds) {
      const sorted = values.toSorted((a, b) => a - b);
      return {
        min: Math.round(sorted[0] / seconds),
        p50: Math.round(sorted[Math.floor(values.length / 2)] / seconds),
      };
    }
    await delay(300);
    const preVoice = await counts();
    const steady = await recordWindow();
    const frameCounts = steady.counts.map((value, i) => value - preVoice[i]);
    const steadyFps = fps(frameCounts, steady.seconds);
    const steadyCadencePassed = steadyFps.min >= 25;
    console.log("Voice steady cadence", JSON.stringify({ steadyFps, steadyCadencePassed }));
    let overlapFps;
    if (process.env.MESH_STRESS_CHURN !== "1") {
      const start = Date.now();
      const submit = call(() => window.fire());
      const overlap = await recordWindow();
      concurrentRound = { start, fired: (await submit).flat() };
      overlapFps = fps(
        overlap.counts.map((value, i) => value - steady.counts[i]),
        overlap.seconds,
      );
    }
    const heard = frameCounts.filter(Boolean).length;
    assert.equal(
      heard,
      frameCounts.length,
      "Every other listener should receive each active voice",
    );
    assert.ok(peakPcm > 0.005, "Decoded PCM must reach the Web Audio output");
    const voiceStates = await statuses();
    const peerCap = number <= cutoff && directFanout > 0 ? 8 : fanout;
    assert.ok(voiceStates.every((row) => row.degree <= peerCap));
    const directPairs = voiceStates.reduce(
      (sum, row) => sum + row.directFrom.filter((who) => active.includes(Number(who))).length,
      0,
    );
    if (process.env.MESH_EXPECT_DIRECT_PAIRS !== undefined)
      assert.equal(directPairs, Number(process.env.MESH_EXPECT_DIRECT_PAIRS));
    if (process.env.MESH_EXPECT_ALL_AVAILABLE_DIRECT === "1") {
      const physicalEdges = new Set(voiceEdges.map(([a, b]) => a + "/" + b));
      for (const row of voiceStates) {
        const availableActive = active
          .map((i) => seats[i])
          .filter((who) => physicalEdges.has([who, row.id].sort().join("/")));
        assert.deepEqual(
          row.directFrom.filter((who) => active.includes(Number(who))).sort(),
          availableActive.sort(),
        );
      }
    }
    assert.ok((await statuses()).every((row) => !row.frames[seats[waiting]]));
    await call((index) => window.speak({ indexes: [index], enabled: false }), active[0]);
    await waitFor(
      (state) =>
        state.find((row) => Number(row.id) === waiting)?.maySpeak &&
        state.filter((row) => row.maySpeak).length === 3 &&
        state.every((row) => !row.speakers.includes(seats[active[0]])),
      "Queued caller takes freed microphone",
    );
    const errors = (await call(() => window.nodeErrors)).flat();
    assert.deepEqual(errors, []);
    await call(() => {
      for (const n of window.nodes) n.audioStop?.();
    });
    console.log(
      "VOICE TRANSPORT PASS",
      JSON.stringify({
        clients: number,
        floorCap: 3,
        fanout,
        speakers: active,
        promoted: waiting,
        listenerStreamPairs: heard,
        directPairs,
        relayedPairs: heard - directPairs,
        steadyFps,
        steadyCadencePassed,
        overlapFps,
        overlapCadencePassed: overlapFps === undefined ? null : overlapFps.min >= 25,
        peakPcm,
      }),
    );
  }
  const start = concurrentRound?.start ?? Date.now();
  const offline = seats.filter((_, i) => i % Number(process.env.MESH_CHURN_EVERY ?? 17) === 8);
  if (process.env.MESH_STRESS_CHURN === "1") await call((ids) => window.cut(ids), offline);
  const fired = concurrentRound?.fired ?? (await call(() => window.fire())).flat();
  assert.equal(fired.filter(Boolean).length, number);
  if (process.env.MESH_STRESS_CHURN === "1") {
    await delay(1200);
    await call((ids) => window.resume(ids), offline);
    await call((ids) => window.dial(ids), offline);
  }
  let last = initial;
  const deadline = Date.now() + Number(process.env.MESH_SCORE_TIMEOUT_MS ?? 60_000);
  for (let i = 0; Date.now() < deadline; i++) {
    const state = summarize(await collect());
    last = state;
    if (i % 4 === 0) console.log("Round", JSON.stringify(state));
    if (state.complete === number && state.allReceipts === number) break;
    if (i % 8 === 0 && i > 0) await call(() => window.resetRepair());
    if (i % 12 === 0 && process.env.MESH_STRESS_CHURN === "1") {
      await call((ids) => window.dial(ids), offline);
      await call((ids) => window.reseed(ids), offline);
    }
    await call(() => window.repair());
    await delay(150);
  }
  if (last.complete !== number || last.allReceipts !== number) {
    const matrix = (await call(() => window.missing())).flat();
    for (const field of ["scoreAuthors", "receiptAuthors"]) {
      const missing = seats
        .map((author) => ({
          author,
          missingAt: matrix.filter((row) => !row[field].includes(author)).length,
        }))
        .sort((a, b) => b.missingAt - a.missingAt);
      console.log(field, JSON.stringify(missing.slice(0, 8)));
    }
    const digests = [...new Set(matrix.map((row) => row.scoreHash))];
    console.log("Distinct scoreboard digests", JSON.stringify(digests.slice(0, 8)));
  }
  assert.equal(last.complete, number, "Every active node should have every signed score");
  assert.equal(last.allReceipts, number, "Every node should see every exact-scoreboard receipt");
  assert.equal(brokerScorePackets, 0);
  console.log(
    "PASS",
    JSON.stringify({ ...last, elapsedMs: Date.now() - start, brokerPackets, brokerScorePackets }),
  );
} finally {
  await call(() => window.stop()).catch(() => undefined);
  await browser.close();
  await app.close();
  for (const socket of sockets.clients) socket.terminate();
  broker.close();
  relay?.stop();
  listener.close();
}
