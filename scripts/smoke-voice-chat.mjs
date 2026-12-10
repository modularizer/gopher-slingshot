/** Native RTChat + Chromium room voice smoke test using an isolated MQTT broker and synthetic mic. */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const deps = process.env.VOICE_TEST_DEPS;
if (!deps)
  throw new Error("Set VOICE_TEST_DEPS to a directory with aedes, ws, and mqtt installed.");
const require = createRequire(pathToFileURL(join(resolve(deps), "package.json")));
const broker = require("aedes")();
const { WebSocketServer, createWebSocketStream } = require("ws");
const mqttScript = await readFile(join(deps, "node_modules/mqtt/dist/mqtt.min.js"));
const { chromium } = await import(
  process.env.PLAYWRIGHT_MODULE ? pathToFileURL(process.env.PLAYWRIGHT_MODULE).href : "playwright"
);
const server = createServer();
const relay = new WebSocketServer({ server });
relay.on("connection", (socket) => broker.handle(createWebSocketStream(socket)));
await new Promise((ready) => server.listen(0, "127.0.0.1", ready));
const mqtt = "ws://127.0.0.1:" + server.address().port;
const payloads = [];
broker.on("publish", (packet, sender) => {
  if (sender) payloads.push(String(packet.payload));
});
const port = process.env.VOICE_TEST_PORT || "4202";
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
      VITE_MQTT_BROKER: mqtt,
      VITE_ICE_SERVERS: '[{"urls":"stun:127.0.0.1:9999"}]',
    },
    stdio: "inherit",
  },
);
const browser = await chromium.launch({
  executablePath: process.env.CHROME_BIN,
  args: [
    "--no-sandbox",
    "--disable-webgl",
    "--disable-features=WebRtcHideLocalIpsWithMdns",
    "--allow-loopback-in-peer-connection",
    "--disable-background-timer-throttling",
  ],
});
const fixturePeers = new Map();
const testFixture = process.env.VOICE_TEST_SIGNAL_FIXTURE === "1";
const controlsOnly = process.env.VOICE_TEST_CONTROLS_ONLY === "1";
const fixtureSdk = `
export class MQTTRTCClient {
  constructor({name,topic}) {
    this.handlers = {};
    const url = new URL("/voice-test-signals", window.location.href);
    url.protocol = "ws:";
    url.searchParams.set("name", name);
    url.searchParams.set("topic", topic.room);
    this.socket = new WebSocket(url);
    this.socket.onopen = () => this.handlers.mqttconnected?.();
    this.socket.onmessage = (e) => {
      const {sender,text,joined} = JSON.parse(e.data);
      if (joined) this.handlers.connectedtopeer?.(sender);
      else this.handlers.chat?.(text,sender);
    };
  }
  on(name, handler) { this.handlers[name] = handler; }
  sendRTCChat(text) { this.sendOverRTC("chat",text); }
  sendOverRTC(channel,text,target) {
    if (channel === "chat" && this.socket.readyState === WebSocket.OPEN)
      this.socket.send(JSON.stringify({text,target}));
  }
  disconnect() { this.socket.close(); }
}
`;
async function installSignalFixture(context) {
  await context.routeWebSocket(/\/voice-test-signals\?/, (socket) => {
    const search = new URL(socket.url()).searchParams;
    const member = { name: search.get("name"), topic: search.get("topic") };
    for (const [other, peer] of fixturePeers) {
      if (peer.topic !== member.topic) continue;
      socket.send(JSON.stringify({ sender: peer.name, joined: true }));
      other.send(JSON.stringify({ sender: member.name, joined: true }));
    }
    fixturePeers.set(socket, member);
    socket.onClose(() => fixturePeers.delete(socket));
    socket.onMessage((data) => {
      const { text, target } = JSON.parse(data);
      if (process.env.DEBUG_VOICE && typeof text === "string" && text.startsWith("GSV1:")) {
        const signal = JSON.parse(text.slice(5));
        if (signal.kind !== "join")
          console.log("signal", member.name, target, signal.kind, signal.ice?.sdpMLineIndex ?? "");
      }
      for (const [other, peer] of fixturePeers) {
        if (other === socket || peer.topic !== member.topic || (target && target !== peer.name))
          continue;
        other.send(JSON.stringify({ sender: member.name, text }));
      }
    });
  });
}
try {
  for (let i = 0; i < 100; i++) {
    if (
      await fetch(origin).then(
        (r) => r.ok,
        () => false,
      )
    )
      break;
    if (i === 99) throw new Error("Vite did not start");
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  const errors = [];
  async function room(width, name, watching = false, alone = false, mic = true) {
    const context = await browser.newContext({
      viewport: { width, height: 800 },
      isMobile: width < 500,
      hasTouch: width < 500,
    });
    await context.route("**/*", (route) => {
      const url = route.request().url();
      if (testFixture && url.endsWith("/vendor/rtchat.esm.min.js"))
        return route.fulfill({ body: fixtureSdk, contentType: "application/javascript" });
      if (url.startsWith("https://unpkg.com/mqtt/"))
        return route.fulfill({ body: mqttScript, contentType: "application/javascript" });
      return url.startsWith(origin + "/") ? route.continue() : route.abort();
    });
    if (testFixture) await installSignalFixture(context);
    await context.addInitScript(
      ({ name, mic }) => {
        localStorage.setItem("gopher-room-name", name);
        window.voiceTestRequests = [];
        window.voiceTestHasMic = mic;
        navigator.mediaDevices.enumerateDevices = async () => [
          { kind: "audiooutput", deviceId: "speaker", groupId: "", label: "" },
          ...(window.voiceTestHasMic
            ? [{ kind: "audioinput", deviceId: "mic", groupId: "", label: "" }]
            : []),
        ];
        window.voiceTestConnections = [];
        const actualPeerConnection = window.RTCPeerConnection;
        window.RTCPeerConnection = class extends actualPeerConnection {
          constructor(...args) {
            super(...args);
            window.voiceTestConnections.push(this);
            this.addEventListener("connectionstatechange", () =>
              console.log("voice connection", this.connectionState),
            );
            this.addEventListener("track", (e) => console.log("voice track", e.track.kind));
          }
        };
        window.voiceTestTracks = [];
        navigator.mediaDevices.getUserMedia = async (constraints) => {
          window.voiceTestRequests.push(constraints);
          if (constraints.video) throw new Error("Voice attempted to open the camera");
          const ctx = new AudioContext();
          await ctx.resume();
          const tone = ctx.createOscillator();
          const gain = ctx.createGain();
          gain.gain.value = 0.4;
          const dest = ctx.createMediaStreamDestination();
          tone.connect(gain).connect(dest);
          tone.start();
          const track = dest.stream.getAudioTracks()[0];
          window.voiceTestTracks.push(track);
          return dest.stream;
        };
      },
      { name, mic },
    );
    const page = await context.newPage();
    page.on("pageerror", (error) => errors.push(error.message));
    if (process.env.DEBUG_VOICE)
      page.on("console", (m) => {
        if (
          /voice|connected|subscribed|MQTT|WebRTC|offer|RTCChat/i.test(m.text()) ||
          m.type() === "error"
        )
          console.log(name, m.text().slice(0, 240));
      });
    await page.goto(origin + "/cities/world-mix/3/easy/VOQA" + (watching ? "?watch=1" : ""));
    const tray = page.getByRole("button", { name: "Open voice chat" });
    const welcome = page.getByRole("button", { name: "I’ve got it" });
    const ready = alone ? page.getByRole("button", { name: "Start game", exact: true }) : tray;
    try {
      await welcome.or(ready).first().waitFor({ timeout: 25_000 });
    } catch (error) {
      console.error(name, "page content", (await page.locator("body").innerText()).slice(0, 1800));
      throw error;
    }
    if (await welcome.isVisible()) await welcome.click();
    await ready.waitFor();
    if (alone)
      assert.equal(await tray.count(), 0, "waiting alone does not render the voice button");
    else assert.equal(await tray.getAttribute("aria-expanded"), "false");
    assert.equal(await page.evaluate(() => window.voiceTestRequests.length), 0);
    return page;
  }
  const host = await room(1100, "Host", false, true);
  const mobile = await room(390, "Guest", false, false, false);
  assert.equal(
    await host.getByRole("button", { name: "Open voice chat" }).count(),
    0,
    "a listener does not make the host call button appear",
  );
  await mobile.evaluate(() => {
    window.voiceTestHasMic = true;
    navigator.mediaDevices.dispatchEvent(new Event("devicechange"));
  });
  await host.getByRole("button", { name: "Open voice chat" }).waitFor();
  const observer = await room(390, "Observer", true);
  const start = host.getByRole("button", { name: "Start voice call", exact: true });
  const invite = (page) => page.getByRole("region", { name: "Voice chat invitation" });
  await host.getByRole("button", { name: "Open voice chat" }).click();
  await start.click();
  for (const page of [host, mobile, observer]) {
    await invite(page).waitFor();
    await invite(page).getByRole("button", { name: "Dismiss", exact: true }).click();
    assert.equal(await page.evaluate(() => window.voiceTestRequests.length), 0);
  }
  await start.click();
  for (const page of [host, mobile, observer]) await invite(page).waitFor();
  await invite(mobile).getByRole("button", { name: "Dismiss", exact: true }).click();
  await invite(host).getByRole("button", { name: "Join muted", exact: true }).click();
  await invite(observer).getByRole("button", { name: "Join unmuted", exact: true }).click();
  for (const page of [mobile, observer])
    await page.getByRole("button", { name: "Open voice chat" }).click();
  await mobile.getByRole("button", { name: "Join voice", exact: true }).click();
  await invite(mobile).getByRole("button", { name: "Join muted", exact: true }).click();
  for (const page of [host, mobile])
    assert.equal(
      await page.evaluate(() => window.voiceTestRequests.length),
      0,
      "Join muted does not request a microphone",
    );
  for (const page of [host, mobile, observer])
    await page.waitForFunction(
      () => document.querySelectorAll(".gopher-voice-person[data-joined=true]").length === 3,
    );
  for (const page of controlsOnly ? [observer] : [host, mobile, observer]) {
    try {
      await page
        .locator(".gopher-voice-person[data-speaking=true]")
        .first()
        .waitFor({ timeout: 15_000 });
    } catch (error) {
      for (const participant of [host, mobile, observer])
        console.error(
          await participant.evaluate(async () => ({
            url: location.href,
            requests: window.voiceTestRequests,
            connections: await Promise.all(
              window.voiceTestConnections.map(async (pc) => ({
                state: pc.connectionState,
                ice: pc.iceConnectionState,
                signaling: pc.signalingState,
                tracks: pc.getSenders().map((s) => s.track?.kind),
                stats: [...(await pc.getStats()).values()]
                  .filter((s) => s.type === "inbound-rtp" || s.type === "outbound-rtp")
                  .map((s) => [s.type, s.bytesReceived ?? s.bytesSent]),
              })),
            ),
          })),
        );
      throw error;
    }
  }
  const args = await observer.evaluate(() => window.voiceTestRequests);
  assert.equal(args.length, 1);
  assert.equal(args[0].video, false);
  assert.equal(
    payloads.some((packet) => packet.includes("GSV1:")),
    false,
    "room voice signaling stays off MQTT",
  );
  await observer.getByRole("button", { name: "Mute mic", exact: true }).click();
  await observer.waitForFunction(() => window.voiceTestTracks.at(-1)?.readyState === "ended");
  if (!controlsOnly)
    await mobile
      .locator(".gopher-voice-person[data-speaking=true]")
      .first()
      .waitFor({ state: "hidden" });
  await observer.getByRole("button", { name: "Quiet shots", exact: true }).click();
  await observer.getByRole("button", { name: "Unmute mic", exact: true }).click();
  await observer.getByRole("button", { name: "Mute mic", exact: true }).waitFor();
  await host.getByRole("button", { name: "Start game", exact: true }).click();
  await observer.waitForFunction(() => window.voiceTestTracks.at(-1)?.enabled === false);
  assert.equal(await observer.evaluate(() => window.voiceTestTracks.at(-1)?.readyState), "live");
  await observer.getByRole("button", { name: "Leave voice chat", exact: true }).click();
  await observer.waitForFunction(() => window.voiceTestTracks.at(-1)?.readyState === "ended");
  assert.deepEqual(errors, []);
  console.log(
    "PASS: desktop, phone and observer opt in from lobby; audio-only capture, automatic shot mute, and hang-up cleanup.",
  );
  if (controlsOnly)
    console.log("Audio delivery between browsers was not asserted in controls-only mode.");
  else console.log("PASS: real WebRTC audio reached both peers.");
} finally {
  await browser.close();
  vite.kill("SIGTERM");
  for (const socket of relay.clients) socket.terminate();
  broker.close();
  server.close();
}
