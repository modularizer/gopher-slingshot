/** Reproduce an early ICE candidate with the real lobby, RTChat, MQTT, Chromium, and TURN. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createServer as createHttpServer } from "node:http";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { inspect } from "node:util";

const root = new URL("../", import.meta.url);
const web = createRequire(new URL("apps/web/package.json", root));
const deps = createRequire(resolve(process.env.MESH_TEST_DEPS ?? ".", "package.json"));
const { createServer } = await import(pathToFileURL(web.resolve("vite")).href);
const { chromium } = deps("playwright");
const Turn = deps("node-turn");
const { createWebSocketStream, WebSocketServer } = deps("ws");

const broker = deps("aedes")();
const http = createHttpServer();
const sockets = new WebSocketServer({ server: http });
sockets.on("connection", (socket) => broker.handle(createWebSocketStream(socket)));
await new Promise((ready) => http.listen(0, "127.0.0.1", ready));

const turnPort = Number(process.env.MESH_TURN_PORT ?? 39884);
const relay = new Turn({
  listeningIps: ["127.0.0.1"],
  relayIps: ["127.0.0.1"],
  listeningPort: turnPort,
  authMech: "long-term",
  credentials: { gopher: "local-test" },
  minPort: 21100,
  maxPort: 21140,
});
let app;
let browser;

try {
  relay.start();
  process.env.VITE_MQTT_BROKER = "ws://127.0.0.1:" + http.address().port;
  process.env.VITE_ICE_SERVERS = JSON.stringify([
    { urls: "turn:127.0.0.1:" + turnPort, username: "gopher", credential: "local-test" },
  ]);
  const mqtt = await readFile(
    resolve(dirname(deps.resolve("mqtt/package.json")), "dist/mqtt.min.js"),
  );
  app = await createServer({
    root: fileURLToPath(new URL("apps/web", root)),
    server: { host: "127.0.0.1", port: 0, watch: null },
  });
  await app.listen();
  const origin = "http://127.0.0.1:" + app.httpServer.address().port;
  browser = await chromium.launch({
    executablePath: process.env.CHROME_BIN,
    args: [
      "--no-sandbox",
      "--disable-dev-shm-usage",
      "--allow-loopback-in-peer-connection",
      "--disable-background-timer-throttling",
    ],
  });

  for (const delay of [650, 0]) {
    const code = "QAICE" + delay;
    const pages = [];
    for (const [index, name] of ["Juniper QA", "Spruce QA"].entries()) {
      const ctx = await browser.newContext({
        viewport: { width: 390, height: 844 },
        hasTouch: true,
        isMobile: true,
      });
      await ctx.route("**/*", (route) => {
        const url = route.request().url();
        if (url === "https://unpkg.com/mqtt/dist/mqtt.min.js") {
          return route.fulfill({ body: mqtt, contentType: "text/javascript" });
        }
        if (url.startsWith(origin + "/")) return route.continue();
        return route.abort();
      });
      await ctx.addInitScript(
        ({ delay, index, name }) => {
          localStorage.setItem("gopher-guide-completed-v2", "yes");
          localStorage.setItem("gopher-room-name", name);
          localStorage.setItem("gopher-aim-controls", "drag");
          sessionStorage.setItem("gopher-peer-id-v1", String(index + 1).repeat(12));
          const nativeContext = HTMLCanvasElement.prototype.getContext;
          HTMLCanvasElement.prototype.getContext = function (type, ...options) {
            return type.startsWith("webgl") ? null : nativeContext.call(this, type, ...options);
          };
          const NativeConnection = window.RTCPeerConnection;
          window.lobbyIceTest = { earlyOffer: 0, offerRelay: 0, connections: [] };
          window.RTCPeerConnection = class extends NativeConnection {
            constructor(config) {
              // Exercise the native relay path, without letting a local host candidate hide the race.
              super({ ...config, iceTransportPolicy: "relay" });
              window.lobbyIceTest.connections.push(this);
            }
            async setRemoteDescription(description) {
              if (description.type === "offer" && delay) {
                window.lobbyIceTest.earlyOffer++;
                await new Promise((ready) => setTimeout(ready, delay));
              }
              return super.setRemoteDescription(description);
            }
            async addIceCandidate(candidate) {
              if (candidate?.type === "relay" && this.remoteDescription?.type === "offer") {
                window.lobbyIceTest.offerRelay++;
              }
              return super.addIceCandidate(candidate);
            }
          };
        },
        { delay, index, name },
      );
      const page = await ctx.newPage();
      await page.goto(origin + (index ? "/" : "/cities/world/2/easy/") + code);
      pages.push({ page, ctx, name });
    }

    let failure;
    try {
      await Promise.all(
        pages.map(({ page }, i) =>
          page
            .locator(".room-lobby-player-label")
            .filter({ hasText: pages[1 - i].name })
            .waitFor({ timeout: 20_000 }),
        ),
      );
    } catch (error) {
      failure = error;
    }
    const states = await Promise.all(
      pages.map(({ page }) =>
        page.evaluate(() => {
          const { earlyOffer, offerRelay, connections } = window.lobbyIceTest;
          return {
            earlyOffer,
            offerRelay,
            connections: connections.map((pc) => pc.connectionState),
          };
        }),
      ),
    );
    console.log(inspect({ delay, states }, { depth: null }));
    if (delay)
      assert.ok(
        states.some((s) => s.earlyOffer > 0 && s.offerRelay > 0),
        "Offer recipient failed to apply its early relay candidate",
      );
    if (failure) throw failure;
    assert.ok(states.every((s) => s.connections.includes("connected")));
    console.log("PASS: both players appear in both lobbies");
    await Promise.all(pages.map(({ ctx }) => ctx.close()));
  }
} finally {
  await browser?.close();
  await app?.close();
  for (const socket of sockets.clients) socket.terminate();
  sockets.close();
  http.close();
  broker.close();
  relay.stop();
}
