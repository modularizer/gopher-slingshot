/** Compare cold room-link, first 3D and first-round timings on a repeatable mobile profile. */
import { pathToFileURL } from "node:url";

const [baseUrl = "http://127.0.0.1:4173", count = "3"] = process.argv.slice(2);
const playwright = process.env.PLAYWRIGHT_MODULE
  ? pathToFileURL(process.env.PLAYWRIGHT_MODULE).href
  : "playwright";
const { chromium } = await import(playwright);
const browser = await chromium.launch({
  ...(process.env.CHROME_BIN && { executablePath: process.env.CHROME_BIN }),
  args: [
    "--no-sandbox",
    "--disable-dev-shm-usage",
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
  ],
});

try {
  for (let run = 0; run < Number(count); run++) {
    console.log(JSON.stringify(await measureVisit(run)));
  }
} finally {
  await browser.close();
}

async function measureVisit(run) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    userAgent: "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36",
    reducedMotion: "reduce",
  });
  const app = new URL(baseUrl);
  // Isolate load costs from signaling and external map availability. The real app hosts locally.
  await context.route("**/*", (route) =>
    new URL(route.request().url()).origin === app.origin ? route.continue() : route.abort(),
  );
  const page = await context.newPage();
  page.setDefaultTimeout(60_000);
  const cdp = await context.newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: 100,
    downloadThroughput: 512_000,
    uploadThroughput: 125_000,
    connectionType: "cellular4g",
  });
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });

  try {
    const room = new URL("PERF-" + run.toString(), baseUrl.replace(/\/?$/, "/"));
    await page.goto(room.href, { waitUntil: "commit" });
    await page.waitForFunction(() => {
      const next = document.querySelector('[aria-label="Next character"]');
      return next && !next.matches(":disabled");
    });
    const pickerMs = await page.evaluate(() => performance.now());
    const caption = page.locator(".wardrobe-caption");
    const previous = (await caption.innerText()).trim();
    await page.getByRole("button", { name: "Next character", exact: true }).evaluate((button) => {
      button.click();
    });
    await page.waitForFunction(
      (before) => document.querySelector(".wardrobe-caption")?.textContent?.trim() !== before,
      previous,
    );
    await page.locator('.wardrobe-view[data-preview="ready"]').waitFor();
    const first3dMs = await page.evaluate(
      () =>
        performance.getEntriesByName("gopher-picker-3d-ready")[0]?.startTime ?? performance.now(),
    );
    const start = page.getByRole("button", { name: "Start game", exact: true });
    await start.waitFor();
    const startMs = await start.evaluate((button) => {
      const now = performance.now();
      button.click();
      return now;
    });
    await page.locator('.aim-scene [data-scene="ready"]').waitFor();
    const roundOneMs = await page.evaluate(() => performance.now());
    return {
      pickerMs: Math.round(pickerMs),
      first3dMs: Math.round(first3dMs),
      aimAfterStartMs: Math.round(roundOneMs - startMs),
      roundOneMs: Math.round(roundOneMs),
      ...(await page.evaluate(
        ({ picker, started }) => {
          const resources = performance.getEntriesByType("resource");
          return {
            pickerScripts: resources
              .filter(
                (asset) => /\/assets\/.*\.js$/.test(asset.name) && asset.responseEnd <= picker,
              )
              .map((asset) => new URL(asset.name).pathname.split("/").pop()),
            prestartModels: resources
              .filter((asset) => /\.glb$/.test(asset.name) && asset.startTime <= started)
              .map((asset) => new URL(asset.name).pathname),
          };
        },
        { picker: pickerMs, started: startMs },
      )),
    };
  } finally {
    await context.close();
  }
}
