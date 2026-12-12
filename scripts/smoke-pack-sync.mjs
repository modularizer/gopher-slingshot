/** Real Gopher consent and required course browser test; MQTT is local and carries signaling only. */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const deps = process.env.VOICE_TEST_DEPS;
if (!deps)
  throw Error("Set VOICE_TEST_DEPS to a folder with aedes, ws, mqtt and node-turn installed.");
const require = createRequire(join(resolve(deps), "package.json"));
const broker = require("aedes")();
const Turn = require("node-turn");
const turnPort = Number(process.env.PACK_TEST_TURN_PORT ?? 39969);
const turn = new Turn({
  listeningIps: ["127.0.0.1"],
  relayIps: ["127.0.0.1"],
  listeningPort: turnPort,
  minPort: 20180,
  maxPort: 20200,
  authMech: "long-term",
  credentials: { gopher: "test-only" },
});
turn.start();
const { WebSocketServer, createWebSocketStream } = require("ws");
const mqttScript = await readFile(join(deps, "node_modules/mqtt/dist/mqtt.min.js"));
const { chromium } = await import(
  process.env.PLAYWRIGHT_MODULE ? pathToFileURL(process.env.PLAYWRIGHT_MODULE).href : "playwright"
);
const server = createServer();
const sockets = new WebSocketServer({ server });
sockets.on("connection", (socket) => broker.handle(createWebSocketStream(socket)));
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const signaling = "ws://127.0.0.1:" + server.address().port;
let leaked = 0;
broker.on("publish", (packet) => {
  if (String(packet.payload).includes("gopher-pack:1:")) leaked++;
});
const port = process.env.PACK_TEST_PORT || "4209";
const origin = "http://127.0.0.1:" + port;
const web = fileURLToPath(new URL("../apps/web/", import.meta.url));
const vite = spawn(
  join(web, "node_modules", ".bin", "vite"),
  ["--host", "127.0.0.1", "--port", port, "--strictPort"],
  {
    cwd: web,
    env: {
      ...process.env,
      GOPHER_HTTP: "1",
      VITE_MQTT_BROKER: signaling,
      VITE_ICE_SERVERS: JSON.stringify([
        { urls: "turn:127.0.0.1:" + turnPort, username: "gopher", credential: "test-only" },
      ]),
    },
    stdio: "inherit",
  },
);
const browser = await chromium.launch({
  executablePath: process.env.CHROME_BIN,
  args: [
    "--no-sandbox",
    "--disable-dev-shm-usage",
    "--enable-webgl",
    "--use-gl=angle",
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
    "--disable-features=WebRtcHideLocalIpsWithMdns",
    "--allow-loopback-in-peer-connection",
    "--disable-background-timer-throttling",
    "--disable-renderer-backgrounding",
  ],
});
async function profile(name) {
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    reducedMotion: "reduce",
  });
  await ctx.route("**/*", (route) => {
    const url = route.request().url();
    if (url.startsWith("https://unpkg.com/mqtt/"))
      return route.fulfill({ body: mqttScript, contentType: "application/javascript" });
    return url.startsWith(origin + "/") ? route.continue() : route.abort();
  });
  await ctx.addInitScript((name) => {
    if (window.top !== window) return;
    localStorage.setItem("gopher-guide-completed-v2", "yes");
    localStorage.setItem("gopher-room-name", name);
    sessionStorage.setItem(
      "gopher-peer-id-v1",
      name === "PackAuthor" ? "100000000001" : "900000000002",
    );
    localStorage.setItem("gopher-aim-controls", "drag");
    Object.defineProperty(navigator, "deviceMemory", { value: 8 });
    Object.defineProperty(navigator, "connection", {
      value: Object.assign(new EventTarget(), { effectiveType: "4g", downlink: 15, rtt: 30 }),
    });
    window.packLinks = [];
    const Peer = window.RTCPeerConnection;
    window.RTCPeerConnection = class extends Peer {
      constructor(...args) {
        super(...args);
        window.packLinks.push(this);
      }
    };
  }, name);
  const p = await ctx.newPage();
  p.on("pageerror", (error) => {
    console.log(name, error.message);
  });
  if (process.env.PACK_TEST_DEBUG)
    p.on("console", (msg) => {
      if (!/failed to load resource/i.test(msg.text())) console.log(name, msg.text().slice(0, 300));
    });
  return p;
}
function records(page) {
  return page.evaluate(
    () =>
      new Promise((resolve) => {
        const request = indexedDB.open("gopher-creator-packs-v1", 1);
        request.onupgradeneeded = () =>
          request.result.createObjectStore("packs", { keyPath: "hash" });
        request.onsuccess = () => {
          const db = request.result;
          const all = db.transaction("packs").objectStore("packs").getAll();
          all.onsuccess = () => {
            resolve(
              all.result.map(({ hash, source, file }) => ({ hash, source, size: file.size })),
            );
            db.close();
          };
        };
      }),
  );
}
const folder = process.env.PACK_TEST_FOLDER;
if (!folder) throw Error("Set PACK_TEST_FOLDER to a scaffolded pack folder.");
const packPage = origin + "/creator-packs.html";
try {
  for (let tries = 0; tries < 100; tries++) {
    if (
      await fetch(packPage).then(
        (r) => r.ok,
        () => false,
      )
    )
      break;
    if (tries === 99) throw Error("Vite did not start.");
    await new Promise((done) => setTimeout(done, 100));
  }
  const author = await profile("PackAuthor");
  const receiver = await profile("PackReceiver");
  await author.goto(packPage);
  await author.getByRole("button", { name: /Add pack/ }).click();
  await author.getByLabel("Open pack folder").setInputFiles(folder);
  await author.getByRole("button", { name: "Save on this device" }).click();
  await author.getByRole("button", { name: /^Disable / }).waitFor();
  await author.reload();
  await author.getByRole("button", { name: /^Disable / }).waitFor();
  console.log("Local save persisted after reload", await records(author));
  await receiver.goto(packPage);

  const room = origin + "/cities/world-mix/3/easy/GPKS";
  await author.goto(room);
  await author.locator('[data-optional-room-ready="true"] [data-game-phase="lobby"]').waitFor();
  await receiver.goto(room);
  await Promise.all(
    [author, receiver].map((p) =>
      p
        .locator('[data-optional-room-ready="true"] [data-game-phase="lobby"]')
        .waitFor({ timeout: 50_000 }),
    ),
  );
  await receiver.waitForFunction(
    () => window.packLinks.some((p) => p.connectionState === "connected"),
    {},
    { timeout: 30_000 },
  );
  await receiver.waitForTimeout(4000);
  assert.deepEqual(await records(receiver), []);
  console.log("Connected by actual WebRTC; nothing arrived without an offer.");
  const start = author.getByRole("button", { name: "Start game", exact: true });
  async function share() {
    const profile = author.getByRole("dialog", { name: /^My Gopher/ });
    if (!(await profile.isVisible())) {
      await author.getByRole("button", { name: /^My Gopher ·/ }).click();
      await profile.getByRole("button", { name: "Packs", exact: true }).click();
    }
    await profile.getByRole("button", { name: "Share a creator pack" }).click();
    const offer = author.getByRole("dialog", { name: "Share a pack" });
    await offer.getByRole("button", { name: "Required course" }).click();
    await offer.getByRole("button", { name: "Atlantic Hop", exact: true }).click();
    await offer.getByRole("button", { name: "Atlantic Hop: Trivia", exact: true }).click();
    await offer.getByRole("button", { name: "Require course & offer pack" }).click();
    await offer.getByText(/Offered to 1 of 1/).waitFor();
    await offer.getByRole("button", { name: "Close" }).click();
    await profile.getByRole("button", { name: "Close profile" }).click();
  }
  await share();
  const incoming = receiver.getByRole("dialog", { name: "Pack offer" });
  await incoming.waitFor({ timeout: 20_000 });
  assert.equal(await start.isDisabled(), true);
  assert.deepEqual(await records(receiver), []);
  await incoming.getByRole("button", { name: "Decline" }).click();
  await incoming.waitFor({ state: "hidden" });
  assert.deepEqual(await records(receiver), []);
  assert.equal(await start.isDisabled(), true);
  console.log("Declining transferred nothing and kept the required course blocked.");
  await receiver.waitForTimeout(8200);
  await share();
  await incoming.getByRole("button", { name: "Accept & download" }).click();
  const end = Date.now() + 40_000;
  let received = [];
  while (Date.now() < end) {
    received = await records(receiver);
    if (received.length && (await start.isEnabled())) break;
    await receiver.waitForTimeout(500);
  }
  const [owned] = await records(author);
  assert.deepEqual(received, [{ ...owned, source: "room" }]);
  assert.equal(leaked, 0);
  assert.equal(await start.isEnabled(), true);
  await start.click();
  await Promise.all(
    [author, receiver].map((p) =>
      p
        .getByText(/Nobel Peace Prize awarded|city is home to the Jerónimos Monastery/)
        .first()
        .waitFor({ timeout: 25_000 }),
    ),
  );
  console.log("After both players accepted, the real game started the shared trivia course.");
} finally {
  await browser.close();
  vite.kill();
  for (const socket of sockets.clients) socket.terminate();
  sockets.close();
  server.close();
  broker.close();
  turn.stop();
}
