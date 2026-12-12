/** Two actual Gopher clients exchange room text over vendored RTChat; MQTT carries signaling only. */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir, readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const deps = process.env.VOICE_TEST_DEPS;
if (!deps)
  throw new Error(
    "Set VOICE_TEST_DEPS to a directory with aedes, ws, mqtt and node-turn installed.",
  );
const require = createRequire(join(resolve(deps), "package.json"));
const broker = require("aedes")();
const Turn = require("node-turn");
const turnPort = Number(process.env.TEXT_TEST_TURN_PORT ?? 39981);
const turn = new Turn({
  listeningIps: ["127.0.0.1"],
  relayIps: ["127.0.0.1"],
  listeningPort: turnPort,
  minPort: 20210,
  maxPort: 20230,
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
const relay = new WebSocketServer({ server });
relay.on("connection", (socket) => broker.handle(createWebSocketStream(socket)));
await new Promise((ready) => server.listen(0, "127.0.0.1", ready));
const brokerPayloads = [];
broker.on("publish", (packet, sender) => {
  if (sender) brokerPayloads.push(String(packet.payload));
});
const port = process.env.TEXT_TEST_PORT || "4986";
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
      VITE_MQTT_BROKER: "ws://127.0.0.1:" + server.address().port,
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
    "--use-fake-device-for-media-stream",
    "--use-gl=angle",
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
    "--disable-background-timer-throttling",
    "--disable-renderer-backgrounding",
    "--disable-features=WebRtcHideLocalIpsWithMdns",
    "--allow-loopback-in-peer-connection",
  ],
});
const errors = [];
try {
  for (let i = 0; i < 100; i++) {
    if (
      await fetch(origin).then(
        (response) => response.ok,
        () => false,
      )
    )
      break;
    if (i === 99) throw new Error("Vite did not start");
    await new Promise((ready) => setTimeout(ready, 100));
  }
  async function room(name, width, code) {
    const context = await browser.newContext({
      viewport: { width, height: 780 },
      isMobile: width < 500,
      hasTouch: width < 500,
      reducedMotion: "reduce",
    });
    await context.route("**/*", (route) => {
      const url = route.request().url();
      if (url.startsWith("https://unpkg.com/mqtt/"))
        return route.fulfill({ body: mqttScript, contentType: "application/javascript" });
      return url.startsWith(origin + "/") ? route.continue() : route.abort();
    });
    await context.addInitScript((name) => {
      if (window.top !== window) return;
      localStorage.setItem("gopher-guide-completed-v2", "yes");
      localStorage.setItem("gopher-room-name", name);
      const id =
        name === "Scout" ? "100000000001" : name === "Moxie" ? "900000000002" : "900000000003";
      sessionStorage.setItem("gopher-peer-id-v1", id);
      Object.defineProperty(navigator, "deviceMemory", { value: 8 });
      Object.defineProperty(navigator, "connection", {
        value: Object.assign(new EventTarget(), { effectiveType: "4g", downlink: 15, rtt: 30 }),
      });
      window.chatTestChannels = [];
      const RTC = window.RTCPeerConnection;
      window.RTCPeerConnection = class extends RTC {
        constructor(...args) {
          super(...args);
          this.addEventListener("datachannel", ({ channel }) =>
            window.chatTestChannels.push(channel),
          );
        }
        createDataChannel(...args) {
          const channel = super.createDataChannel(...args);
          window.chatTestChannels.push(channel);
          return channel;
        }
      };
    }, name);
    const page = await context.newPage();
    page.setDefaultTimeout(25_000);
    page.on("pageerror", (error) => errors.push(error.message));
    if (process.env.DEBUG_TEXT)
      page.on("console", (m) => console.log(name, m.text().slice(0, 200)));
    await page.goto(origin + "/cities/world-mix/3/easy/" + code);
    const welcome = page.getByRole("button", { name: "I’ve got it" });
    const ready = page.getByRole("button", { name: "Start game", exact: true });
    await welcome.or(ready).first().waitFor({ timeout: 25_000 });
    if (await welcome.isVisible()) await welcome.click();
    return page;
  }
  const host = await room("Scout", 1100, "TXTQA");
  assert.equal(await host.getByRole("button", { name: "Open text chat" }).count(), 0);
  const guest = await room("Moxie", 390, "TXTQA");
  const open = (page) => page.getByRole("button", { name: "Open text chat" });
  const message = (page, body) =>
    page.getByRole("log", { name: "Messages" }).getByText(body, { exact: true });
  await Promise.all([
    open(host).waitFor({ timeout: 35_000 }),
    open(guest).waitFor({ timeout: 35_000 }),
  ]);
  await guest.waitForFunction(() =>
    window.chatTestChannels.some(
      (channel) => channel.label === "chat" && channel.readyState === "open",
    ),
  );
  await open(host).click();
  const first = "Loser buys the acorns.";
  await host.getByRole("textbox", { name: "Message" }).fill(first);
  await host.getByRole("textbox", { name: "Message" }).press("Enter");
  await guest.getByRole("status", { name: "1 unread messages" }).waitFor();
  await open(guest).click();
  await message(guest, first).waitFor();
  const reply = "Deal. Ready when you are.";
  await guest.getByRole("textbox", { name: "Message" }).fill(reply);
  await guest.getByRole("button", { name: "Send message" }).click();
  await message(host, reply).waitFor();
  const panel = await guest.getByRole("region", { name: "Room chat" }).boundingBox();
  assert(
    panel && panel.y <= 8 && panel.height > 745 && panel.x >= 0 && panel.x + panel.width <= 391,
  );
  const portraits = await guest
    .locator(".gopher-text-avatar img")
    .evaluateAll((images) =>
      images.map((image) =>
        [image.getAttribute("src"), image.style.left, image.style.top].join(":"),
      ),
    );
  assert.equal(portraits.length, 2);
  assert.notEqual(portraits[0], portraits[1]);
  const alignment = await guest.locator(".gopher-text-line").evaluateAll((rows) =>
    rows.map((row) => {
      const avatar = row.querySelector(".gopher-text-avatar");
      const bubble = row.querySelector(".gopher-text-line-content");
      return {
        own: row.getAttribute("data-own") === "true",
        iconX: avatar.getBoundingClientRect().x,
        bubbleX: bubble.getBoundingClientRect().x,
        iconRadius: getComputedStyle(avatar).borderRadius,
        age: row.querySelector("time").textContent,
      };
    }),
  );
  for (const row of alignment) {
    assert.equal(row.iconX > row.bubbleX, row.own);
    assert.equal(row.iconRadius, "50%");
    assert.match(row.age, /^(\d+[smhd] ago|Just now)$/);
  }
  await guest
    .getByRole("region", { name: "Room chat" })
    .getByRole("button", { name: "Start voice call" })
    .waitFor();
  await guest.getByRole("button", { name: "React to Scout" }).click();
  await guest.getByRole("button", { name: "Acorn", exact: true }).click();
  await host.getByRole("button", { name: "Acorn (1)", exact: true }).waitFor();
  const file = join(web, "public", "characters", "02-pilot.png");
  await guest.locator(".gopher-text-photo-picker").setInputFiles(file);
  await guest.getByRole("img", { name: "Photo ready to send" }).waitFor();
  await new Promise((ready) => setTimeout(ready, 920));
  await guest.getByRole("button", { name: "Send message" }).click();
  const receivedPhoto = host.getByRole("img", { name: "Photo shared in chat" });
  await receivedPhoto.waitFor();
  await host.waitForFunction(() => {
    const image = document.querySelector(".gopher-text-shared-photo");
    return image?.complete && image.naturalWidth > 0 && image.naturalWidth <= 640;
  });
  assert.match(await receivedPhoto.getAttribute("src"), /^data:image\/jpeg;base64,/);
  if (process.env.SCREENSHOTS) {
    await mkdir(process.env.SCREENSHOTS, { recursive: true });
    await guest.screenshot({ path: join(process.env.SCREENSHOTS, "room-text-chat.png") });
  }
  const composer = guest.getByRole("textbox", { name: "Message" });
  await composer.focus();
  const keystroke = await guest.evaluate(() => {
    const vv = window.visualViewport;
    Object.defineProperties(vv, {
      height: { value: 460, configurable: true },
      offsetTop: { value: 38, configurable: true },
    });
    vv.dispatchEvent(new Event("resize"));
    const bounds = document.querySelector(".gopher-text-panel input").getBoundingClientRect();
    const header = document.querySelector(".gopher-text-panel header").getBoundingClientRect();
    return {
      inputBottom: bounds.bottom,
      headerTop: header.top,
      focus: document.activeElement?.tagName,
    };
  });
  assert(keystroke.focus === "INPUT" && keystroke.headerTop >= 38 && keystroke.inputBottom <= 498);
  await guest.evaluate(() => {
    Reflect.deleteProperty(window.visualViewport, "height");
    Reflect.deleteProperty(window.visualViewport, "offsetTop");
    window.visualViewport.dispatchEvent(new Event("resize"));
  });
  const chatPanel = (page) => page.getByRole("region", { name: "Room chat" });
  await chatPanel(guest).getByRole("button", { name: "Start voice call" }).click();
  await chatPanel(host).getByText("Moxie invited you to voice chat.").waitFor();
  await chatPanel(host).getByRole("button", { name: "Join muted" }).click();
  await chatPanel(guest).getByRole("button", { name: "Join muted" }).click();
  await chatPanel(guest).getByRole("button", { name: "Leave call" }).click();
  await chatPanel(host).getByRole("button", { name: "Leave call" }).click();
  await guest.getByRole("button", { name: "Mute Scout in text chat" }).click();
  assert.equal(await message(guest, first).count(), 0);
  await guest.keyboard.press("Escape");
  assert(await open(guest).evaluate((button) => button === document.activeElement));
  // Retry after the same sender's intentional cooldown if the browser is fast.
  await new Promise((ready) => setTimeout(ready, 920));
  await host.getByRole("textbox", { name: "Message" }).fill("Muted while closed");
  await host.getByRole("button", { name: "Send message" }).click();
  await message(host, "Muted while closed").waitFor();
  await open(guest).click();
  await guest.getByRole("log").getByText("Message hidden", { exact: true }).nth(1).waitFor();
  assert.equal(await message(guest, "Muted while closed").count(), 0);
  await guest.getByRole("textbox", { name: "Message" }).fill("A draft across phases");
  await host.keyboard.press("Escape");
  await host.getByRole("button", { name: "Start game", exact: true }).click();
  await guest.locator(".round-aim").waitFor({ timeout: 25_000 });
  await open(guest).waitFor();
  const home = await guest.getByRole("button", { name: "Back home" }).boundingBox();
  const aimChat = await open(guest).boundingBox();
  assert(home && aimChat && aimChat.x + aimChat.width < home.x);
  await open(guest).click();
  assert.equal(
    await guest.getByRole("textbox", { name: "Message" }).inputValue(),
    "A draft across phases",
  );
  const markup = "Hello <b>gophers!</b>";
  await guest.getByRole("textbox", { name: "Message" }).fill(markup);
  await guest.getByRole("button", { name: "Send message" }).click();
  await open(host).click();
  await message(host, markup).waitFor();
  assert.equal(await host.getByRole("log").locator("b").count(), 0);
  const unrelated = await room("Juno", 320, "SEPARATE");
  assert.equal(await open(unrelated).count(), 0);
  assert.equal(
    brokerPayloads.some((body) =>
      ["GST1:", "GSI1:", "GSR1:", "acorns."].some((marker) => body.includes(marker)),
    ),
    false,
  );
  assert.deepEqual(errors, []);
  console.log(
    "PASS: two real RTChat browser clients, bidirectional plain text, unread, mute, round portraits, bubble alignment, relative times, photo delivery, reactions, keyboard viewport fit, voice join, aim transition with draft, and no MQTT chat payloads.",
  );
} finally {
  await browser.close();
  vite.kill("SIGTERM");
  for (const socket of relay.clients) socket.terminate();
  relay.close();
  server.close();
  broker.close();
  turn.stop();
}
