/** Exercise the production relay adapter with independent stock RTChat instances, on one host. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
import { performance } from "node:perf_hooks";
import {
  summarizeShard,
  leaderboardRootSpan,
} from "../packages/rtchat-secure-mesh/src/globalLeaderboard.ts";

const root = new URL("../", import.meta.url);
const web = createRequire(new URL("apps/web/package.json", root));
const dependencies = createRequire(resolve(process.env.MESH_TEST_DEPS ?? ".", "package.json"));
const { chromium } = dependencies("playwright");
const aedes = dependencies("aedes");
const Turn = dependencies("node-turn");
const turnPort = Number(process.env.MESH_TURN_PORT ?? 39983);
const turn = new Turn({
  listeningIps: ["127.0.0.1"],
  relayIps: ["127.0.0.1"],
  listeningPort: turnPort,
  authMech: "long-term",
  credentials: { gopher: "stress" },
  minPort: 32000,
  maxPort: 36000,
});
turn.start();
const { createWebSocketStream, WebSocketServer } = dependencies("ws");
const { createServer: vite } = await import(pathToFileURL(web.resolve("vite")).href);
const count = Number(process.env.MESH_PLAYERS ?? 200);
assert.ok(Number.isInteger(count) && count >= 16 && count <= 1000);
const topic = "leaderboard-lab-" + Date.now();
const config = {
  matchId: topic,
  playerCount: count,
  shardSize: 8,
  maxScore: 1000,
  bucketWidth: 20,
};
const placements = [];
const leaves = [];
const id = (i) => "B" + String(i).padStart(5, "0");
function tree(firstShard, span, parent) {
  if (firstShard * config.shardSize >= count) return undefined;
  const name = id(placements.length);
  const placement = { firstShard, span, parent, viewers: [] };
  placements.push({ name, placement });
  if (span === 1) leaves.push({ name, placement });
  else {
    placement.left = tree(firstShard, span / 2, name);
    placement.right = tree(firstShard + span / 2, span / 2, name);
  }
  return name;
}
tree(0, leaderboardRootSpan(config));
let viewer = 0;
while (placements.length < count) {
  const leaf = leaves[viewer++ % leaves.length];
  const name = id(placements.length);
  leaf.placement.viewers.push(name);
  placements.push({
    name,
    placement: {
      firstShard: leaf.placement.firstShard,
      span: 1,
      parent: leaf.name,
      viewers: [],
      viewer: true,
    },
  });
}
const links = placements.flatMap(({ name, placement }) =>
  placement.parent ? [[name, placement.parent]] : [],
);
const broker = aedes();
const listener = createServer();
const sockets = new WebSocketServer({ server: listener });
sockets.on("connection", (socket) => broker.handle(createWebSocketStream(socket)));
await new Promise((done) => listener.listen(0, "127.0.0.1", done));
const brokerUrl = "ws://127.0.0.1:" + listener.address().port;
let leaked = 0;
broker.on("publish", (packet, client) => {
  if (client && packet.payload.toString().includes("gopher-board-v1:")) leaked++;
});
const assets = new Map(
  await Promise.all(
    [
      ["/board-lab", new URL("leaderboard-rtc-fixture.html", import.meta.url), "text/html"],
      [
        "/local-mqtt.js",
        resolve(dirname(dependencies.resolve("mqtt/package.json")), "dist/mqtt.min.js"),
        "text/javascript",
      ],
      [
        "/local-rtchat.mjs",
        new URL("apps/web/public/vendor/rtchat.esm.min.js", root),
        "text/javascript",
      ],
    ].map(async ([path, file, type]) => [path, { data: await readFile(file), type }]),
  ),
);
const app = await vite({
  root: fileURLToPath(root),
  configFile: false,
  optimizeDeps: { noDiscovery: true },
  server: { host: "127.0.0.1", port: 0, watch: null },
  plugins: [
    {
      name: "leaderboard-lab-fixture",
      configureServer(server) {
        for (const [path, { type, data }] of assets)
          server.middlewares.use(path, (_req, res) => {
            res.setHeader("Content-Type", type);
            res.end(data);
          });
      },
    },
  ],
});
await app.listen();
const browser = await chromium.launch({
  executablePath: process.env.CHROME_BIN,
  args: [
    "--no-sandbox",
    "--disable-dev-shm-usage",
    "--allow-loopback-in-peer-connection",
    "--disable-background-timer-throttling",
  ],
});
console.log("Starting %d RTChat clients with %d tree links", count, links.length);
const pages = [];
const call = (fn, arg) => Promise.all(pages.map((page) => page.evaluate(fn, arg)));
async function waitFor(accept, label) {
  let observed;
  for (let tries = 0; tries < 80; tries++) {
    const states = (await call(() => window.boardStatus())).flat();
    if (states.length === count && states.every(accept)) return states;
    observed = states;
    await delay(300);
    if (tries % 5 === 0)
      await call(() => {
        window.dial();
        window.repair();
      });
  }
  console.error("Last observed", observed?.slice(0, 8));
  throw Error("Timed out: " + label);
}
try {
  for (let i = 0; i < count; i += 25) {
    const page = await browser.newPage();
    page.on("pageerror", (error) => console.error(error.message));
    await page.goto("http://127.0.0.1:" + app.httpServer.address().port + "/board-lab");
    await page.waitForFunction(() => typeof window.install === "function");
    await page.evaluate((args) => window.install(args), {
      topic,
      turn: "turn:127.0.0.1:" + turnPort,
      config,
      broker: brokerUrl,
      placements: placements.slice(i, i + 25),
    });
    pages.push(page);
    console.log("MQTT ready: %d", Math.min(i + 25, count));
  }
  for (let i = 0; i < links.length; i += 30) {
    await call((edges) => window.permit(edges), links.slice(i, i + 30));
    await call(() => window.dial());
    await delay(300);
  }
  await waitFor((state) => state.links === state.expected, "WebRTC links");
  const start = performance.now();
  await call(() => window.publish());
  const states = await waitFor(
    ({ snapshot }) => snapshot?.final && snapshot.resolved === count,
    "complete leaderboard",
  );
  const reference = summarizeShard(
    { ...config, shardSize: count },
    0,
    Array.from({ length: count }, (_, seat) => ({ seat, score: (seat * 71) % 1001 })),
    true,
  );
  for (const { snapshot } of states) {
    assert.deepEqual(snapshot.podium, reference.podium);
    assert.deepEqual(snapshot.histogram, reference.histogram);
  }
  const maxConnections = Math.max(...states.map((state) => state.physical));
  assert.ok(maxConnections <= 10);
  assert.equal(leaked, 0);
  console.log(
    JSON.stringify({
      clients: count,
      links: links.length,
      maxConnections,
      resultsMs: Math.round(performance.now() - start),
      leaderboardPayloadsOnMqtt: leaked,
    }),
  );
} finally {
  await call(() => window.stop()).catch(() => undefined);
  await browser.close();
  turn.stop();
  await app.close();
  for (const socket of sockets.clients) socket.terminate();
  sockets.close();
  broker.close();
  listener.close();
}
