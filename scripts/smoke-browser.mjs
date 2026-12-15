/** Headless Chromium smoke test of production solo gameplay and cached offline reload. */
import { spawn, spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = new URL("../apps/web/", import.meta.url);
const resolveWebDependency = createRequire(new URL("package.json", root));
const { preview } = await import(pathToFileURL(resolveWebDependency.resolve("vite")).href);
const local = await preview({
  root: fileURLToPath(root),
  configFile: false,
  preview: { host: "127.0.0.1", port: 0, strictPort: true },
});
const server = local.httpServer;
const address = server.address();
if (!address || typeof address === "string") throw new Error("Static server did not start");
const delay = (ms) => new Promise((done) => setTimeout(done, ms));
const base = "http://127.0.0.1:" + address.port.toString();
const chrome =
  process.env.CHROME_BIN ||
  ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser"].find(
    (name) => spawnSync("which", [name]).status === 0,
  );
if (!chrome) throw new Error("Chromium/Chrome not installed on test host");
const browser = spawn(
  chrome,
  [
    "--headless=new",
    "--no-sandbox",
    "--incognito",
    "--disable-dev-shm-usage",
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
    "--no-first-run",
    "--disable-background-networking",
    "--remote-allow-origins=*",
    "--remote-debugging-address=127.0.0.1",
    "--remote-debugging-port=9222",
    "--disable-extensions",
    "--disable-features=UseDBus",
    "--user-data-dir=/tmp/gopher-browser-" + process.pid.toString(),
    "about:blank",
  ],
  { stdio: ["ignore", "ignore", "pipe"] },
);
let browserErrors = "";
browser.stderr?.on("data", (data) => {
  browserErrors = (browserErrors + String(data)).slice(-6000);
});
browser.on("error", (error) => {
  browserErrors += String(error);
});
let socket;
let guestSocket;
try {
  let page;
  for (let attempt = 0; attempt < 300; attempt++) {
    try {
      const response = await fetch("http://127.0.0.1:9222/json");
      if (response.ok) page = (await response.json()).find((tab) => tab.type === "page");
    } catch {
      /* Chrome not ready yet */
    }
    if (page) break;
    await delay(100);
  }
  if (!page?.webSocketDebuggerUrl)
    throw new Error(
      "Chrome DevTools unavailable after 30s from " +
        chrome +
        ", exit=" +
        String(browser.exitCode) +
        ": " +
        browserErrors,
    );
  socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((done, reject) => {
    socket.addEventListener("open", done, { once: true });
    socket.addEventListener("error", reject, { once: true });
  });
  const pending = new Map();
  let nextId = 0;
  const exceptions = [];
  const gagDownloads = new Set();
  const blockedGagDownloads = new Set();
  socket.addEventListener("message", (event) => {
    const packet = JSON.parse(String(event.data));
    if (packet.method === "Runtime.exceptionThrown") {
      exceptions.push(packet.params.exceptionDetails.text);
    }
    if (
      packet.method === "Network.requestWillBeSent" &&
      packet.params.request.url.includes("/assets/gag-optional-")
    )
      gagDownloads.add(packet.params.requestId);
    if (packet.method === "Network.loadingFailed" && gagDownloads.has(packet.params.requestId))
      blockedGagDownloads.add(packet.params.requestId);
    const waiter = pending.get(packet.id);
    if (waiter) {
      pending.delete(packet.id);
      if (packet.error) waiter.reject(new Error(packet.error.message));
      else waiter.resolve(packet.result);
    }
  });
  function command(method, params = {}) {
    const id = ++nextId;
    return new Promise((resolveCommand, reject) => {
      pending.set(id, { resolve: resolveCommand, reject });
      socket.send(JSON.stringify({ id, method, params }));
      setTimeout(() => {
        if (pending.has(id)) {
          pending.delete(id);
          reject(new Error("DevTools timed out: " + method));
        }
      }, 30000).unref();
    });
  }
  async function evaluate(expression) {
    const response = await command("Runtime.evaluate", {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    if (response.exceptionDetails) {
      throw new Error(response.exceptionDetails.text);
    }
    return response.result.value;
  }
  async function waitFor(expression, attempts = 300) {
    for (let i = 0; i < attempts; i++) {
      if (await evaluate(expression)) return;
      await delay(100);
    }
    throw new Error("Timed out waiting for page condition: " + expression);
  }
  async function click(label) {
    const literal = JSON.stringify(label);
    const expression = `(() => {
      const button = [...document.querySelectorAll("button")].find(
        (candidate) => candidate.getClientRects().length && candidate.textContent?.trim().startsWith(${literal}));
      if (!button) return false;
      button.click();
      return true;
    })()`;
    if (!(await evaluate(expression))) throw new Error("Button missing: " + label);
  }

  const hasDropdownOrSlider =
    'Boolean(document.querySelector("select, input[type=range], [role=slider]"))';
  const hasStage = (selector) =>
    `Boolean(document.querySelector(${JSON.stringify(selector + ' [data-scene="ready"]')}))`;
  // A button matches by its start: fire buttons carry the distance ("Launch7,020 mi") and the
  // advance buttons a countdown ("Next round15s").
  const hasButton = (label) =>
    `[...document.querySelectorAll("button")].some(button => button.getClientRects().length && button.textContent?.trim().startsWith(${JSON.stringify(label)}))`;
  const reviewPhase = (phase) =>
    `Boolean(document.querySelector('[data-review-phase="${phase}"]'))`;
  async function setReviewViewport(phone) {
    await command("Emulation.setDeviceMetricsOverride", {
      width: phone ? 390 : 1100,
      height: phone ? 740 : 760,
      deviceScaleFactor: 1,
      mobile: phone,
    });
  }
  async function checkThumbAction(label) {
    const position = `(() => {
      const button = [...document.querySelectorAll(".round-review-controls button")].find(
        (candidate) => candidate.textContent.trim().startsWith(${JSON.stringify(label)}));
      if (!button) return false;
      const rect = button.getBoundingClientRect();
      return innerWidth - rect.right <= 20 && innerHeight - rect.bottom <= 20 &&
        rect.height >= 44 && button.contains(document.elementFromPoint(
          rect.left + rect.width / 2, rect.top + rect.height / 2));
    })()`;
    await waitFor(position, 120);
  }
  async function checkAdvanceClock(label) {
    const visible = `(() => {
      const button = [...document.querySelectorAll("button.advance-countdown")].find(
        (candidate) => candidate.getAttribute("aria-label") === ${JSON.stringify(label)});
      const badge = button?.querySelector(".advance-countdown-seconds");
      const bar = button?.querySelector(".advance-countdown-bar");
      return /^\\d+s$/.test(badge?.textContent ?? "") && bar?.getBoundingClientRect().height === 4;
    })()`;
    await waitFor(visible);
  }
  async function checkControls(read = evaluate) {
    if (await read(hasDropdownOrSlider)) throw new Error("Found a dropdown or slider in the game");
  }
  async function drag(send, x, y, dy) {
    await send("Input.dispatchMouseEvent", {
      type: "mousePressed",
      x,
      y,
      button: "left",
      buttons: 1,
      clickCount: 1,
    });
    // A pull is a gradual drag, not a jump: the gesture reads the pointer's path.
    for (let step = 1; step <= 8; step++) {
      await send("Input.dispatchMouseEvent", {
        type: "mouseMoved",
        x,
        y: y + (dy * step) / 8,
        button: "left",
        buttons: 1,
      });
      await delay(40);
    }
    await send("Input.dispatchMouseEvent", {
      type: "mouseReleased",
      x,
      y: y + dy,
      button: "left",
      buttons: 0,
      clickCount: 1,
    });
  }
  async function loadShot({
    send = command,
    read = evaluate,
    wait = waitFor,
    dig = false,
    aimDown = dig,
  } = {}) {
    await wait(hasStage(".aim-scene"));
    if (await read(hasButton(dig ? "Dig" : "Launch")))
      throw new Error("Fire action visible before loading");
    if (aimDown) {
      const { x, y } = await read(`(() => {
        const box = document.querySelector(".aim-scene").getBoundingClientRect();
        return { x: box.left + box.width * 0.23, y: box.top + box.height * 0.24 };
      })()`);
      await drag(send, x, y, 120);
      await wait('document.querySelector(".pull-hud")?.textContent === "Pull up to load"');
    }
    const point = await read(`(() => {
      const canvas = document.querySelector(".aim-scene canvas[data-pull-x]");
      const box = canvas.getBoundingClientRect();
      return {
        x: box.x + box.width * Number(canvas.dataset.pullX),
        y: box.y + box.height * Number(canvas.dataset.pullY)
      };
    })()`);
    await drag(send, point.x, point.y, dig ? -85 : 84);
    await wait(hasButton(dig ? "Dig" : "Launch"));
    await checkControls(read);
  }

  // Observe actual planner requests/results from the running Web Workers, not render state.
  const traceAimWorker = `(() => {
    const original = Worker.prototype.postMessage;
    window.__desktopAimTrace = [];
    Worker.prototype.postMessage = function (input, ...rest) {
      if (typeof input?.heading === "number" && typeof input.meters === "number") {
        const item = { heading: input.heading, pitch: input.preferredElevation, meters: input.meters, range: input.launcher.range };
        window.__desktopAimTrace.push(item);
        this.addEventListener("message", ({data}) => {
          const resolved = data.plan ?? data.nearest;
          if (resolved) Object.assign(item, { loft: resolved.elevation, power: resolved.power });
        }, {once:true});
      }
      return original.call(this, input, ...rest);
    };
  })()`;
  const trace = (expression) => `window.__desktopAimTrace?.filter(item => ${expression}).at(-1)`;
  async function orbitDesktopAim() {
    const aim = `(() => {
      const key = Object.keys(sessionStorage).find(value => value.startsWith("gopher-room-aim:"));
      return key ? JSON.parse(sessionStorage.getItem(key)).value : undefined;
    })()`;
    await waitFor('document.querySelector(".aim-scene canvas")?.dataset.aimArc');
    const before = await evaluate(aim);
    const point = await evaluate(`(() => {
      const {x,y,width,height} = document.querySelector(".aim-scene canvas").getBoundingClientRect();
      return {x: x + width * 0.20, y: y + height * 0.24};
    })()`);
    for (const [type, dx, dy, buttons] of [
      ["mousePressed", 0, 0, 2],
      ["mouseMoved", 96, -31, 2],
      ["mouseReleased", 96, -31, 0],
    ]) {
      await command("Input.dispatchMouseEvent", {
        type,
        x: point.x + dx,
        y: point.y + dy,
        button: "right",
        buttons,
        clickCount: 1,
      });
    }
    const expected = (((before.heading + 96 * 0.42) % 360) + 360) % 360;
    await waitFor(`Math.abs((${aim})?.heading - ${expected}) < 0.001`);
    const after = await evaluate(aim);
    if (Math.abs(after.elevation - before.elevation - 31 * 0.38) > 0.001)
      throw new Error("Desktop orbit moved the camera but did not update the aim tilt");
    await waitFor(
      `Math.abs(Number(document.querySelector(".aim-scene canvas")?.dataset.aimArc) - ${after.elevation}) < 0.001`,
    );
    if (await evaluate("window.__desktopAimTrace.length"))
      throw new Error("Aiming or holding pull ran the flight solver before Fire");
    console.log("Desktop orbit preview: " + JSON.stringify({ before, after }));
    return after;
  }
  async function assertDesktopFire(aim) {
    const chosen = trace("item.loft !== undefined");
    await waitFor(chosen);
    const sent = await evaluate(chosen);
    if (
      Math.abs(aim.heading - sent.heading) > 0.001 ||
      Math.abs(aim.elevation - sent.pitch) > 0.001 ||
      Math.abs((aim.power / 100) * sent.range - sent.meters) > 0.001
    )
      throw new Error("Actual desktop fire plan disagrees with the aim or requested distance");
    const storedShot = `(() => {
      const key = Object.keys(sessionStorage).find(value => value.startsWith("gopher-match-shots:"));
      return key ? JSON.parse(sessionStorage.getItem(key)).shots[0]?.launch : undefined;
    })()`;
    await waitFor(storedShot);
    const fired = await evaluate(storedShot);
    if (
      Math.abs(fired.azimuthDeg - aim.heading) > 0.001 ||
      Math.abs(fired.elevationDeg - sent.loft) > 0.001
    )
      throw new Error("The committed shot disagrees with desktop aim: " + JSON.stringify(fired));
    console.log("Desktop committed shot: " + JSON.stringify({ sent, fired }));
  }

  await command("Page.enable");
  await command("Runtime.enable");
  await command("Page.addScriptToEvaluateOnNewDocument", { source: traceAimWorker });
  await setReviewViewport(false);
  if (process.env.TEST_AUDIO === "1") {
    await command("Page.addScriptToEvaluateOnNewDocument", {
      source: String.raw`(() => {
        const urls = new WeakMap(), buffers = new WeakMap();
        window.__gopherSoundStarts = [];
        const arrayBuffer = Response.prototype.arrayBuffer;
        Response.prototype.arrayBuffer = async function () {
          const data = await arrayBuffer.call(this);
          const cue = this.url.match(/audio\/v1\/([a-z_]+)\.mp3$/)?.[1];
          if (cue) urls.set(data, cue);
          return data;
        };
        const decode = BaseAudioContext.prototype.decodeAudioData;
        BaseAudioContext.prototype.decodeAudioData = async function (data, ...callbacks) {
          const name = urls.get(data);
          const buffer = await decode.call(this, data, ...callbacks);
          if (name) buffers.set(buffer, name);
          return buffer;
        };
        const start = AudioBufferSourceNode.prototype.start;
        AudioBufferSourceNode.prototype.start = function (...args) {
          const cue = buffers.get(this.buffer);
          if (cue) window.__gopherSoundStarts.push(cue);
          return start.apply(this, args);
        };
      })()`,
    });
  }
  await command("Page.navigate", { url: base + "/street-view-lab/guide.html" });
  await waitFor('document.querySelector(".guide-lesson h2")?.textContent === "Meet Jerry"');
  // An old /solo link opens a fresh room of one, which waits in its lobby for "Start game".
  await command("Page.navigate", { url: base + "/solo?seed=2a" });
  await waitFor('Boolean(document.querySelector(".guide-dialog[open]"))');
  await click("I’ve got it");
  await waitFor('!document.querySelector(".guide-dialog[open]")');
  await waitFor(hasButton("Start game"));
  await setReviewViewport(true);
  await waitFor(
    'document.querySelectorAll(".course-trigger").length === 1 && ' +
      `!document.querySelector('.room-invite [aria-label="Copy course link"]')`,
  );
  await evaluate('document.querySelector(".course-trigger").click()');
  await waitFor('Boolean(document.querySelector(".course-sheet[open]"))');
  await evaluate('document.querySelector(".course-sheet").close()');
  await setReviewViewport(false);
  if (process.env.TEST_AUDIO === "1") {
    // A real key event opens the browser audio gate; synthetic button clicks do not.
    await command("Input.dispatchKeyEvent", { type: "keyDown", key: "q", code: "KeyQ" });
    await command("Input.dispatchKeyEvent", { type: "keyUp", key: "q", code: "KeyQ" });
    await waitFor('window.__gopherSoundStarts.some((cue) => cue.startsWith("music_"))');
  }
  // A fresh install intentionally does not start an update or worker install mid-game.
  // Wait in the lobby for offline setup, as an installed-app test needs an installed worker.
  await waitFor("Boolean(navigator.serviceWorker?.controller)");
  await click("Start game");
  const testGagFailure = process.env.TEST_GAG_DOWNLOAD_FAILURE === "1";
  if (testGagFailure) {
    await command("Network.enable");
    await command("Network.setBlockedURLs", { urls: ["*/assets/gag-optional-*.js"] });
  }
  async function checkGraphicsRecovery() {
    const loseContext = `(() => {
      const canvas = document.querySelector(".aim-scene [data-scene=ready] canvas");
      const extension = canvas?.getContext("webgl2")?.getExtension("WEBGL_lose_context");
      if (!extension) return false;
      canvas.dataset.testLost = "true";
      // Simulate a browser that does not restore this context. Aim needs a fresh canvas.
      extension.loseContext();
      return true;
    })()`;
    if (!(await evaluate(loseContext)))
      throw new Error("Could not simulate a lost graphics context");
    await waitFor(`document.querySelector(".aim-scene [data-scene=recovering]") !== null`);
    await waitFor(
      `document.querySelector(".aim-scene [data-scene=ready] canvas:not([data-test-lost])[data-compass-ring]") !== null`,
    );
  }

  async function checkAimingGlobe() {
    await waitFor('Boolean(document.querySelector(".aim-globe-toggle"))');
    await evaluate('document.querySelector(".aim-globe-toggle").click()');
    await waitFor(
      'Boolean(document.querySelector(".aim-globe-dialog[open] canvas[data-ready=true]"))',
    );
    const snapshot = 'document.querySelector(".aim-globe-dialog")?.innerText ?? ""';
    const before = await evaluate(snapshot);
    if (
      !before.includes("Launch from") ||
      !before.includes("Target") ||
      before.includes("initial bearing")
    )
      throw new Error("The globe must show both places without giving away the route");
    await click("Reveal optimal path");
    await waitFor('document.querySelector(".aim-globe-dialog")?.dataset.routeVisible === "true"');
    if (!(await evaluate(snapshot)).includes("initial bearing"))
      throw new Error("Globe solution is missing the initial bearing");
    await evaluate('document.querySelector(".aim-globe-close").click()');
    await waitFor('!document.querySelector(".aim-globe-dialog[open]")');
    console.log("PASS: aiming globe stays spoiler-free until the route is revealed");
  }

  const scenery = ["street", "forest", "empire", "summit"];
  const cameosSeen = [];
  const cameoMode = process.env.TEST_CAMEOS === "1";
  for (let round = 1; round <= 5; round++) {
    await waitFor(
      `document.querySelector(".round-aim-target")?.innerText.includes("Round ${round}/5")`,
    );
    if (round === 3) {
      await waitFor(hasStage(".aim-scene"));
      await checkGraphicsRecovery();
    }
    if (round === 1) await checkAimingGlobe();
    // Round 2 digs through the Earth; every other round flies.
    if (round === 1)
      await waitFor(
        `Boolean(document.querySelector('[data-sling-grip][data-direction-hint="true"] .sling-grip-arrow:not([transform])'))`,
      );
    const dig = round === 2;
    await loadShot({ dig, aimDown: dig });
    if (round === 1)
      await waitFor(
        `Boolean(document.querySelector('[data-sling-grip][data-direction-hint="false"] .sling-grip-ridges'))`,
      );
    const desktopAim = round === 1 ? await orbitDesktopAim() : undefined;
    await waitFor(
      `Boolean(document.querySelector('.aim-scene [data-scenery="${scenery[(round - 1) % scenery.length]}"]'))`,
    );
    if (round === 1 && process.env.TEST_AUDIO === "1") {
      await waitFor('window.__gopherSoundStarts.includes("shot_lock")');
      if (await evaluate('window.__gopherSoundStarts.includes("launch_cry")'))
        throw new Error("Takeoff yell played while only loading the shot");
    }
    await click(dig ? "Dig" : "Launch");
    await waitFor(hasButton("Skip to results"));
    if (desktopAim) await assertDesktopFire(desktopAim);
    await waitFor(reviewPhase("replay"));
    if (cameoMode) {
      await waitFor(
        'Boolean(document.querySelector(".launch-preview [data-replay], .launch-preview [data-replay-ready]"))',
      );
      const cameo = await evaluate(
        'document.querySelector(".launch-preview [data-replay]")?.dataset.cameo',
      );
      if (cameo) {
        cameosSeen.push({ round, cameo });
        await waitFor(hasStage(".launch-preview"));
      }
    }
    if (await evaluate(reviewPhase("scores")))
      throw new Error("Scores shown before the replay or skip");
    if (round <= 2) {
      await waitFor(hasStage(".launch-preview"));
      const mode = dig ? "tunnel" : "flight";
      await waitFor(`Boolean(document.querySelector('.launch-preview [data-mode="${mode}"]'))`);
      await checkAdvanceClock("Skip to results");
    }
    if (round === 1 && process.env.TEST_AUDIO === "1") {
      await waitFor('window.__gopherSoundStarts.includes("sling_snap")');
      await waitFor('window.__gopherSoundStarts.includes("launch_cry")');
      await waitFor('window.__gopherSoundStarts.includes("loop_air")');
      await waitFor('window.__gopherSoundStarts.includes("weightless_bell")');
      const seen = await evaluate("window.__gopherSoundStarts");
      if (
        seen.filter((cue) => cue === "launch_cry").length !== 1 ||
        seen.filter((cue) => cue.startsWith("music_")).length !== 1
      )
        throw new Error("Repeated launch cry or lobby music during replay: " + seen.join(", "));
      console.log("PASS: lobby cue, silent load, one launch cry, flight wind and apex bell");
    }
    await click("Skip to results");
    await waitFor('!document.querySelector(".launch-preview canvas")');
    // The globe reveal can be skipped on to the standings.
    await waitFor(hasButton("Show results") + " || " + reviewPhase("scores"));
    const checkPhone = round === 1 || round === 5;
    if (checkPhone) await setReviewViewport(true);
    if (await evaluate(hasButton("Show results"))) {
      if (checkPhone) await checkThumbAction("Show results");
      await checkAdvanceClock("Show results");
      await click("Show results");
    }
    await waitFor(reviewPhase("scores"));
    await waitFor(
      `document.querySelector(".round-shot-summary")?.textContent?.includes("Correct shot")`,
    );
    if (cameoMode && cameosSeen[0]?.round === round) {
      await evaluate(
        `[...document.querySelectorAll(".replay-actions button")]
          .find(button => button.getAttribute("aria-label") === "Watch replay" && button.getClientRects().length)?.click()`,
      );
      await waitFor(reviewPhase("replay"));
      await waitFor(hasStage(".launch-preview"));
      await waitFor(
        'Boolean(document.querySelector(".launch-preview [data-replay], .launch-preview [data-replay-ready]"))',
      );
      if (await evaluate('Boolean(document.querySelector(".launch-preview [data-cameo]"))'))
        throw new Error("The manually requested replay must be free of cameos");
      await click("Skip to results");
      await waitFor(reviewPhase("scores"));
    }
    await checkControls();
    if (checkPhone) await checkThumbAction(round === 5 ? "Finish game" : "Next round");
    if (round === 1) await checkAdvanceClock("Next round");
    if (round === 1 && process.env.TEST_APPEAL === "1") {
      const countdown = 'document.querySelector(".review-next .advance-countdown-seconds")';
      await waitFor(`Number.parseInt((${countdown})?.textContent ?? "99") <= 3`);
      await click("Appeal my score");
      await waitFor('Boolean(document.querySelector(".appeal-evidence[open]"))');
      // Let the original countdown pass while choosing an exhibit.
      await delay(3400);
      if (!(await evaluate('Boolean(document.querySelector(".appeal-evidence[open]"))')))
        throw new Error("The normal round deadline closed the evidence picker");
      await click("Give the judge a cookie");
      await waitFor('Boolean(document.querySelector(".appeal-hearing[open]"))');
      await waitFor('document.body.innerText.includes("Next round paused for an appeal.")');
      await waitFor(
        'document.querySelector(".appeal-verdict")?.innerText.includes("+1 point")',
        260,
      );
      if (!(await evaluate(reviewPhase("scores"))))
        throw new Error("The next round interrupted the appellant’s verdict");
      await click("Done");
      await waitFor(hasButton("Next round"));
      console.log(
        "PASS: solo courtroom survives the old round deadline, awards one point, and returns to standings",
      );
    }
    if (round === 5) {
      // Last round uses the same countdown and reaches final results without a click.
      await checkAdvanceClock("Finish game");
      await waitFor('document.body?.innerText.includes("Final standings")', 115);
    } else {
      await click("Next round");
    }
    if (round === 1) {
      await waitFor('document.querySelector("[data-game-phase=aim]") !== null', 30);
      await setReviewViewport(false);
    }
  }
  if (cameoMode) {
    if (
      cameosSeen.length > 3 ||
      cameosSeen.some(({ round }) => round === 1) ||
      new Set(cameosSeen.map(({ cameo }) => cameo)).size !== cameosSeen.length
    )
      throw new Error(
        "Expected at most three distinct cameos after round one: " + JSON.stringify(cameosSeen),
      );
    console.log("PASS: optional distinct cameos, and manually rewatching is clean", cameosSeen);
  }
  await waitFor('document.body?.innerText.includes("Final standings")');
  if (testGagFailure) {
    if (!gagDownloads.size || blockedGagDownloads.size !== gagDownloads.size)
      throw new Error("Did not exercise a blocked optional gag download");
    await command("Network.setBlockedURLs", { urls: [] });
    console.log("PASS: blocked optional gag downloads did not prevent base replays or scoring");
  }
  await setReviewViewport(false);
  const saved = await evaluate(
    `Object.keys(sessionStorage).some((key) => key.startsWith("gopher-room-log-v1:"))`,
  );
  if (!saved) throw new Error("The room was not persisted for a reload");
  const finishedRoomPath = await evaluate("location.pathname");
  await evaluate('document.querySelector(".home-button").click()');
  await waitFor('document.querySelector("[data-game-phase=lobby]") !== null');
  if (
    await evaluate(
      'Boolean(document.querySelector(".home-dialog[open]")) || location.pathname !== ' +
        JSON.stringify(finishedRoomPath),
    )
  )
    throw new Error("Home should go straight back to the finished game's own lobby");
  console.log("PASS: finished-game Home keeps the room and skips confirmation");
  console.log("Five solo rounds complete with tunnel release replay");
  await waitFor("Boolean(navigator.serviceWorker?.controller)");
  const cache = await evaluate(
    `(async () => (await caches.keys()).some((key) => key.startsWith("gopher-")))()`,
  );
  if (!cache) throw new Error("Offline PWA assets did not install");
  console.log("Offline service-worker cache verified");
  await command("Network.enable");
  await command("Network.emulateNetworkConditions", {
    offline: true,
    latency: 0,
    downloadThroughput: 0,
    uploadThroughput: 0,
  });
  // Open a fresh solo room to prove a cached entry works without the network.
  await command("Page.navigate", { url: base + "/solo" });
  await waitFor(hasButton("Start game"));
  await click("Start game");
  await loadShot();
  await click("Launch");
  await waitFor(hasStage(".launch-preview"));
  await checkControls();
  if (process.env.TEST_PEERS === "1") {
    await command("Network.emulateNetworkConditions", {
      offline: false,
      latency: 0,
      downloadThroughput: -1,
      uploadThroughput: -1,
    });
    await command("Page.navigate", { url: base + "/" });
    await waitFor("Boolean(document.querySelector(\".room-entrance-card a[href$='/me/world']\"))");
    await evaluate("window.__roomEntryTest = true");
    await evaluate("document.querySelector(\".room-entrance-card a[href$='/me/world']\").click()");
    await waitFor(hasButton("Start game"));
    if (!(await evaluate("window.__roomEntryTest === true"))) {
      throw new Error("Room entry reloaded the document");
    }
    await checkControls();
    await evaluate(`(() => {
      document.querySelector(".room-lobby-settings").open = true;
      [...document.querySelectorAll(".choice-strip label")]
        .find((item) => item.textContent === "United States")?.click();
    })()`);
    const code = await evaluate(`(() => {
      const title = [...document.querySelectorAll("h2")]
        .find((value) => value.textContent?.startsWith("Room "))?.textContent;
      return title?.split(" ")[1] ?? "";
    })()`);
    if (!/^[A-Z2-9]{9}$/.test(code)) throw new Error("Host did not generate a valid room code");
    const tabResponse = await fetch(
      "http://127.0.0.1:9222/json/new?" + encodeURIComponent(base + "/" + code),
      { method: "PUT" },
    );
    if (!tabResponse.ok) throw new Error("Chrome could not create guest tab");
    const tab = await tabResponse.json();
    guestSocket = new WebSocket(tab.webSocketDebuggerUrl);
    await new Promise((done, reject) => {
      guestSocket.addEventListener("open", done, { once: true });
      guestSocket.addEventListener("error", reject, { once: true });
    });
    const guestPending = new Map();
    let guestId = 0;
    guestSocket.addEventListener("message", (event) => {
      const packet = JSON.parse(String(event.data));
      const waiter = guestPending.get(packet.id);
      if (!waiter) return;
      guestPending.delete(packet.id);
      if (packet.error) waiter.reject(new Error(packet.error.message));
      else waiter.resolve(packet.result);
    });
    function guestCommand(method, params = {}) {
      const id = ++guestId;
      return new Promise((resolveCommand, reject) => {
        guestPending.set(id, { resolve: resolveCommand, reject });
        guestSocket.send(JSON.stringify({ id, method, params }));
        setTimeout(() => {
          if (guestPending.has(id)) {
            guestPending.delete(id);
            reject(new Error("Guest DevTools timed out: " + method));
          }
        }, 15000).unref();
      });
    }
    async function guestEvaluate(expression) {
      const result = await guestCommand("Runtime.evaluate", {
        expression,
        returnByValue: true,
        awaitPromise: true,
      });
      if (result.exceptionDetails) throw new Error(result.exceptionDetails.text);
      return result.result.value;
    }
    async function guestWait(expression) {
      for (let i = 0; i < 300; i++) {
        if (await guestEvaluate(expression)) return;
        await delay(100);
      }
      throw new Error("Guest timed out: " + expression);
    }
    async function guestClick(label) {
      const command = `(() => {
        const button = [...document.querySelectorAll("button")].find(
          (value) => value.textContent?.trim() === ${JSON.stringify(label)});
        if (!button) return false;
        button.click();
        return true;
      })()`;
      if (!(await guestEvaluate(command))) throw new Error("Guest button missing: " + label);
    }
    await guestCommand("Runtime.enable");
    await guestCommand("Page.enable");
    await guestCommand("Emulation.setDeviceMetricsOverride", {
      width: 1100,
      height: 760,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await guestWait('document.body?.innerText.includes("Waiting for the host")');
    await waitFor('document.querySelector(".room-lobby-members")?.children.length === 2');
    await click("Start game");
    await guestWait('document.body?.innerText.includes("Round 1/5")');
    await loadShot();
    await click("Launch");
    await waitFor('document.body?.innerText.includes("Shot submitted")');
    await delay(400);
    const leaked = await guestEvaluate(
      'Boolean(document.querySelector(\x27[aria-label="Round results"]\x27))',
    );
    if (leaked) throw new Error("Blind reveal leaked before guest shot");
    await loadShot({
      send: guestCommand,
      read: guestEvaluate,
      wait: guestWait,
    });
    await guestClick("Launch");
    await waitFor(hasButton("Skip to results"));
    await guestWait(hasButton("Skip to results"));
    await click("Skip to results");
    await guestClick("Skip to results");
    await checkControls();
    await checkControls(guestEvaluate);
    await waitFor('Boolean(document.querySelector(\x27[aria-label="Round results"]\x27))');
    await guestWait('Boolean(document.querySelector(\x27[aria-label="Round results"]\x27))');
    console.log("PASS: two-tab WebRTC room, blind reveal and synchronized round");
    console.log("PASS: live RTChat MQTT broker handshake");
  }
  if (exceptions.length) throw new Error("Browser errors: " + exceptions.join("; "));
  console.log("PASS: five solo rounds, persistence and offline reload in headless Chrome");
} finally {
  guestSocket?.close();
  socket?.close();
  browser.kill("SIGTERM");
  await new Promise((done) => server.close(done));
}
