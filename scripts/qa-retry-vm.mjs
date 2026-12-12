/** On each independent runner, drive one browser against the deployed public game. */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { setTimeout as sleep } from "node:timers/promises";

const publicBase = "https://modularizer.github.io/gopher-slingshot/";
const base = process.env.QA_BASE || publicBase;
assert.ok([publicBase, "http://127.0.0.1:4191/"].includes(base));
const name = process.env.QA_PLAYER;
const code = process.env.QA_ROOM;
const desired = process.env.QA_REVISION;
assert.ok(name === "Juniper" || name === "Spruce");
assert.match(code, /^QA[0-9]+R[0-9]+T[0-9]+$/);
assert.match(desired, /^[0-9a-f]{40}$/);
const vm = createHash("sha256")
  .update(await readFile("/proc/sys/kernel/random/boot_id"))
  .digest("hex")
  .slice(0, 12);
const other = name === "Juniper" ? "Spruce" : "Juniper";
console.log({ vm, name, code, target: base, desired, brokerOverride: false });

let revision;
for (let i = 0; i < 38; i++) {
  try {
    const response = await fetch(base + "?qa-verify=" + i, {
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
    });
    const html = await response.text();
    revision = html.match(
      /name="gopher-build-revision" content="([^"]+)"/,
    )?.[1];
    if (revision === desired) break;
  } catch {
    // Allow Pages to finish the already running release.
  }
  await sleep(4500);
}
assert.equal(revision, desired, "Expected revision not live; no game test run");

const { chromium } = await import(
  pathToFileURL(process.env.PLAYWRIGHT_MODULE).href
);
const browser = await chromium.launch({
  executablePath: process.env.CHROME_BIN,
  args: [
    "--no-sandbox",
    "--disable-dev-shm-usage",
    "--disable-quic",
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
  ],
});
const output = "qa-live-output";
await mkdir(output, { recursive: true });
const ctx = await browser.newContext({
  viewport: { width: 412, height: 892 },
  hasTouch: true,
  isMobile: true,
});
await ctx.addInitScript(
  ({ name }) => {
    localStorage.setItem("gopher-guide-completed-v2", "yes");
    localStorage.setItem("gopher-room-name", name);
    localStorage.setItem("gopher-aim-controls", "drag");
    // Observe native WebRTC state; pass the original ICE configuration through unchanged.
    const Native = window.RTCPeerConnection;
    window.qaConnections = [];
    window.qaRtcTimeline = [];
    window.qaIceSamples = new Map();
    const record = (id, event, state) => {
      if (window.qaRtcTimeline.length < 500)
        window.qaRtcTimeline.push({
          id,
          ms: Math.round(performance.now()),
          event,
          state,
        });
    };
    window.RTCPeerConnection = class extends Native {
      constructor(...args) {
        super(...args);
        const id = window.qaConnections.push(this) - 1;
        this.qaNumber = id;
        const collect = async () => {
          const stats = await this.getStats().catch(() => undefined);
          if (!stats || this.connectionState === "closed") return;
          const candidates = [...stats.values()]
            .filter((entry) => entry.type === "candidate-pair")
            .map((entry) => ({
              local: stats.get(entry.localCandidateId)?.candidateType,
              remote: stats.get(entry.remoteCandidateId)?.candidateType,
              state: entry.state,
              nominated: entry.nominated,
              requestsSent: entry.requestsSent,
              responsesReceived: entry.responsesReceived,
              requestsReceived: entry.requestsReceived,
              responsesSent: entry.responsesSent,
            }));
          if (candidates.length) window.qaIceSamples.set(id, candidates);
        };
        const sample = setInterval(() => {
          if (this.connectionState === "closed") clearInterval(sample);
          else void collect();
        }, 350);
        this.addEventListener("iceconnectionstatechange", collect);
        record(
          id,
          "created",
          (this.getConfiguration().iceServers ?? []).map((server) =>
            [server.urls].flat().map((url) => url.split(":")[0]),
          ),
        );
        for (const event of [
          "connectionstatechange",
          "iceconnectionstatechange",
          "icegatheringstatechange",
          "signalingstatechange",
        ]) {
          this.addEventListener(event, () =>
            record(id, event, [
              this.connectionState,
              this.iceConnectionState,
              this.iceGatheringState,
              this.signalingState,
            ]),
          );
        }
        this.addEventListener("icecandidate", ({ candidate }) =>
          record(id, "local-candidate", candidate?.type ?? "complete"),
        );
        this.addEventListener("icecandidateerror", ({ errorCode }) =>
          record(id, "candidate-error", errorCode),
        );
        this.addEventListener("datachannel", ({ channel }) =>
          this.qaChannel(channel),
        );
      }
      async setRemoteDescription(description) {
        try {
          await super.setRemoteDescription(description);
          record(this.qaNumber, "remote-description", description.type);
        } catch (error) {
          record(this.qaNumber, "remote-description-error", error.name);
          throw error;
        }
      }
      async addIceCandidate(candidate) {
        try {
          await super.addIceCandidate(candidate);
          record(
            this.qaNumber,
            "remote-candidate",
            candidate?.type ?? "complete",
          );
        } catch (error) {
          record(this.qaNumber, "remote-candidate-error", error.name);
          throw error;
        }
      }
      createDataChannel(...args) {
        const channel = super.createDataChannel(...args);
        this.qaChannel(channel);
        return channel;
      }
      qaChannel(channel) {
        record(this.qaNumber, "channel-created", channel.label);
        channel.addEventListener("open", () =>
          record(this.qaNumber, "channel-open", channel.label),
        );
        channel.addEventListener("close", () =>
          record(this.qaNumber, "channel-close", channel.label),
        );
      }
    };
  },
  { name },
);
const page = await ctx.newPage();
const sockets = [];
const signaling = [];
page.on("console", (message) => {
  const note = message.text();
  if (signaling.length >= 100 || !note.includes(code)) return;
  const kind = note.match(
    /subtopic (connect|RTCOffer|RTCAnswer|RTCIceCandidate)\b/,
  )?.[1];
  if (kind) signaling.push({ at: Date.now(), kind });
});
page.on("websocket", (ws) => {
  const url = new URL(ws.url());
  const socket = {
    endpoint: url.origin + url.pathname,
    received: 0,
    errors: [],
  };
  sockets.push(socket);
  ws.on("framereceived", () => {
    socket.received++;
  });
  ws.on("socketerror", (error) => {
    socket.errors.push(String(error).slice(0, 200));
  });
});
const peers = page.locator(".room-lobby-name");
const check = async (selector, timeout = 40000) =>
  page.locator(selector).first().waitFor({ timeout });
try {
  // Both tabs use the same normal city-course invite. No test server or request interception.
  await page.goto(base + "cities/world/1/easy/" + code, {
    waitUntil: "domcontentloaded",
    timeout: 35000,
  });
  await page.waitForFunction(() =>
    document.querySelector('meta[name="gopher-build-revision"]'),
  );
  assert.equal(
    await page
      .locator('meta[name="gopher-build-revision"]')
      .getAttribute("content"),
    desired,
  );
  const firstRoomCheck = await page.waitForFunction(() => {
    const check = window.qaRtcTimeline.find(
      (e) => e.event === "iceconnectionstatechange" && e.state[1] === "checking",
    );
    return check && { id: check.id, at: performance.timeOrigin + check.ms };
  }, undefined, { timeout: 14_000 }).then((handle) => handle.jsonValue());
  const unblock = Number(process.env.QA_UNBLOCK_MS);
  assert.ok(unblock - firstRoomCheck.at > 18_000,
    "Network was not blocked long enough after negotiation started; inconclusive.");
  console.log("First native ICE check:", { ...firstRoomCheck, unblock });
  await page.waitForTimeout(Math.max(0, unblock - Date.now() + 1_000));
  const mid = await page.evaluate((id) => ({
    closed: qaConnections[id]?.connectionState === "closed",
    warning: Boolean(document.querySelector(".room-connection-warning")),
    roster: [...document.querySelectorAll(".room-lobby-name")].map((x) => x.textContent.trim()),
  }), firstRoomCheck.id);
  console.log("First connection after restoring network:", mid);
  await peers
    .filter({ hasText: other })
    .first()
    .waitFor({ timeout: process.env.QA_JOIN_ONLY ? 46_000 : 85_000 });
  await page.waitForFunction(() =>
    qaConnections.some((pc) => pc.connectionState === "connected"),
  );
  console.log(name, "sees both players:", await peers.allTextContents());
  const result = await page.evaluate((id) => {
    const events = qaRtcTimeline.filter((e) => e.id === id);
    return {
      firstChatOpened: events.some((e) => e.event === "channel-open" && e.state === "chat"),
      firstState: qaConnections[id]?.connectionState,
      nativeConnectionCount: qaConnections.length,
    };
  }, firstRoomCheck.id);
  console.log("REAL_ROOM_OUTCOME", JSON.stringify({ revision, name, vm, mid, result }));
  if (process.env.QA_EXPECT === "preserved") {
    assert.ok(!mid.closed && result.firstChatOpened, "Candidate must join on original RTC connection");
  } else {
    assert.ok(!result.firstChatOpened, "Baseline joined on original connection; change did not reproduce a difference");
  }
  await page.screenshot({ path: output + "/01-lobby.png", timeout: 5000 });
  // Let the other VM assert before closing the test room.
  await sleep(4_000);

  if (process.env.QA_JOIN_ONLY) {
    console.log(
      "PASS: exact game builds exchanged fresh room rosters via direct WebRTC",
      { vm, name, code, revision },
    );
  } else {
    if (name === "Juniper") {
      // Allow the second VM to independently observe both names before leaving the lobby.
      await sleep(8500);
      await page
        .getByRole("button", { name: "Start game", exact: true })
        .click();
    }
    await check(".round-aim-target");
    console.log(
      name,
      "entered",
      await page.locator(".round-aim-target").first().innerText(),
    );
    await check(".aim-scene [data-scene=ready] canvas[data-pull-x]");
    const pull = await page
      .locator(".aim-scene canvas[data-pull-x]")
      .evaluate((canvas) => {
        const box = canvas.getBoundingClientRect();
        return {
          x: box.x + box.width * Number(canvas.dataset.pullX),
          y: box.y + box.height * Number(canvas.dataset.pullY),
        };
      });
    await page.mouse.move(pull.x, pull.y);
    await page.mouse.down();
    await page.mouse.move(pull.x, pull.y + 90, { steps: 12 });
    await page.mouse.up();
    await page
      .getByRole("button", { name: /^Launch/ })
      .click({ timeout: 40000 });
    console.log(name, "fired from the actual slingshot controls");
    const skip = page.getByRole("button", { name: /Skip to results/ });
    const scores = page.locator(".round-shot-summary");
    await skip.or(scores).first().waitFor({ timeout: 70000 });
    if (await skip.first().isVisible()) await skip.first().click();
    await scores.first().waitFor({ timeout: 40000 });
    console.log(
      name,
      "results:",
      (await scores.first().innerText()).slice(0, 500),
    );
    await page.screenshot({ path: output + "/02-results.png", timeout: 5000 });
    console.log(
      "PASS: public site joined, started, fired, and showed results",
      {
        vm,
        name,
        code,
      },
    );
  }
} catch (error) {
  let state;
  try {
    state = await page.evaluate(() => ({
      revision: document.querySelector('meta[name="gopher-build-revision"]')
        ?.content,
      roster: [...document.querySelectorAll(".room-lobby-name")].map((x) =>
        x.textContent.trim(),
      ),
      warning: document.querySelector(".room-connection-warning-card")
        ?.textContent,
      stage: document
        .querySelector("[data-game-phase]")
        ?.getAttribute("data-game-phase"),
      rtc: window.qaConnections?.map((pc) => [
        pc.connectionState,
        pc.iceConnectionState,
        pc.signalingState,
      ]),
      visibleText: document.body.innerText.slice(0, 400),
    }));
    await page.screenshot({ path: output + "/failure.png", timeout: 5000 });
  } catch {
    /* Preserve the original error. */
  }
  console.error("Public VM scenario failed:", {
    vm,
    name,
    code,
    state,
    sockets,
  });
  throw error;
} finally {
  const pairs = await page
    .evaluate(async () =>
      Promise.all(
        (window.qaConnections ?? []).map(async (pc) => {
          const report = await pc.getStats();
          const transport = [...report.values()].find(
            (stat) => stat.type === "transport",
          );
          const pair = report.get(transport?.selectedCandidatePairId);
          return pair
            ? {
                local: report.get(pair.localCandidateId)?.candidateType,
                remote: report.get(pair.remoteCandidateId)?.candidateType,
                pair: pair.state,
                bytesSent: pair.bytesSent,
                bytesReceived: pair.bytesReceived,
              }
            : { ice: pc.iceConnectionState, state: pc.connectionState };
        }),
      ),
    )
    .catch(() => []);
  console.log(
    "Native WebRTC observations:",
    JSON.stringify({ vm, name, sockets, pairs }),
  );
  console.log(
    "Outbound room signaling:",
    JSON.stringify({ vm, name, signaling }),
  );
  const timeline = await page
    .evaluate(() => window.qaRtcTimeline ?? [])
    .catch(() => []);
  for (const id of [...new Set(timeline.map((event) => event.id))])
    console.log(
      "RTC trace:",
      JSON.stringify({
        vm,
        name,
        id,
        events: timeline.filter((event) => event.id === id),
      }),
    );
  const samples = await page
    .evaluate(() => [...window.qaIceSamples.entries()])
    .catch(() => []);
  for (const [id, candidates] of samples)
    console.log(
      "ICE candidate pair counters:",
      JSON.stringify({ id, candidates }),
    );
  await browser.close();
}
