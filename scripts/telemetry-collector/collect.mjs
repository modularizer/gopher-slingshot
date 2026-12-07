/** Run the game's own receive-only RTCChat dashboard and checkpoint its roll-ups. */
import { chromium } from "playwright-core";
import { mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import { pathToFileURL } from "node:url";
import { setTimeout as pause } from "node:timers/promises";
import { openStore, storageKey } from "./store.mjs";
import { startDashboard } from "./local-dashboard.mjs";

const defaultGame = "https://modularizer.github.io/gopher-slingshot/";
const optOutKey = "gopher-public-telemetry";
const snapshotInterval = 2_000;
const dashboardSelector = "main.telemetry-page";

export function dashboardAddress(value = defaultGame) {
  const game = new URL(value);
  const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(game.hostname);
  if (
    (game.protocol !== "https:" && !(game.protocol === "http:" && loopback)) ||
    game.username ||
    game.password ||
    game.search ||
    game.hash
  ) {
    throw new Error("GAME_URL must be the HTTPS app base, with no credentials, query, or fragment");
  }
  if (!game.pathname.endsWith("/")) game.pathname += "/";
  return { base: game.href, dashboard: new URL("telemetry", game).href };
}

export async function runCollector({
  gameUrl,
  dbPath,
  chromiumBin,
  signal,
  interval = snapshotInterval,
  onConnection = () => undefined,
  log = (line) => console.log(line),
}) {
  const { base, dashboard } = dashboardAddress(gameUrl);
  const origin = new URL(dashboard).origin;
  const dashboardPath = new URL(dashboard).pathname;
  await mkdir(dirname(dbPath), { recursive: true });
  const database = openStore(dbPath, base);
  let browser;
  try {
    browser = await chromium.launch({
      executablePath: chromiumBin,
      // Chromium in a container does not rely on the tiny default IPC volume.
      args: ["--disable-dev-shm-usage"],
    });
    const context = await browser.newContext({
      storageState: {
        cookies: [],
        origins: [
          {
            origin,
            localStorage: [
              { name: storageKey, value: JSON.stringify(database.read()) },
              { name: optOutKey, value: "0" },
            ],
          },
        ],
      },
    });
    const page = await context.newPage();
    function onDashboard() {
      const current = new URL(page.url());
      return current.origin === origin && current.pathname.replace(/\/$/, "") === dashboardPath;
    }
    await page.goto(dashboard, { waitUntil: "domcontentloaded", timeout: 30_000 });
    if (!onDashboard()) throw new Error("The app redirected away from the expected telemetry page");
    await page.locator(dashboardSelector).waitFor({ state: "attached", timeout: 30_000 });
    log("Telemetry collector open; waiting for live RTCChat reports.");
    let wasLive;
    async function snapshot() {
      if (!onDashboard() || !(await page.locator(dashboardSelector).count())) {
        throw new Error("The telemetry dashboard is no longer open");
      }
      const { totals, live } = await page.evaluate(
        (key) => ({
          totals: localStorage.getItem(key),
          live: document.querySelector(".telemetry-live")?.getAttribute("data-live") === "true",
        }),
        storageKey,
      );
      const count = database.checkpoint(totals);
      if (live !== wasLive) {
        onConnection(live);
        log(live ? "RTCChat connected." : "RTCChat disconnected; waiting for reconnect.");
        wasLive = live;
      }
      if (count) log(`Saved +${count} reports.`);
    }

    while (!signal.aborted) {
      await snapshot();
      try {
        await pause(interval, undefined, { signal });
      } catch (error) {
        if (!signal.aborted) throw error;
      }
    }
    // The dashboard flushes at shorter intervals. Wait briefly for its last batch.
    await pause(850);
    await snapshot();
  } finally {
    try {
      await browser?.close();
    } finally {
      database.close();
    }
  }
}

async function main() {
  const gameUrl = process.env.GAME_URL;
  const dbPath = process.env.COLLECTOR_DB || "./data/telemetry.sqlite";
  if (process.argv[2] === "--report") {
    await mkdir(dirname(dbPath), { recursive: true });
    const store = openStore(dbPath, dashboardAddress(gameUrl).base);
    try {
      console.log(JSON.stringify(store.read(), null, 2));
    } finally {
      store.close();
    }
    return;
  }
  if (!process.env.CHROMIUM_BIN) {
    throw new Error(
      "Set CHROMIUM_BIN to the installed Chromium executable, or use the Docker image",
    );
  }
  const controller = new AbortController();
  const stop = () => controller.abort();
  process.once("SIGTERM", stop);
  process.once("SIGINT", stop);
  const { base } = dashboardAddress(gameUrl);
  await mkdir(dirname(dbPath), { recursive: true });
  // Initialize a new database before the read-only dashboard opens it.
  openStore(dbPath, base).close();
  let connection = "waiting";
  const dashboard = await startDashboard({
    dbPath,
    feedbackDb: process.env.FEEDBACK_DB,
    source: base,
    host: process.env.DASHBOARD_HOST,
    status: () => connection,
  });
  try {
    while (!controller.signal.aborted) {
      try {
        await runCollector({
          gameUrl,
          dbPath,
          chromiumBin: process.env.CHROMIUM_BIN,
          signal: controller.signal,
          onConnection: (live) => {
            connection = live ? "connected" : "waiting";
          },
        });
      } catch (error) {
        connection = "waiting";
        if (controller.signal.aborted) break;
        console.warn("Live collection paused; retrying in 10 seconds:", error.message);
        await pause(10_000, undefined, { signal: controller.signal }).catch(() => undefined);
      }
    }
  } finally {
    await dashboard.close();
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  main().catch((error) => {
    console.error("Collector stopped:", error.message);
    process.exitCode = 1;
  });
}
