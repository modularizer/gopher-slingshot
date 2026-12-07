/** Test the vendored RTChat data channels with a real local MQTT broker and two Chromium clients. */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { generateKeyPairSync, randomUUID } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { openFeedbackStore } from "./telemetry-collector/feedback-store.mjs";
import {
  readFeedbackDashboard,
  readHistoryDashboard,
} from "./telemetry-collector/history-store.mjs";
import { ownerDecryptor } from "./telemetry-collector/owner-envelope.mjs";
import { createOwnerRelay } from "./telemetry-collector/owner-relay.mjs";

const dependencies = process.env.OWNER_RTC_DEPS;
if (!dependencies)
  throw new Error("Set OWNER_RTC_DEPS to a directory with aedes, ws, and mqtt installed.");
const require = createRequire(pathToFileURL(join(resolve(dependencies), "package.json")));
const createBroker = require("aedes");
const { WebSocketServer, createWebSocketStream } = require("ws");
const mqttScript = await readFile(
  join(resolve(dependencies), "node_modules/mqtt/dist/mqtt.min.js"),
);
const { chromium } = await import(
  process.env.PLAYWRIGHT_MODULE ? pathToFileURL(process.env.PLAYWRIGHT_MODULE).href : "playwright"
);
const port = process.env.OWNER_RTC_TEST_PORT || "4198";
const origin = "http://127.0.0.1:" + port;
const key = "local-rtc-playtest-" + "q".repeat(26);
const temp = await mkdtemp(join(tmpdir(), "gopher-owner-rtc-"));
const dbPath = join(temp, "feedback.sqlite");
const pair = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
  publicKeyEncoding: { type: "spki", format: "der" },
});
const privateHost = ownerDecryptor(pair.privateKey);
const storage = openFeedbackStore(dbPath);
const deliver = createOwnerRelay({ recipient: privateHost, store: storage, enrollment: key });
const mqtt = createBroker();
const wsServer = createServer();
const websockets = new WebSocketServer({ server: wsServer });
websockets.on("connection", (socket) => mqtt.handle(createWebSocketStream(socket)));
await new Promise((resolve) => wsServer.listen(0, "127.0.0.1", resolve));
const broker = "ws://127.0.0.1:" + wsServer.address().port;
const signaling = [];
mqtt.on("publish", (packet, client) => {
  if (client) signaling.push(packet.topic + ":" + packet.payload.toString());
});

const web = fileURLToPath(new URL("../apps/web/", import.meta.url));
const vite = spawn(
  join(web, "node_modules", ".bin", "vite"),
  ["--host", "127.0.0.1", "--port", port, "--strictPort"],
  {
    cwd: web,
    env: {
      ...process.env,
      VITE_TEST_COLLECTOR_PUBLIC_KEY: pair.publicKey.toString("base64url"),
      VITE_MQTT_BROKER: broker,
      VITE_ICE_SERVERS: '[{"urls":"stun:127.0.0.1:9999"}]',
    },
    stdio: "ignore",
  },
);
const browser = await chromium.launch({
  executablePath: process.env.CHROME_BIN,
  args: [
    "--no-sandbox",
    "--disable-features=WebRtcHideLocalIpsWithMdns",
    "--allow-loopback-in-peer-connection",
  ],
});
const secretText = "Private test report, only readable by the owner's Node process";
const telegrams = [];
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function until(check, label) {
  for (let attempt = 0; attempt < 100; attempt++) {
    if (await check()) return;
    await delay(100);
  }
  throw new Error("Timed out: " + label);
}
try {
  await until(
    () =>
      fetch(origin).then(
        (r) => r.ok,
        () => false,
      ),
    "Vite",
  );
  const owner = await browser.newContext();
  const tester = await browser.newContext();
  for (const ctx of [owner, tester]) {
    await ctx.route("**/*", (route) => {
      const url = route.request().url();
      if (url === "https://unpkg.com/mqtt/dist/mqtt.min.js")
        return route.fulfill({ body: mqttScript, contentType: "text/javascript" });
      return url.startsWith(origin + "/") ? route.continue() : route.abort();
    });
  }
  if (process.env.OWNER_RTC_NATIVE !== "1") await useDirectMessageFixture([owner, tester]);
  await owner.exposeBinding("__gopherOwnerRelay", ({ frame }, data, sender) => {
    assert.equal(frame.url(), origin + "/telemetry");
    telegrams.push(data);
    return deliver(data, sender);
  });
  const host = await owner.newPage();
  const player = await tester.newPage();
  if (process.env.DEBUG_OWNER_RTC)
    for (const page of [host, player]) {
      page.on("console", (event) => console.error(event.type(), event.text().slice(0, 220)));
      page.on("pageerror", (error) => console.error(error));
    }
  await host.goto(origin + "/telemetry");
  await host.locator("[data-owner-relay]").waitFor();
  await player.goto(origin + "/telemetry");
  const ask = (kind, payload) =>
    player.evaluate(
      async ({ kind, payload }) => {
        const { askOwner } = await import("/src/feedback/ownerRelay.ts");
        return askOwner(kind, payload);
      },
      { kind, payload },
    );
  const probe = await ask("probe", null);
  assert.equal(probe?.available, true, "authenticated probe over RTC data channel");
  const pointer = {
    id: randomUUID(),
    category: "bug",
    summary: secretText,
    description: "A private retry test.",
  };
  const jpeg = await player.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 320;
    canvas.height = 320;
    const context = canvas.getContext("2d");
    const img = context.createImageData(320, 320);
    const rand = new Uint8Array(65_536);
    crypto.getRandomValues(rand);
    for (let i = 0; i < img.data.length; i += 4) {
      img.data[i] = rand[i % rand.length];
      img.data[i + 1] = rand[(i + 1) % rand.length];
      img.data[i + 2] = rand[(i + 2) % rand.length];
      img.data[i + 3] = 255;
    }
    context.putImageData(img, 0, 0);
    return canvas.toDataURL("image/jpeg", 0.9).split(",")[1];
  });
  pointer.screenshot = { mime: "image/jpeg", data: jpeg };
  assert.equal((await ask("report", pointer))?.saved, true);
  assert.equal(readFeedbackDashboard(dbPath)[0].summary, pointer.summary);
  assert.equal((await ask("enroll", { enrollment: key }))?.enrolled, true);
  const entry = { id: randomUUID(), key: "diagnostic.runtime-type" };
  const batch = {
    version: 1,
    device: randomUUID(),
    session: randomUUID(),
    profile: {
      browser: "Chromium",
      browserMajor: 140,
      os: "Linux",
      osMajor: 0,
      build: "",
      country: "",
      form: "tab",
      deviceType: "desktop",
    },
    events: [entry],
  };
  assert.equal((await ask("history", { enrollment: key, batch }))?.saved, true);
  assert.equal(readHistoryDashboard(dbPath, Date.now(), batch.device).timeline[0].code, entry.key);
  assert.ok(telegrams.length > 8, "screenshot arrived as multiple encrypted fragments");
  if (process.env.OWNER_RTC_NATIVE === "1") assert.ok(signaling.length > 0);
  assert.doesNotMatch(
    signaling.join(" "),
    /Private test report|diagnostic\.runtime-type|local-rtc-playtest/,
  );
  assert.doesNotMatch(
    telegrams.join(" "),
    /Private test report|diagnostic\.runtime-type|local-rtc-playtest/,
  );
  console.log(
    (process.env.OWNER_RTC_NATIVE === "1" ? "Native RTChat WebRTC" : "RTChat DM fixture") +
      ": authenticated probe, encrypted report, enroll and history, and SQLite commit passed; signaling contained no report.",
  );
} finally {
  await browser.close();
  vite.kill();
  await new Promise((resolve) => mqtt.close(resolve));
  await new Promise((resolve) => websockets.close(resolve));
  await new Promise((resolve) => wsServer.close(resolve));
  storage.close();
  await rm(temp, { recursive: true, force: true });
}

async function useDirectMessageFixture(contexts) {
  const peers = new Map();
  const mockSdk = `
    export const RTCConfig = { getDefaults() { return { mqtt: { broker: "ws://127.0.0.1" } }; } };
    export class MQTTLoader {
      async load() { return { connect() { return { on() {}, subscribe() {}, publish() {}, end() {} }; } }; }
    }
    export class MQTTRTCClient {
      handlers = new Map();
      constructor(config) { this.config = config; }
      on(name, cb) { this.handlers.set(name, cb); }
      async load() {
        const url = new URL("/owner-test-relay", location.href);
        url.protocol = "ws:";
        url.searchParams.set("sender", this.config.name);
        this.socket = new WebSocket(url);
        this.socket.onmessage = ({ data }) => {
          const { event, reply, sender } = JSON.parse(data);
          this.handlers.get(event)?.(reply, sender);
        };
      }
      sendRTCDM(data, target) { this.socket.send(JSON.stringify({ data, target })); }
      disconnect() { this.socket.close(); }
    }
  `;
  for (const ctx of contexts) {
    await ctx.route("**/vendor/rtchat.esm.min.js", (route) =>
      route.fulfill({ contentType: "text/javascript", body: mockSdk }),
    );
    await ctx.routeWebSocket(/\/owner-test-relay\?/, (socket) => {
      const sender = new URL(socket.url()).searchParams.get("sender");
      for (const [name, peer] of peers) {
        peer.send(JSON.stringify({ event: "connectedtopeer", reply: sender }));
        socket.send(JSON.stringify({ event: "connectedtopeer", reply: name }));
      }
      peers.set(sender, socket);
      socket.onClose(() => peers.delete(sender));
      socket.onMessage((data) => {
        const { data: reply, target } = JSON.parse(data);
        peers.get(target)?.send(JSON.stringify({ event: "dm", reply, sender }));
      });
    });
  }
}
