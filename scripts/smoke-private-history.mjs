/** Drive the real web app, private collector and local dashboard together in Chromium. */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { openFeedbackStore } from "./telemetry-collector/feedback-store.mjs";
import { feedbackServer } from "./telemetry-collector/feedback.mjs";
import { readHistoryDashboard } from "./telemetry-collector/history-store.mjs";
import { startDashboard } from "./telemetry-collector/local-dashboard.mjs";
import { openStore } from "./telemetry-collector/store.mjs";

const modulePath = process.env.PLAYWRIGHT_MODULE;
const { chromium } = await import(modulePath ? pathToFileURL(modulePath).href : "playwright");
const port = process.env.HISTORY_SMOKE_PORT || "4187";
const origin = "http://127.0.0.1:" + port;
const key = "sample-test-key-" + "q".repeat(30);
const temp = await mkdtemp(join(tmpdir(), "gopher-history-smoke-"));
const feedbackDb = join(temp, "feedback.sqlite");
const dbPath = join(temp, "telemetry.sqlite");
const store = openFeedbackStore(feedbackDb);
openStore(dbPath, origin + "/").close();
const server = feedbackServer({ origins: new Set([origin]), enrollment: key, store: () => store });
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const receiver = "http://127.0.0.1:" + server.address().port + "/feedback";
const dashboard = await startDashboard({
  dbPath,
  feedbackDb,
  source: origin + "/",
  status: () => "waiting",
  port: 0,
});
const web = fileURLToPath(new URL("../apps/web/", import.meta.url));
const vite = spawn(
  join(web, "node_modules", ".bin", "vite"),
  ["--host", "127.0.0.1", "--port", port, "--strictPort"],
  {
    cwd: web,
    env: { ...process.env, VITE_TEST_LEGACY_FEEDBACK: "1", VITE_FEEDBACK_URL: receiver },
    stdio: "ignore",
  },
);
const browser = await chromium.launch({
  executablePath: process.env.CHROME_BIN,
  args: ["--no-sandbox"],
});

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function until(check, label, timeout = 12_000) {
  const expires = Date.now() + timeout;
  while (Date.now() < expires) {
    if (await check()) return;
    await delay(100);
  }
  throw new Error("Timed out: " + label);
}
const latest = () => readHistoryDashboard(feedbackDb, Date.now());
try {
  await until(
    () =>
      fetch(origin).then(
        (response) => response.ok,
        () => false,
      ),
    "Vite",
  );
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 760 },
    hasTouch: true,
    isMobile: true,
    timezoneId: "America/Los_Angeles",
    userAgent:
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_4 like Mac OS X) AppleWebKit/605.1.15 Version/18.4 Mobile/15E148 Safari/604.1",
    reducedMotion: "reduce",
  });
  await ctx.route("**/*", (route) => {
    const url = route.request().url();
    return url.startsWith(origin + "/") ||
      url.startsWith(receiver + "/") ||
      url.startsWith(`http://127.0.0.1:${dashboard.port}/`)
      ? route.continue()
      : route.abort();
  });
  await ctx.routeWebSocket("**/*", (route) => route.close());
  await ctx.addInitScript(() => {
    localStorage.setItem("gopher-guide-completed-v2", "yes");
    Object.defineProperty(window, "DeviceOrientationEvent", {
      configurable: true,
      value: undefined,
    });
    Object.defineProperty(navigator, "geolocation", {
      configurable: true,
      value: {
        watchPosition(success, failure) {
          setTimeout(() => {
            if (window.__GopherFix)
              success({ coords: { latitude: 44.06, longitude: -121.31, accuracy: 20 } });
            else failure({ code: 1 });
          }, 0);
          return 42;
        },
        clearWatch() {},
      },
    });
  });
  const page = await ctx.newPage();
  await page.goto(origin + "/#playtest=" + key);
  await page.getByRole("button", { name: "Share history", exact: true }).waitFor();
  assert.equal(new URL(page.url()).hash, "");
  assert.equal(latest().stats.visited, 0, "no history before explicit enrollment");
  await page.getByRole("button", { name: "Share history", exact: true }).click();
  await until(() => latest().stats?.visited === 1, "saved client profile");
  const [initial] = latest().devices;
  await until(
    () =>
      readHistoryDashboard(feedbackDb, Date.now(), initial.device).timeline?.some(
        ({ code, elapsed_ms }) =>
          code === "duration.load.page.dom-ready" && Number.isFinite(elapsed_ms),
      ),
    "real navigation timing delivered privately",
  );
  await page.goto(origin + "/me/world/5/easy/QA-HISTORY?solo=1");
  await page.getByRole("button", { name: "Allow location", exact: true }).click();
  await page.getByRole("button", { name: "Try location again", exact: true }).waitFor();
  const [{ device }] = latest().devices;
  const timeline = () => readHistoryDashboard(feedbackDb, Date.now(), device).timeline;
  await until(
    () => timeline()?.some(({ code }) => code === "permission.location.denied"),
    "client geolocation failure stored",
  );
  await until(
    () =>
      timeline()?.some(
        ({ code, elapsed_ms, visible_ms }) =>
          code === "duration.permission.location.denied" &&
          Number.isFinite(elapsed_ms) &&
          Number.isFinite(visible_ms),
      ),
    "client permission request timing stored",
  );

  await page.evaluate(() => {
    window.__GopherFix = true;
  });
  await page.getByRole("button", { name: "Try location again", exact: true }).click();
  await page.getByRole("button", { name: "Start game", exact: true }).waitFor();
  await until(
    () => timeline()?.some(({ code }) => code === "duration.setup.all-ready"),
    "entry to all applicable permissions timing stored",
  );
  await until(
    () => timeline()?.some(({ code }) => code === "duration.screen.setup.left"),
    "setup screen dwell stored",
  );
  await page.getByRole("button", { name: "Start game", exact: true }).click();
  await until(
    () => latest().stats?.games === 1 && timeline()?.some(({ code }) => code === "round.1.reached"),
    "first solo game and round stored",
  );
  assert.equal(latest().stats.played, 1);
  await page.evaluate(() => {
    // Simulate the browser's graphics notification; test the private forwarder, not GPU hardware.
    const canvas = document.createElement("canvas");
    canvas.hidden = true;
    document.body.append(canvas);
    canvas.dispatchEvent(new Event("webglcontextlost", { cancelable: true }));
    canvas.dispatchEvent(new Event("webglcontextrestored"));
    canvas.remove();
    console.error(new DOMException("private details not sent", "QuotaExceededError"));
  });
  await until(
    () =>
      ["diagnostic.gpu-lost", "diagnostic.gpu-restored", "diagnostic.runtime-storage"].every(
        (key) => timeline()?.some(({ code }) => code === key),
      ),
    "graphics and console failure classes stored",
  );
  const dashboardPage = await ctx.newPage();
  await dashboardPage.goto(`http://127.0.0.1:${dashboard.port}/?view=devices`);
  await dashboardPage.waitForURL(/tz=America%2FLos_Angeles/);
  await dashboardPage.getByRole("heading", { name: "Completion by browser" }).waitFor();
  await dashboardPage.getByRole("link", { name: device.slice(0, 8), exact: true }).click();
  await dashboardPage.getByText("permission · location · denied", { exact: true }).waitFor();
  assert.ok(await dashboardPage.getByRole("heading", { name: "Games played" }).isVisible());
  // Existing consent remains authoritative. A later fresh page must not send any new events.
  await page.evaluate(() => localStorage.setItem("gopher-public-telemetry", "0"));
  await page.goto(origin + "/");
  const count = timeline().length;
  await delay(1600);
  assert.equal(timeline().length, count);
  console.log(
    "Private history smoke: invite consent, iPhone browser profile, denied location, permission timing, graphics history, solo game, local-time dashboard and opt-out passed.",
  );
} finally {
  await browser.close();
  vite.kill();
  await new Promise((resolve) => server.close(resolve));
  await dashboard.close();
  store.close();
  await rm(temp, { recursive: true, force: true });
}
