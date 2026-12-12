/** Run the game's own receive-only RTCChat dashboard and checkpoint its roll-ups. */
import { chromium } from "playwright-core";
import { mkdir, readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { setTimeout as pause } from "node:timers/promises";
import { openStore, storageKey } from "./store.mjs";
import { openFeedbackStore } from "./feedback-store.mjs";
import { ownerDecryptor } from "./owner-envelope.mjs";
import { createOwnerRelay } from "./owner-relay.mjs";
import { trackRelease } from "./release-tracker.mjs";
import { openRatingArchive, readRatingArchive } from "./rating-archive.mjs";
import { startDashboard } from "./local-dashboard.mjs";

const defaultGame = "https://modularizer.github.io/gopher-slingshot/";
const optOutKey = "gopher-public-telemetry";
const snapshotInterval = 2_000;
const dashboardSelector = "main.telemetry-page";
class OwnerBridgeError extends Error {
  constructor(state, message) {
    super(message);
    this.state = state;
  }
}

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
  onRatingArchive = () => undefined,
  ownerRelay,
  ownerKeyId,
  log = (line) => console.log(line),
}) {
  const { base, dashboard } = dashboardAddress(gameUrl);
  const origin = new URL(dashboard).origin;
  const dashboardPath = new URL(dashboard).pathname;
  await mkdir(dirname(dbPath), { recursive: true });
  const database = openStore(dbPath, base);
  const ratings = openRatingArchive(dbPath, base);
  let browser;
  try {
    try {
      browser = await chromium.launch({
        executablePath: chromiumBin,
        // Chromium in a container does not rely on the tiny default IPC volume.
        args: ["--disable-dev-shm-usage"],
      });
    } catch (error) {
      throw new OwnerBridgeError("browser-unavailable", String(error));
    }
    const priorRatings = readRatingArchive(dbPath, base).latest.map(
      ({ profile, version, at, rating, shots, details }) => ({
        profile,
        v: version,
        seen: at,
        rating,
        shots,
        ...(details && { details }),
      }),
    );
    const context = await browser.newContext({
      storageState: {
        cookies: [],
        origins: [
          {
            origin,
            localStorage: [
              { name: storageKey, value: JSON.stringify(database.read()) },
              { name: optOutKey, value: "0" },
              { name: "gopher-rating-sample-v1", value: JSON.stringify(priorRatings) },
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
    let wasLive;
    function updateConnection(connected) {
      if (connected === wasLive) return;
      wasLive = connected;
      onConnection(connected);
      log(
        connected
          ? ownerRelay
            ? "Collector browser ready."
            : "RTCChat connected."
          : "Collector browser waiting for transport.",
      );
    }
    if (ownerRelay) {
      await page.exposeBinding("__gopherOwnerConnection", ({ frame }, connected) => {
        if (frame === page.mainFrame() && onDashboard() && typeof connected === "boolean")
          updateConnection(connected);
      });
      await page.exposeBinding("__gopherOwnerRelay", ({ frame }, data, sender) => {
        if (frame !== page.mainFrame() || !onDashboard()) return;
        return ownerRelay(data, sender);
      });
    }
    await page.exposeBinding("__gopherRatingArchive", ({ frame }, rows) => {
      if (frame !== page.mainFrame() || !onDashboard()) return 0;
      const count = ratings.record(rows);
      if (count) onRatingArchive();
      return count;
    });
    await page.goto(dashboard, { waitUntil: "domcontentloaded", timeout: 30_000 });
    if (!onDashboard()) throw new Error("The app redirected away from the expected telemetry page");
    await page.locator(dashboardSelector).waitFor({ state: "attached", timeout: 30_000 });
    if (ownerRelay) {
      const bridge = page.locator("[data-owner-key]");
      try {
        await bridge.waitFor({ state: "attached", timeout: 20_000 });
      } catch {
        throw new OwnerBridgeError(
          "bridge-missing",
          "The deployed game does not have a usable owner bridge.",
        );
      }
      if ((await bridge.getAttribute("data-owner-key")) !== ownerKeyId)
        throw new OwnerBridgeError(
          "pin-mismatch",
          "The game's published public key does not match this collector. Check the Pages deploy and private PEM.",
        );
    }
    if (ownerRelay) {
      await page.evaluate(() => {
        const selector = "[data-owner-relay=ready], [data-owner-relay=linked]";
        const report = () =>
          window.__gopherOwnerConnection(Boolean(document.querySelector(selector)));
        new MutationObserver(report).observe(document.querySelector("main"), {
          attributes: true,
          attributeFilter: ["data-owner-relay"],
          childList: true,
          subtree: true,
        });
        void report();
      });
    }
    const readyDeadline = Date.now() + 25_000;
    log("Telemetry collector open; waiting for private RTCChat reports.");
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
      const count = ownerRelay ? 0 : database.checkpoint(totals);
      if (!ownerRelay) updateConnection(live);
      if (count) log(`Saved +${count} reports.`);
    }

    while (!signal.aborted) {
      if (ownerRelay && !wasLive && Date.now() > readyDeadline)
        throw new OwnerBridgeError(
          "signaling-unreachable",
          "The collector could not connect to RTCChat signaling. Check the collector browser network and broker access.",
        );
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
      ratings.close();
      database.close();
    }
  }
}

async function openOwnerHost(dbPath, onCommit) {
  const keyPath = process.env.COLLECTOR_PRIVATE_KEY_FILE;
  if (!keyPath) return undefined;
  const recipient = ownerDecryptor(await readFile(keyPath));
  const feedbackPath = process.env.FEEDBACK_DB || join(dirname(dbPath), "feedback.sqlite");
  await mkdir(dirname(feedbackPath), { recursive: true });
  const store = openFeedbackStore(feedbackPath);
  console.log("Private RTC collector fingerprint:", recipient.id);
  return {
    id: recipient.id,
    receive: createOwnerRelay({ recipient, store, onCommit }),
    close() {
      store.close();
    },
  };
}

async function main() {
  const gameUrl = process.env.GAME_URL;
  const dbPath = process.env.COLLECTOR_DB || "./data/telemetry.sqlite";
  if (process.argv[2] === "--report") {
    await mkdir(dirname(dbPath), { recursive: true });
    const store = openStore(dbPath, dashboardAddress(gameUrl).base);
    try {
      console.log(
        JSON.stringify(
          {
            ...store.read(),
            ratingArchive: readRatingArchive(dbPath, dashboardAddress(gameUrl).base),
          },
          null,
          2,
        ),
      );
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
  let dashboard;
  const invalidate = () => dashboard?.invalidate();
  const owner = await openOwnerHost(dbPath, invalidate);
  let connection = owner ? "waiting" : "unconfigured";
  const latestRelease = trackRelease(base, controller.signal, invalidate);
  dashboard = await startDashboard({
    dbPath,
    feedbackDb: process.env.FEEDBACK_DB,
    source: base,
    host: process.env.DASHBOARD_HOST,
    status: () => connection,
    releaseStatus: latestRelease,
  });
  try {
    if (!owner)
      console.log("No private collector key configured; listening for rating summaries only.");
    while (!controller.signal.aborted) {
      try {
        await runCollector({
          gameUrl,
          dbPath,
          chromiumBin: process.env.CHROMIUM_BIN,
          signal: controller.signal,
          ownerRelay: owner?.receive,
          ownerKeyId: owner?.id,
          onRatingArchive: invalidate,
          onConnection: (live) => {
            connection = owner ? (live ? "connected" : "waiting") : "ratings-only";
            invalidate();
          },
        });
      } catch (error) {
        connection =
          error instanceof OwnerBridgeError ? error.state : owner ? "waiting" : "unconfigured";
        invalidate();
        if (controller.signal.aborted) break;
        console.warn("Live collection paused; retrying in 10 seconds:", error.message);
        await pause(10_000, undefined, { signal: controller.signal }).catch(() => undefined);
      }
    }
  } finally {
    await dashboard.close();
    owner?.close();
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  main().catch((error) => {
    console.error("Collector stopped:", error.message);
    process.exitCode = 1;
  });
}
